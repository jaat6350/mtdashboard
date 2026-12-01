import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { games as gamesTable } from '../db/schema.ts';
import { upsertRobloxGamesAndSnapshots } from '../db/repository.ts';
import {
  DISCOVERY_SEARCH_SEEDS,
  fetchGamesByUniverseIds,
  fetchRobloxExploreUniverseIds,
  searchRobloxExperiences,
  type RobloxFetchedGame,
} from './roblox-api.ts';

export interface AutoIndexedGame extends RobloxFetchedGame {
  lastSyncedAt: string;
}

export interface AutoIndexerStatus {
  active: boolean;
  waveInFlight: boolean;
  totalIndexed: number;
  discoveredTotal: number;
  queueRemaining: number;
  lastWaveAt: string | null;
  lastWaveAdded: number;
  mode: 'discovering' | 'refreshing' | 'idle';
}

const DISCOVERY_INTERVAL_MS = 8_000;
const SNAPSHOT_STALE_MS = 2 * 60_000;
const EXPLORE_RESCAN_MS = 10 * 60_000;
const INITIAL_WAVE_SIZE = 120;
const DISCOVERY_BATCH_SIZE = 100;
const MAX_CATALOG_SIZE = 100_000;

class RobloxAutoIndexer {
  private started = false;
  private waveInFlight = false;
  private initialWavePromise: Promise<void> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  private catalog = new Map<number, AutoIndexedGame>();
  private discoveredSet = new Set<number>();
  private discoveryQueue: number[] = [];
  private searchSeedCursor = 0;
  private lastExploreScanAt = 0;
  private lastWaveAt: string | null = null;
  private lastWaveAdded = 0;
  private mode: 'discovering' | 'refreshing' | 'idle' = 'idle';
  private dbAvailable = true;
  private priorityHoldUntil = 0;

  signalPrioritySearch(holdMs = 5000): void {
    this.priorityHoldUntil = Math.max(this.priorityHoldUntil, Date.now() + holdMs);
  }

  ensureStarted(): void {
    if (this.started) return;
    this.started = true;
    this.initialWavePromise = this.runInitialBootstrap().catch((err) => {
      console.error('Auto-indexer initial bootstrap error:', err);
    });
    this.timer = setInterval(() => {
      void this.runBackgroundWave();
    }, DISCOVERY_INTERVAL_MS);
  }

  async waitForInitialWave(): Promise<void> {
    this.ensureStarted();
    if (this.initialWavePromise) {
      await this.initialWavePromise;
    }
  }

  private enqueueUniverseIds(ids: number[]): number {
    let added = 0;
    for (const rawId of ids) {
      const id = Math.floor(Number(rawId));
      if (!Number.isFinite(id) || id <= 0) continue;
      if (this.discoveredSet.has(id)) continue;
      if (this.discoveredSet.size >= MAX_CATALOG_SIZE) break;
      this.discoveredSet.add(id);
      if (!this.catalog.has(id)) {
        this.discoveryQueue.push(id);
        added++;
      }
    }
    return added;
  }

  registerExternallyFetchedGames(fetched: RobloxFetchedGame[], syncedAtIso?: string): void {
    const nowIso = syncedAtIso ?? new Date().toISOString();
    for (const fg of fetched) {
      if (fg.universeId <= 0) continue;
      this.discoveredSet.add(fg.universeId);
      this.catalog.set(fg.universeId, { ...fg, lastSyncedAt: nowIso });
    }
  }

