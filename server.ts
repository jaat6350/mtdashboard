import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addGameToCollection,
  createAlertRule,
  createCollection,
  createResearchNote,
  deleteAlertRule,
  deleteCollection,
  deleteComparisonPreset,
  deleteFilterPreset,
  deleteResearchNote,
  ensureSeededForWorkspace,
  getAllEnrichedGames,
  getGameDetailByUniverseId,
  getUserWorkspaceData,
  markNotificationsRead,
  removeGameFromCollection,
  saveComparisonPreset,
  saveFilterPreset,
  toggleAlertRule,
  toggleWatchlistItem,
  updateUserSettings,
  upsertRobloxGamesAndSnapshots,
} from './src/db/repository.ts';
import {
  extractPlaceIdFromInput,
  fetchGamesByUniverseIds,
  fetchLiveGameDeepDetails,
  fetchRobloxExploreUniverseIds,
  prioritySearchRoblox,
  resolvePlaceIdToUniverseId,
  searchRobloxExperiences,
} from './src/lib/roblox-api.ts';
import {
  ensureAutoIndexerStarted,
  getAutoIndexerSnapshot,
  registerExternallyFetchedGames,
  signalPrioritySearch,
  waitForAutoIndexerBootstrap,
} from './src/lib/auto-indexer.ts';
import { evaluateFilterGroup, sortEnrichedGames } from './src/lib/analytics.ts';
import type { AlertType, FilterGroup, SortRule, UserPreferences } from './src/types/mt.ts';

