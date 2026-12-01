import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalogTokenFrequency,
  buildCsv,
  calculateLikeRatio,
  calculateMetricsForGame,
  enrichGame,
  evaluateFilterGroup,
  rankTrendingGames,
  scoreConceptOriginality,
  scoreHiddenGem,
  sortEnrichedGames,
} from './analytics';
import type { FilterGroup, GameRecord, GameSnapshot } from '../types/mt';

const NOW = new Date('2026-12-01T10:00:00.000Z').getTime();

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    id: 1,
    universeId: 10001,
    rootPlaceId: 20001,
    name: 'Abyssal Relic Hunters',
    description: 'Deep sea exploration simulator',
    creatorId: 500,
    creatorName: 'Tideworks',
    creatorType: 'Group',
    creatorGroupName: 'Tideworks Studio',
    genre: 'Adventure',
    playing: 3200,
    visits: 4_500_000,
    favorites: 180_000,
    likes: 45_000,
    dislikes: 4_000,
    maxPlayers: 20,
    iconUrl: null,
    thumbnailUrl: null,
    robloxUrl: 'https://www.roblox.com/games/20001',
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    firstDiscoveredAt: '2026-11-26T00:00:00.000Z',
    lastSyncedAt: new Date(NOW - 5 * 60_000).toISOString(),
    lastMetadataSyncedAt: new Date(NOW - 60 * 60_000).toISOString(),
    trackingStatus: 'active',
    dataSource: 'seed_baseline',
    ...overrides,
  };
}

function makeSnapshots(ccuPoints: Array<{ hoursAgo: number; ccu: number | null; visits?: number }>): GameSnapshot[] {
  return ccuPoints.map((p, idx) => ({
    id: idx + 1,
    gameId: 1,
    universeId: 10001,
    ccu: p.ccu,
    visits: p.visits ?? 4_000_000 + idx * 50_000,
    favorites: 160_000 + idx * 2000,
    likes: 44_000 + idx * 100,
    dislikes: 4_000,
    collectedAt: new Date(NOW - p.hoursAgo * 3600_000).toISOString(),
    collectionStatus: p.ccu === null ? 'unavailable' : 'complete',
  }));
}

test('like ratio and missing data remain honest', () => {
  assert.equal(Math.round((calculateLikeRatio(90, 10) ?? 0) * 10) / 10, 90);
  assert.equal(calculateLikeRatio(0, 0), null);
  assert.equal(calculateLikeRatio(null, 10), null);

  const sparseGame = makeGame({ playing: null, likes: null, dislikes: null });
  const metrics = calculateMetricsForGame(sparseGame, [], NOW);
  assert.equal(metrics.likeRatio, null);
  assert.equal(metrics.ccuGrowthPct24h, null);
  assert.equal(metrics.ccuGrowthPct7d, null);
  assert.equal(metrics.peakCcu, null);
});

test('historical CCU growth, peak, and consistency calculations', () => {
  const game = makeGame({ playing: 3200 });
  const snaps = makeSnapshots([
    { hoursAgo: 168, ccu: 1600 }, // 7d ago -> +100%
    { hoursAgo: 120, ccu: 1900 },
    { hoursAgo: 72, ccu: 2100 },
    { hoursAgo: 48, ccu: 2300 },
    { hoursAgo: 24, ccu: 2600 }, // 24h ago -> +23.08%
    { hoursAgo: 6, ccu: 2900 },
    { hoursAgo: 1, ccu: 3100 },
    { hoursAgo: 0, ccu: 3200 },
  ]);
  const m = calculateMetricsForGame(game, snaps, NOW);
  assert.equal(m.peakCcu, 3200);
  assert.equal(m.minCcu, 1600);
  assert.ok(m.ccuGrowthPct7d !== null && Math.abs(m.ccuGrowthPct7d - 100) < 0.5);
  assert.ok(m.ccuGrowthPct24h !== null && Math.abs(m.ccuGrowthPct24h - 23.07) < 0.5);
  assert.equal(m.growthConsistency, 100);
  assert.equal(m.positiveGrowthPeriods, 7);
});