  private async loadExistingFromDb(): Promise<number> {
    if (!this.dbAvailable) return 0;
    try {
      const rows = await db
        .select()
        .from(gamesTable)
        .where(eq(gamesTable.dataSource, 'roblox_public_api'));
      for (const r of rows) {
        this.discoveredSet.add(r.universeId);
        if (!this.catalog.has(r.universeId)) {
          this.catalog.set(r.universeId, {
            universeId: r.universeId,
            rootPlaceId: r.rootPlaceId,
            name: r.name,
            description: r.description,
            creatorId: r.creatorId,
            creatorName: r.creatorName,
            creatorType: r.creatorType === 'Group' ? 'Group' : 'User',
            creatorGroupName: r.creatorGroupName,
            genre: r.genre,
            playing: r.playing,
            visits: r.visits,
            favorites: r.favorites,
            likes: r.likes,
            dislikes: r.dislikes,
            maxPlayers: r.maxPlayers,
            iconUrl: r.iconUrl,
            thumbnailUrl: r.thumbnailUrl,
            robloxUrl: r.robloxUrl,
            createdAt: r.createdAt ? r.createdAt.toISOString() : null,
            updatedAt: r.updatedAt ? r.updatedAt.toISOString() : null,
            collectionStatus: 'complete',
            lastSyncedAt: (r.lastSyncedAt ?? r.firstDiscoveredAt).toISOString(),
          });
        }
      }
      return rows.length;
    } catch {
      // Cloud SQL might not be configured in standalone/preview environments
      this.dbAvailable = false;
      return 0;
    }
  }

  private async persistGamesToDb(fetched: RobloxFetchedGame[]): Promise<void> {
    if (!this.dbAvailable || fetched.length === 0) return;
    try {
      await upsertRobloxGamesAndSnapshots(fetched);
    } catch (err) {
      console.warn('Auto-indexer DB write skipped:', err instanceof Error ? err.message : err);
    }
  }

  private async runInitialBootstrap(): Promise<void> {
    const dbExistingCount = await this.loadExistingFromDb();

    // Always discover full Roblox Explore sort catalog (~860+ unique live experiences)
    const explore = await fetchRobloxExploreUniverseIds(1000);
    this.lastExploreScanAt = Date.now();
    this.enqueueUniverseIds(explore.universeIds);

    // If initial index is small, immediately ingest first 120 games so UI opens rich and fast
    if (this.catalog.size < INITIAL_WAVE_SIZE && this.discoveryQueue.length > 0) {
      this.mode = 'discovering';
      const firstBatch = this.discoveryQueue.splice(0, INITIAL_WAVE_SIZE);
      const fetched = await fetchGamesByUniverseIds(firstBatch, 3);
      const nowIso = new Date().toISOString();
      this.registerExternallyFetchedGames(fetched.games, nowIso);
      if (fetched.games.length > 0) {
        this.lastWaveAt = nowIso;
        this.lastWaveAdded = fetched.games.length;
        if (dbExistingCount < 15) {
          try {
            await db.delete(gamesTable).where(eq(gamesTable.dataSource, 'seed_baseline'));
          } catch {
            // ignore if DB unavailable
          }
        }
        await this.persistGamesToDb(fetched.games);
      }
    }
    this.mode = this.discoveryQueue.length > 0 ? 'discovering' : 'idle';
  }

  private async expandDiscoveryQueue(): Promise<void> {
    if (this.discoveredSet.size >= MAX_CATALOG_SIZE) return;

    // Periodically re-scan full Explore sorts for newly rising games
    if (Date.now() - this.lastExploreScanAt > EXPLORE_RESCAN_MS) {
      const explore = await fetchRobloxExploreUniverseIds(1000);
      this.lastExploreScanAt = Date.now();
      this.enqueueUniverseIds(explore.universeIds);
    }

    // Rotate through multi-genre Roblox omni-search seeds to expand beyond Explore sorts
    if (this.searchSeedCursor < DISCOVERY_SEARCH_SEEDS.length) {
      const seed = DISCOVERY_SEARCH_SEEDS[this.searchSeedCursor];
      this.searchSeedCursor++;
      const res = await searchRobloxExperiences(seed, 2);
      this.enqueueUniverseIds(res.universeIds);
    } else {
      // Loop back after a cycle so newly rising search results can be discovered
      this.searchSeedCursor = 0;
    }
  }