import {
  authenticateScout,
  createScoutAccount,
  deleteScoutAccount,
  ensureMasterScoutSeeded,
  getAllScouts,
  getScoutActivities,
  recordScoutActivity,
  updateScoutAccount,
  MASTER_USERNAME,
} from './src/db/scouts.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  // Initialize master Scout terminal account
  void ensureMasterScoutSeeded().catch((err) => {
    console.warn('Master scout initial seed warning:', err instanceof Error ? err.message : err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'mt-studio', timestamp: new Date().toISOString() });
  });

  // Helper to extract caller username from scout auth header
  const getScoutUsername = (req: express.Request): string => {
    const headerUser = (req.headers['x-scout-user'] || req.headers['x-scout-username']) as string;
    if (headerUser && typeof headerUser === 'string') return headerUser.trim();
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer scout_session_')) {
      return authHeader.replace('Bearer scout_session_', '').trim();
    }
    return '';
  };

  // Scout Login Endpoint
  app.post('/api/scouts/login', async (req, res) => {
    try {
      const { username, password } = req.body ?? {};
      const result = await authenticateScout(String(username ?? ''), String(password ?? ''));
      if (!result.success || !result.scout) {
        return res.status(401).json({ error: result.error || 'Invalid credentials' });
      }
      res.json({
        success: true,
        scout: result.scout,
        token: `scout_session_${result.scout.username}`,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Login failed' });
    }
  });

  // Get all scouts (Only Youroyyy)
  app.get('/api/scouts', async (req, res) => {
    try {
      const caller = getScoutUsername(req);
      if (caller.toLowerCase() !== MASTER_USERNAME.toLowerCase()) {
        return res.status(403).json({ error: 'Forbidden: Only Youroyyy can view scout accounts' });
      }
      const scouts = await getAllScouts();
      res.json({ scouts });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to fetch scouts' });
    }
  });

  // Create scout account (Only Youroyyy)
  app.post('/api/scouts', async (req, res) => {
    try {
      const caller = getScoutUsername(req);
      if (caller.toLowerCase() !== MASTER_USERNAME.toLowerCase()) {
        return res.status(403).json({ error: 'Forbidden: Only Youroyyy can create scout accounts' });
      }
      const scout = await createScoutAccount({
        username: req.body?.username,
        password: req.body?.password,
        displayName: req.body?.displayName,
        role: req.body?.role,
        notes: req.body?.notes,
        createdBy: caller,
      });
      res.json({ success: true, scout });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create scout' });
    }
  });

  // Update scout account (Only Youroyyy)
  app.put('/api/scouts/:id', async (req, res) => {
    try {
      const caller = getScoutUsername(req);
      if (caller.toLowerCase() !== MASTER_USERNAME.toLowerCase()) {
        return res.status(403).json({ error: 'Forbidden: Only Youroyyy can edit scout accounts' });
      }
      const id = Number(req.params.id);
      const scout = await updateScoutAccount(id, {
        username: req.body?.username,
        password: req.body?.password,
        displayName: req.body?.displayName,
        role: req.body?.role,
        status: req.body?.status,
        notes: req.body?.notes,
        updatedBy: caller,
      });
      res.json({ success: true, scout });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update scout' });
    }
  });

  // Delete scout account (Only Youroyyy)
  app.delete('/api/scouts/:id', async (req, res) => {
    try {
      const caller = getScoutUsername(req);
      if (caller.toLowerCase() !== MASTER_USERNAME.toLowerCase()) {
        return res.status(403).json({ error: 'Forbidden: Only Youroyyy can delete scout accounts' });
      }
      const id = Number(req.params.id);
      await deleteScoutAccount(id, caller);
      res.json({ success: true });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to delete scout' });
    }
  });

  // Get scout activities (Only Youroyyy)
  app.get('/api/scouts/activities', async (req, res) => {
    try {
      const caller = getScoutUsername(req);
      if (caller.toLowerCase() !== MASTER_USERNAME.toLowerCase()) {
        return res.status(403).json({ error: 'Forbidden: Only Youroyyy can view scout activities' });
      }
      const limit = Number(req.query.limit) || 200;
      const username = typeof req.query.username === 'string' ? req.query.username : undefined;
      const actionType = typeof req.query.actionType === 'string' ? req.query.actionType : undefined;
      const activities = await getScoutActivities(limit, username, actionType);
      res.json({ activities });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load activities' });
    }
  });

  // Record scout activity (any logged in scout)
  app.post('/api/scouts/activity', async (req, res) => {
    try {
      const { username, actionType, actionSummary, details } = req.body ?? {};
      if (username && actionType && actionSummary) {
        await recordScoutActivity(String(username), actionType, String(actionSummary), details);
      }
      res.json({ success: true });
    } catch {
      res.json({ success: false });
    }
  });

  // Read-only public Roblox API proxy: expanding live catalog from background indexer (no DB read/write)
  app.get('/api/roblox/live/bootstrap', async (_req, res) => {
    try {
      await waitForAutoIndexerBootstrap();
      const snapshot = getAutoIndexerSnapshot();
      res.json({
        games: snapshot.games,
        autoIndexStatus: snapshot.status,
        warnings: [],
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Failed to fetch live Roblox catalog.',
      });
    }
  });

  // Read-only public Roblox API proxy: highest-priority instant search (no DB access)
  app.post('/api/roblox/live/priority-search', async (req, res) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (!query) {
        return res.json({ games: [], warnings: [], fetchedAt: new Date().toISOString() });
      }
      signalPrioritySearch(5000);
      const result = await prioritySearchRoblox(query);
      const nowIso = new Date().toISOString();
      if (result.games.length > 0) {
        registerExternallyFetchedGames(result.games, nowIso);
      }
      res.json({
        games: result.games,
        warnings: result.errors,
        fetchedAt: nowIso,
      });
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Priority Roblox search failed.',
      });
    }
  });

  // Read-only public Roblox API proxy: fetch by IDs, Place ID/URL, search query, or Explore (no DB access)
  app.post('/api/roblox/live/fetch', async (req, res) => {
    try {
      signalPrioritySearch(5000);
      const { universeIds, placeId, searchQuery, discoverExplore } = req.body as {
        universeIds?: number[];
        placeId?: number | string;
        searchQuery?: string;
        discoverExplore?: boolean;
      };

      const targetUniverseIds: number[] = Array.isArray(universeIds)
        ? universeIds.map(Number).filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const warnings: string[] = [];

      if (placeId !== undefined && placeId !== null && String(placeId).trim() !== '') {
        const parsedPlaceId = extractPlaceIdFromInput(placeId);
        if (parsedPlaceId) {
          const resolved = await resolvePlaceIdToUniverseId(parsedPlaceId);
          if (resolved) targetUniverseIds.push(resolved);
          else warnings.push(`Could not resolve Place ID ${parsedPlaceId} to a Roblox Universe ID.`);
        } else {
          warnings.push('Invalid Roblox Place ID or URL format.');
        }
      }

      if (typeof searchQuery === 'string' && searchQuery.trim()) {
        const cleaned = searchQuery.trim().slice(0, 120);
        const searchRes = await searchRobloxExperiences(cleaned);
        if (searchRes.error) warnings.push(searchRes.error);
        targetUniverseIds.push(...searchRes.universeIds);
      }

      if (discoverExplore) {
        const exploreRes = await fetchRobloxExploreUniverseIds(100);
        if (exploreRes.error) warnings.push(exploreRes.error);
        targetUniverseIds.push(...exploreRes.universeIds);
      }

      const uniqueIds = Array.from(new Set(targetUniverseIds)).slice(0, 100);
      if (uniqueIds.length === 0) {
        return res.json({
          games: [],
          warnings:
            warnings.length > 0
              ? warnings
              : ['No valid Universe IDs or search matches returned from Roblox API.'],
          fetchedAt: new Date().toISOString(),
        });
      }

      const fetched = await fetchGamesByUniverseIds(uniqueIds);
      warnings.push(...fetched.errors);
      const nowIso = new Date().toISOString();
      if (fetched.games.length > 0) {
        registerExternallyFetchedGames(fetched.games, nowIso);
      }

      res.json({
        games: fetched.games,
        autoIndexStatus: getAutoIndexerSnapshot().status,
        warnings: Array.from(new Set(warnings)),
        fetchedAt: nowIso,
      });
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Live Roblox API lookup failed.',
      });
    }
  });

  // Read-only public Roblox API proxy: deep live details (Game Passes, Badges, Creator/Group, Places, Gallery)
  app.get('/api/roblox/live/enrich/:universeId', async (req, res) => {
    try {
      const universeId = Number(req.params.universeId);
      if (!Number.isFinite(universeId) || universeId <= 0) {
        return res.status(400).json({ error: 'Invalid universeId' });
      }
      const details = await fetchLiveGameDeepDetails(Math.floor(universeId));
      res.json(details);
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Failed to load live Roblox experience details.',
      });
    }
  });

  // Bootstrap complete authenticated workspace
  app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUserId!;
      await ensureSeededForWorkspace(userId);
      const [games, workspace] = await Promise.all([
        getAllEnrichedGames(),
        getUserWorkspaceData(userId),
      ]);
      res.json({
        user: {
          uid: req.user?.uid,
          email: req.user?.email,
          name: req.user?.name ?? null,
        },
        games,
        workspace,
        autoIndexStatus: getAutoIndexerSnapshot().status,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load workspace.',
      });
    }
  });

  // Lightweight authenticated feed for background auto-indexer updates
  app.get('/api/games/feed', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const games = await getAllEnrichedGames();
      res.json({
        games,
        autoIndexStatus: getAutoIndexerSnapshot().status,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load live game feed.',
      });
    }
  });

  // Server-side filtered, sorted, paginated game discovery query
  app.post('/api/analyze/query', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { filterGroup, sortRules, page = 1, pageSize = 50 } = req.body as {
        filterGroup?: FilterGroup;
        sortRules?: SortRule[];
        page?: number;
        pageSize?: number;
      };
      const allGames = await getAllEnrichedGames();
      const filtered = filterGroup
        ? allGames.filter((g) => evaluateFilterGroup(g, filterGroup))
        : allGames;
      const sorted = sortRules ? sortEnrichedGames(filtered, sortRules) : filtered;
      const safePageSize = Math.min(Math.max(1, Number(pageSize) || 50), 200);
      const safePage = Math.max(1, Number(page) || 1);
      const start = (safePage - 1) * safePageSize;
      res.json({
        totalMatches: sorted.length,
        page: safePage,
        pageSize: safePageSize,
        items: sorted.slice(start, start + safePageSize),
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to run analysis query.',
      });
    }
  });

  // Individual game research page + snapshots + notes
  app.get('/api/games/:universeId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const universeId = Number(req.params.universeId);
      if (!Number.isFinite(universeId) || universeId <= 0) {
        return res.status(400).json({ error: 'Invalid universeId' });
      }
      const detail = await getGameDetailByUniverseId(universeId, req.dbUserId!);
      if (!detail) {
        return res.status(404).json({ error: 'Experience not found in MT Studio index' });
      }
      res.json(detail);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load game details.',
      });
    }
  });

  // Highest-priority user search synced directly to Cloud SQL and returned immediately
  app.post('/api/roblox/priority-search', requireAuth, async (req: AuthRequest, res) => {
    try {
      const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (!query) {
        return res.json({ games: [], updatedCount: 0, warnings: [], fetchedAt: new Date().toISOString() });
      }
      signalPrioritySearch(5000);
      const result = await prioritySearchRoblox(query);
      const nowIso = new Date().toISOString();
      let updatedCount = 0;
      if (result.games.length > 0) {
        registerExternallyFetchedGames(result.games, nowIso);
        const persisted = await upsertRobloxGamesAndSnapshots(result.games, req.dbUserId);
        updatedCount = persisted.updatedCount;
      }
      res.json({
        games: result.games,
        updatedCount,
        warnings: result.errors,
        fetchedAt: nowIso,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Priority Roblox search failed.',
      });
    }
  });

  // Official Roblox API live indexing & snapshot sync (persisted to Cloud SQL)
  app.post('/api/roblox/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      signalPrioritySearch(5000);
      const { universeIds, placeId, searchQuery, discoverExplore } = req.body as {
        universeIds?: number[];
        placeId?: number | string;
        searchQuery?: string;
        discoverExplore?: boolean;
      };

      const targetUniverseIds: number[] = Array.isArray(universeIds)
        ? universeIds.map(Number).filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const warnings: string[] = [];

      if (placeId !== undefined && placeId !== null && String(placeId).trim() !== '') {
        const parsedPlaceId = extractPlaceIdFromInput(placeId);
        if (parsedPlaceId) {
          const resolved = await resolvePlaceIdToUniverseId(parsedPlaceId);
          if (resolved) targetUniverseIds.push(resolved);
          else warnings.push(`Could not resolve Place ID ${parsedPlaceId} to a Roblox Universe ID.`);
        } else {
          warnings.push('Invalid Roblox Place ID or URL format.');
        }
      }

      if (typeof searchQuery === 'string' && searchQuery.trim()) {
        const searchRes = await searchRobloxExperiences(searchQuery.trim().slice(0, 120));
        if (searchRes.error) warnings.push(searchRes.error);
        targetUniverseIds.push(...searchRes.universeIds);
      }

      if (discoverExplore) {
        const exploreRes = await fetchRobloxExploreUniverseIds(100);
        if (exploreRes.error) warnings.push(exploreRes.error);
        targetUniverseIds.push(...exploreRes.universeIds);
      }

      const uniqueIds = Array.from(new Set(targetUniverseIds)).slice(0, 100);
      if (uniqueIds.length === 0) {
        return res.status(200).json({
          updatedCount: 0,
          newAlerts: 0,
          warnings:
            warnings.length > 0
              ? warnings
              : ['No valid Universe IDs or search matches returned from Roblox API.'],
        });
      }

      const fetched = await fetchGamesByUniverseIds(uniqueIds);
      warnings.push(...fetched.errors);
      if (fetched.games.length > 0) {
        registerExternallyFetchedGames(fetched.games);
      }

      const { updatedCount, newAlerts } = await upsertRobloxGamesAndSnapshots(
        fetched.games,
        req.dbUserId
      );

      res.json({
        updatedCount,
        newAlerts,
        warnings: Array.from(new Set(warnings)),
        games: fetched.games,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Roblox API sync failed.',
      });
    }
  });

  // Collect fresh snapshots for all currently tracked games
  app.post('/api/roblox/snapshot-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      const existing = await getAllEnrichedGames();
      const ids = existing.map((g) => g.universeId);
      const fetched = await fetchGamesByUniverseIds(ids);
      if (fetched.games.length > 0) {
        registerExternallyFetchedGames(fetched.games);
      }
      const { updatedCount, newAlerts } = await upsertRobloxGamesAndSnapshots(
        fetched.games,
        req.dbUserId
      );
      res.json({
        updatedCount,
        newAlerts,
        warnings: fetched.errors,
        collectedAt: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Snapshot collection failed.',
      });
    }
  });

  // Watchlist
  app.post('/api/watchlist/toggle', requireAuth, async (req: AuthRequest, res) => {
    try {
      const gameId = Number(req.body?.gameId);
      if (!Number.isFinite(gameId)) return res.status(400).json({ error: 'Invalid gameId' });
      const result = await toggleWatchlistItem(req.dbUserId!, gameId);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Watchlist error' });
    }
  });

  // Collections
  app.post('/api/collections', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name, description, tags } = req.body as {
        name?: string;
        description?: string;
        tags?: string[];
      };
      if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Collection name is required.' });
      }
      const created = await createCollection(
        req.dbUserId!,
        name.trim(),
        description?.trim() ?? null,
        Array.isArray(tags) ? tags : []
      );
      res.json(created);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Collection error' });
    }
  });

  app.delete('/api/collections/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid collection id' });
      await deleteCollection(req.dbUserId!, id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Delete error' });
    }
  });

  app.post('/api/collections/:id/games', requireAuth, async (req: AuthRequest, res) => {
    try {
      const collectionId = Number(req.params.id);
      const gameId = Number(req.body?.gameId);
      if (!Number.isFinite(collectionId) || collectionId <= 0 || !Number.isFinite(gameId) || gameId <= 0) {
        return res.status(400).json({ error: 'Invalid collectionId or gameId' });
      }
      const privateNote = typeof req.body?.privateNote === 'string' ? req.body.privateNote : null;
      await addGameToCollection(req.dbUserId!, collectionId, gameId, privateNote);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Collection update error' });
    }
  });

  app.delete('/api/collections/:id/games/:gameId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const collectionId = Number(req.params.id);
      const gameId = Number(req.params.gameId);
      if (!Number.isFinite(collectionId) || collectionId <= 0 || !Number.isFinite(gameId) || gameId <= 0) {
        return res.status(400).json({ error: 'Invalid collectionId or gameId' });
      }
      await removeGameFromCollection(req.dbUserId!, collectionId, gameId);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Remove error' });
    }
  });

  // Saved Analyze filters
  app.post('/api/saved-filters', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body as {
        id?: number;
        name?: string;
        description?: string;
        filterConfiguration?: FilterGroup;
        sortConfiguration?: SortRule[];
        visibleColumns?: string[];
        timePeriod?: string;
      };
      if (!body.name?.trim() || !body.filterConfiguration) {
        return res.status(400).json({ error: 'Name and filterConfiguration are required.' });
      }
      const saved = await saveFilterPreset(req.dbUserId!, {
        id: body.id,
        name: body.name.trim(),
        description: body.description ?? null,
        filterConfiguration: body.filterConfiguration,
        sortConfiguration: body.sortConfiguration ?? [],
        visibleColumns: body.visibleColumns ?? null,
        timePeriod: body.timePeriod ?? '7d',
      });
      res.json(saved);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Save filter error' });
    }
  });

  app.delete('/api/saved-filters/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid filter id' });
      await deleteFilterPreset(req.dbUserId!, id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Delete filter error' });
    }
  });

  // Research Notes
  app.post('/api/notes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { gameId, content, category } = req.body as {
        gameId?: number;
        content?: string;
        category?: string;
      };
      if (!gameId || !content?.trim()) {
        return res.status(400).json({ error: 'gameId and content are required.' });
      }
      const note = await createResearchNote(
        req.dbUserId!,
        Number(gameId),
        content.trim(),
        category?.trim() || 'General Observation'
      );
      res.json(note);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Save note error' });
    }
  });

  app.delete('/api/notes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid note id' });
      await deleteResearchNote(req.dbUserId!, id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Delete note error' });
    }
  });

  // Alerts & Notifications
  app.post('/api/alerts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { gameId, alertType, threshold } = req.body as {
        gameId?: number;
        alertType?: AlertType;
        threshold?: number;
      };
      if (!gameId || !alertType || threshold === undefined) {
        return res.status(400).json({ error: 'gameId, alertType, and threshold are required.' });
      }
      const created = await createAlertRule(
        req.dbUserId!,
        Number(gameId),
        alertType,
        Number(threshold)
      );
      res.json(created);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Alert create error' });
    }
  });

  app.put('/api/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid alert id' });
      await toggleAlertRule(req.dbUserId!, id, Boolean(req.body?.enabled));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Alert update error' });
    }
  });

  app.delete('/api/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: 'Invalid alert id' });
      await deleteAlertRule(req.dbUserId!, id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Alert delete error' });
    }
  });

  app.post('/api/notifications/read', requireAuth, async (req: AuthRequest, res) => {
    try {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : undefined;
      await markNotificationsRead(req.dbUserId!, ids);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Notification error' });
    }
  });

  // Saved Comparisons
  app.post('/api/comparisons', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name, gameIds } = req.body as { name?: string; gameIds?: number[] };
      if (!name?.trim() || !Array.isArray(gameIds) || gameIds.length < 2) {
        return res.status(400).json({ error: 'Name and at least 2 gameIds are required.' });
      }
      const created = await saveComparisonPreset(req.dbUserId!, name.trim(), gameIds.map(Number));
      res.json(created);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Save comparison error' });
    }
  });

  app.delete('/api/comparisons/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await deleteComparisonPreset(req.dbUserId!, Number(req.params.id));
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Delete comparison error' });
    }
  });

  // Settings
  app.put('/api/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { theme, preferences } = req.body as {
        theme?: 'dark' | 'light';
        preferences?: UserPreferences;
      };
      await updateUserSettings(
        req.dbUserId!,
        theme === 'light' ? 'light' : 'dark',
        preferences!
      );
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Settings error' });
    }
  });

  // Vite middleware in dev, static build in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MT Studio intelligence server listening on http://localhost:${PORT}`);
    ensureAutoIndexerStarted();
  });
}

startServer().catch((err) => {
  console.error('Failed to start MT Studio server:', err);
  process.exit(1);
});