test('nested AND/OR Analyze filter engine and missing-value safety', () => {
  const g1 = enrichGame(
    makeGame({ id: 1, name: 'High CCU Low Visits', playing: 2500, visits: 10_000_000 }),
    makeSnapshots([{ hoursAgo: 24, ccu: 2000 }, { hoursAgo: 0, ccu: 2500 }]),
    NOW
  );
  const g2 = enrichGame(
    makeGame({ id: 2, name: 'Missing Likes Game', playing: 500, visits: 90_000_000, likes: null, dislikes: null }),
    makeSnapshots([{ hoursAgo: 24, ccu: 300 }, { hoursAgo: 0, ccu: 500 }]),
    NOW
  );

  const filter: FilterGroup = {
    id: 'root',
    type: 'group',
    logic: 'OR',
    children: [
      {
        id: 'g1',
        type: 'group',
        logic: 'AND',
        children: [
          { id: 'c1', type: 'condition', field: 'playing', operator: 'gt', value: '2000' },
          { id: 'c2', type: 'condition', field: 'visits', operator: 'lt', value: '50000000' },
        ],
      },
      {
        id: 'c3',
        type: 'condition',
        field: 'likeRatio',
        operator: 'gt',
        value: '85',
      },
    ],
  };

  assert.equal(evaluateFilterGroup(g1, filter), true);
  // Missing likeRatio must NOT be treated as 0 or pass > 85
  assert.equal(evaluateFilterGroup(g2, filter), false);

  const unavailableCheck: FilterGroup = {
    id: 'root2',
    type: 'group',
    logic: 'AND',
    children: [{ id: 'u1', type: 'condition', field: 'likeRatio', operator: 'is_unavailable', value: '' }],
  };
  assert.equal(evaluateFilterGroup(g2, unavailableCheck), true);
});

test('multi-rule sorting puts nulls last', () => {
  const g1 = enrichGame(makeGame({ id: 1, playing: 1000, likes: 90, dislikes: 10 }), [], NOW);
  const g2 = enrichGame(makeGame({ id: 2, playing: 1000, likes: 95, dislikes: 5 }), [], NOW);
  const g3 = enrichGame(makeGame({ id: 3, playing: null }), [], NOW);

  const sorted = sortEnrichedGames([g3, g1, g2], [
    { field: 'playing', direction: 'desc' },
    { field: 'likeRatio', direction: 'desc' },
  ]);
  assert.deepEqual(
    sorted.map((g) => g.id),
    [2, 1, 3]
  );
});

test('Hidden Gems scoring produces evidence-backed reasons and confidence penalty for sparse data', () => {
  const rich = enrichGame(
    makeGame({ id: 1, playing: 3200, visits: 4_500_000 }),
    makeSnapshots([
      { hoursAgo: 168, ccu: 1400 },
      { hoursAgo: 120, ccu: 1700 },
      { hoursAgo: 96, ccu: 2000 },
      { hoursAgo: 72, ccu: 2200 },
      { hoursAgo: 48, ccu: 2500 },
      { hoursAgo: 24, ccu: 2800 },
      { hoursAgo: 6, ccu: 3000 },
      { hoursAgo: 0, ccu: 3200 },
    ]),
    NOW
  );
  const sparse = enrichGame(
    makeGame({ id: 2, playing: 3200, visits: 4_500_000, likes: null, dislikes: null }),
    [],
    NOW
  );

  const richScore = scoreHiddenGem(rich, undefined, NOW);
  const sparseScore = scoreHiddenGem(sparse, undefined, NOW);

  assert.ok(richScore.overallScore > sparseScore.overallScore);
  assert.ok(richScore.dataConfidence > sparseScore.dataConfidence);
  assert.ok(richScore.reasons.length >= 2);
  assert.ok(richScore.categories.includes('Rising Stars'));
});

test('Trending engine only includes games with valid observations for the window', () => {
  const with7d = enrichGame(
    makeGame({ id: 1, playing: 3000 }),
    makeSnapshots([
      { hoursAgo: 168, ccu: 1500 },
      { hoursAgo: 0, ccu: 3000 },
    ]),
    NOW
  );
  const only1h = enrichGame(
    makeGame({ id: 2, playing: 3000 }),
    makeSnapshots([
      { hoursAgo: 1, ccu: 2000 },
      { hoursAgo: 0, ccu: 3000 },
    ]),
    NOW
  );
  const ranked7d = rankTrendingGames([with7d, only1h], 'Fastest Growing', '7d', NOW);
  assert.equal(ranked7d.length, 1);
  assert.equal(ranked7d[0].game.id, 1);
});

test('CSV export quotes values safely', () => {
  const csv = buildCsv(['Game', 'CCU'], [['Obby, "Extreme"', 1200]]);
  assert.equal(csv, 'Game,CCU\n"Obby, ""Extreme""",1200');
});