  async runBackgroundWave(): Promise<void> {
    if (this.waveInFlight || Date.now() < this.priorityHoldUntil) return;
    this.waveInFlight = true;
    try {
      if (this.initialWavePromise) {
        await this.initialWavePromise;
      }

      // Always keep expanding discovery queue to find new Roblox experiences infinitely
      if (this.discoveryQueue.length < 150) {
        await this.expandDiscoveryQueue();
      }

      // Priority 1: Discover and index unindexed Roblox experiences
      if (this.discoveryQueue.length > 0) {
        this.mode = 'discovering';
        const batch = this.discoveryQueue.splice(0, DISCOVERY_BATCH_SIZE);
        const fetched = await fetchGamesByUniverseIds(batch, 3);
        const nowIso = new Date().toISOString();
        this.registerExternallyFetchedGames(fetched.games, nowIso);
        if (fetched.games.length > 0) {
          this.lastWaveAt = nowIso;
          this.lastWaveAdded = fetched.games.length;
          await this.persistGamesToDb(fetched.games);
        }
        return;
      }

      // Priority 2: Continuously refresh stale or cyclical snapshots to maintain live time-series history
      const nowMs = Date.now();
      const catalogArr = Array.from(this.catalog.values());
      const staleCandidates = catalogArr
        .filter((g) => nowMs - new Date(g.lastSyncedAt).getTime() >= SNAPSHOT_STALE_MS)
        .sort((a, b) => new Date(a.lastSyncedAt).getTime() - new Date(b.lastSyncedAt).getTime())
        .slice(0, DISCOVERY_BATCH_SIZE)
        .map((g) => g.universeId);

      if (staleCandidates.length > 0) {
        this.mode = 'refreshing';
        const fetched = await fetchGamesByUniverseIds(staleCandidates, 3);
        const nowIso = new Date().toISOString();
        this.registerExternallyFetchedGames(fetched.games, nowIso);
        if (fetched.games.length > 0) {
          this.lastWaveAt = nowIso;
          this.lastWaveAdded = fetched.games.length;
          await this.persistGamesToDb(fetched.games);
        }
        return;
      }

      // If all catalog items are fresh, automatically re-enqueue oldest synced games or trigger Explore scan to continue looping forever
      if (catalogArr.length > 0) {
        const oldest = [...catalogArr].sort(
          (a, b) => new Date(a.lastSyncedAt).getTime() - new Date(b.lastSyncedAt).getTime()
        ).slice(0, 50);
        this.enqueueUniverseIds(oldest.map((g) => g.universeId));
      }

      this.mode = 'discovering';
    } catch (err) {
      console.warn('Auto-indexer wave error:', err instanceof Error ? err.message : err);
    } finally {
      this.waveInFlight = false;
    }
  }

  getSnapshot(): { games: AutoIndexedGame[]; status: AutoIndexerStatus } {
    const sorted = Array.from(this.catalog.values()).sort(
      (a, b) => (b.playing ?? -1) - (a.playing ?? -1)
    );
    return {
      games: sorted,
      status: {
        active: this.started,
        waveInFlight: this.waveInFlight,
        totalIndexed: sorted.length,
        discoveredTotal: this.discoveredSet.size,
        queueRemaining: this.discoveryQueue.length,
        lastWaveAt: this.lastWaveAt,
        lastWaveAdded: this.lastWaveAdded,
        mode: this.mode,
      },
    };
  }
}

declare global {
  var _mtRobloxAutoIndexer: RobloxAutoIndexer | undefined;
}

function getIndexer(): RobloxAutoIndexer {
  if (!global._mtRobloxAutoIndexer) {
    global._mtRobloxAutoIndexer = new RobloxAutoIndexer();
  }
  return global._mtRobloxAutoIndexer;
}

export function ensureAutoIndexerStarted(): void {
  getIndexer().ensureStarted();
}

export async function waitForAutoIndexerBootstrap(): Promise<void> {
  await getIndexer().waitForInitialWave();
}

export function getAutoIndexerSnapshot(): { games: AutoIndexedGame[]; status: AutoIndexerStatus } {
  return getIndexer().getSnapshot();
}

export function registerExternallyFetchedGames(
  games: RobloxFetchedGame[],
  syncedAtIso?: string
): void {
  getIndexer().registerExternallyFetchedGames(games, syncedAtIso);
}

export async function triggerImmediateDiscoveryWave(): Promise<void> {
  await getIndexer().runBackgroundWave();
}

export function signalPrioritySearch(holdMs = 5000): void {
  getIndexer().signalPrioritySearch(holdMs);
}