test('Concept originality separates unique premises/twists from saturated clone templates', () => {
  const catalogGames = [
    enrichGame(makeGame({ id: 10, name: 'Steal a Brainrot', description: 'Steal brainrots!' }), [], NOW),
    enrichGame(makeGame({ id: 11, name: 'Steal with Spider Arms', description: 'Steal items from rivals' }), [], NOW),
    enrichGame(makeGame({ id: 12, name: 'Make Cards!', description: 'Design and collect custom trading cards in a player-run studio.' }), [], NOW),
    enrichGame(makeGame({ id: 13, name: 'obby but you get tinier every stage', description: 'Precision platformer where your avatar shrinks after every checkpoint.' }), [], NOW),
    enrichGame(makeGame({ id: 14, name: 'Meltdown Tycoon', description: 'Manage reactor cooling, wiring circuits, and prevent nuclear meltdowns.' }), [], NOW),
    enrichGame(makeGame({ id: 15, name: 'Mega Easy Obby', description: 'Join our group for codes!' }), [], NOW),
    enrichGame(makeGame({ id: 16, name: '99 Nights in the Forest Modded', description: 'Survive 99 nights' }), [], NOW),
    enrichGame(makeGame({ id: 17, name: 'Realistic Ragdoll Traps', description: 'Physics ragdoll sandbox with custom trap contraptions.' }), [], NOW),
    enrichGame(makeGame({ id: 18, name: 'Free Admin Hangout', description: 'Free admin!' }), [], NOW),
    enrichGame(makeGame({ id: 19, name: 'Block Building Sandbox', description: 'Creative voxel building plots with logic circuits.' }), [], NOW),
  ];

  const corpus = buildCatalogTokenFrequency(catalogGames);

  const cards = scoreConceptOriginality(catalogGames[2], corpus);
  const tinyObby = scoreConceptOriginality(catalogGames[3], corpus);
  const meltdown = scoreConceptOriginality(catalogGames[4], corpus);
  const ragdoll = scoreConceptOriginality(catalogGames[7], corpus);

  const stealClone = scoreConceptOriginality(catalogGames[1], corpus);
  const easyObby = scoreConceptOriginality(catalogGames[5], corpus);
  const nightsMod = scoreConceptOriginality(catalogGames[6], corpus);
  const freeAdmin = scoreConceptOriginality(catalogGames[8], corpus);

  assert.equal(cards.isUniqueConcept, true);
  assert.equal(tinyObby.isUniqueConcept, true);
  assert.equal(meltdown.isUniqueConcept, true);
  assert.equal(ragdoll.isUniqueConcept, true);

  assert.equal(stealClone.isUniqueConcept, false);
  assert.equal(easyObby.isUniqueConcept, false);
  assert.equal(nightsMod.isUniqueConcept, false);
  assert.equal(freeAdmin.isUniqueConcept, false);
});

test('Hidden Gems computes exact visitsPerCcu ratio for threshold checks like 100:1000 and 3000:600000', () => {
  const breakout = enrichGame(
    makeGame({
      id: 21,
      name: 'Make Cards!',
      description: 'Design custom cards and trade decks with other players.',
      playing: 3000,
      visits: 450_000,
    }),
    [],
    NOW
  );
  const ultraEarly = enrichGame(
    makeGame({
      id: 22,
      name: 'Reactor Logic Sandbox',
      description: 'Wire cooling loops and prevent reactor meltdowns.',
      playing: 100,
      visits: 900,
    }),
    [],
    NOW
  );
  const saturated = enrichGame(
    makeGame({
      id: 23,
      name: 'Alchemy Factory',
      description: 'Brew potions on automated conveyor belts.',
      playing: 3000,
      visits: 60_000_000,
    }),
    [],
    NOW
  );

  const resBreakout = scoreHiddenGem(breakout, undefined, NOW);
  const resUltra = scoreHiddenGem(ultraEarly, undefined, NOW);
  const resSaturated = scoreHiddenGem(saturated, undefined, NOW);

  assert.equal(resBreakout.visitsPerCcu, 150);
  assert.ok(resBreakout.visitsPerCcu <= 600_000 / 3000);
  assert.equal(resUltra.visitsPerCcu, 9);
  assert.ok(resUltra.visitsPerCcu <= 1000 / 100);
  assert.equal(resSaturated.visitsPerCcu, 20000);
  assert.ok(resSaturated.visitsPerCcu > 600_000 / 3000);
});
