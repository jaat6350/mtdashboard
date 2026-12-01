import type {
  CalculatedMetrics,
  DataFreshness,
  EnrichedGame,
  FilterCondition,
  FilterGroup,
  GameRecord,
  GameSnapshot,
  HiddenGemCategory,
  HiddenGemResult,
  HiddenGemWeights,
  MetricFieldKey,
  SortRule,
  TrendingCategory,
  TrendingWindow,
} from '../types/mt';

export const DEFAULT_HIDDEN_GEM_WEIGHTS: HiddenGemWeights = {
  growth: 30,
  engagement: 20,
  consistency: 20,
  ccuToVisits: 15,
  recentActivity: 10,
  historical: 5,
};

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'Unavailable';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Math.round(value).toLocaleString('en-US');
}

export function formatExactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'Unavailable';
  return Math.round(value).toLocaleString('en-US');
}

export function formatPercent(value: number | null | undefined, signed = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'Unavailable';
  const prefix = signed && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(1)}%`;
}

export function calculateLikeRatio(likes: number | null, dislikes: number | null): number | null {
  if (likes === null || dislikes === null) return null;
  const total = likes + dislikes;
  if (total <= 0) return null;
  return (likes / total) * 100;
}

export function findSnapshotNearTime(
  snapshots: GameSnapshot[],
  targetMs: number,
  maxToleranceMs: number
): GameSnapshot | null {
  let best: GameSnapshot | null = null;
  let bestDiff = Infinity;
  for (const snap of snapshots) {
    if (snap.ccu === null || snap.collectionStatus === 'unavailable') continue;
    const t = new Date(snap.collectedAt).getTime();
    const diff = Math.abs(t - targetMs);
    if (diff <= maxToleranceMs && diff < bestDiff) {
      bestDiff = diff;
      best = snap;
    }
  }
  return best;
}

export function computeDataFreshness(lastSyncedAt: string | null, nowMs: number): DataFreshness {
  if (!lastSyncedAt) return 'unavailable';
  const ageMin = (nowMs - new Date(lastSyncedAt).getTime()) / 60_000;
  if (ageMin <= 15) return 'live';
  if (ageMin <= 180) return 'recent';
  if (ageMin <= 1440) return 'historical';
  return 'stale';
}

export function calculateMetricsForGame(
  game: GameRecord,
  rawSnapshots: GameSnapshot[],
  nowMs: number = Date.now()
): CalculatedMetrics {
  const sorted = [...rawSnapshots].sort(
    (a, b) => new Date(a.collectedAt).getTime() - new Date(b.collectedAt).getTime()
  );

  const validCcuSnaps = sorted.filter(
    (s) => s.ccu !== null && s.collectionStatus !== 'unavailable'
  );

  const likeRatio = calculateLikeRatio(game.likes, game.dislikes);
  const favoritesToVisitsRatio =
    game.favorites !== null && game.visits !== null && game.visits > 0
      ? (game.favorites / game.visits) * 100
      : null;
  const visitToCcuRatio =
    game.visits !== null && game.playing !== null && game.playing > 0
      ? game.visits / game.playing
      : null;

  const latestValid = validCcuSnaps.length > 0 ? validCcuSnaps[validCcuSnaps.length - 1] : null;
  const latestCcu = game.playing ?? latestValid?.ccu ?? null;
  const latestTimeMs = latestValid
    ? new Date(latestValid.collectedAt).getTime()
    : game.lastSyncedAt
    ? new Date(game.lastSyncedAt).getTime()
    : nowMs;

  const calcWindowDelta = (windowHours: number, toleranceHours: number) => {
    if (latestCcu === null || validCcuSnaps.length < 2) return { abs: null, pct: null };
    const targetMs = latestTimeMs - windowHours * 3600_000;
    const base = findSnapshotNearTime(validCcuSnaps, targetMs, toleranceHours * 3600_000);
    if (!base || base.ccu === null || base.collectedAt === latestValid?.collectedAt) {
      return { abs: null, pct: null };
    }
    const abs = latestCcu - base.ccu;
    const pct = base.ccu > 0 ? (abs / base.ccu) * 100 : null;
    return { abs, pct };
  };

  const d1h = calcWindowDelta(1, 0.75);
  const d6h = calcWindowDelta(6, 2);
  const d24h = calcWindowDelta(24, 6);
  const d7d = calcWindowDelta(24 * 7, 24);
  const d30d = calcWindowDelta(24 * 30, 72);

  // Prior 24h growth for acceleration
  let growthAcceleration: number | null = null;
  if (d24h.pct !== null && validCcuSnaps.length >= 3) {
    const snap24 = findSnapshotNearTime(validCcuSnaps, latestTimeMs - 24 * 3600_000, 6 * 3600_000);
    const snap48 = findSnapshotNearTime(validCcuSnaps, latestTimeMs - 48 * 3600_000, 8 * 3600_000);
    if (snap24?.ccu !== null && snap24?.ccu !== undefined && snap48?.ccu && snap48.ccu > 0) {
      const prior24Pct = ((snap24.ccu - snap48.ccu) / snap48.ccu) * 100;
      growthAcceleration = d24h.pct - prior24Pct;
    }
  }

  // Visit & favorites velocity from snapshots
  let estimatedDailyVisitGrowth: number | null = null;
  let estimatedWeeklyVisitGrowth: number | null = null;
  let favoritesGrowth7dPct: number | null = null;

  const visitSnaps = sorted.filter((s) => s.visits !== null);
  if (visitSnaps.length >= 2) {
    const newestV = visitSnaps[visitSnaps.length - 1];
    const snap24v = findSnapshotNearTime(visitSnaps, latestTimeMs - 24 * 3600_000, 8 * 3600_000);
    if (snap24v && snap24v.visits !== null && newestV.visits !== null && newestV.id !== snap24v.id) {
      const hours =
        (new Date(newestV.collectedAt).getTime() - new Date(snap24v.collectedAt).getTime()) /
        3600_000;
      if (hours >= 6) {
        estimatedDailyVisitGrowth = Math.max(
          0,
          Math.round(((newestV.visits - snap24v.visits) / hours) * 24)
        );
      }
    }
    const snap7dv = findSnapshotNearTime(
      visitSnaps,
      latestTimeMs - 7 * 24 * 3600_000,
      36 * 3600_000
    );
    if (snap7dv && snap7dv.visits !== null && newestV.visits !== null && newestV.id !== snap7dv.id) {
      const days =
        (new Date(newestV.collectedAt).getTime() - new Date(snap7dv.collectedAt).getTime()) /
        (24 * 3600_000);
      if (days >= 2) {
        estimatedWeeklyVisitGrowth = Math.max(
          0,
          Math.round(((newestV.visits - snap7dv.visits) / days) * 7)
        );
      }
    }
  }

  const favSnaps = sorted.filter((s) => s.favorites !== null && s.favorites > 0);
  if (favSnaps.length >= 2) {
    const newestF = favSnaps[favSnaps.length - 1];
    const snap7df = findSnapshotNearTime(favSnaps, latestTimeMs - 7 * 24 * 3600_000, 36 * 3600_000);
    if (snap7df && snap7df.favorites && newestF.favorites !== null && newestF.id !== snap7df.id) {
      favoritesGrowth7dPct = ((newestF.favorites - snap7df.favorites) / snap7df.favorites) * 100;
    }
  }

  let peakCcu: number | null = game.playing;
  let avgCcu: number | null = null;
  let minCcu: number | null = null;
  let ccuVolatility: number | null = null;

  if (validCcuSnaps.length > 0) {
    const values = validCcuSnaps.map((s) => s.ccu as number);
    if (game.playing !== null) values.push(game.playing);
    peakCcu = Math.max(...values);
    minCcu = Math.min(...values);
    const sum = values.reduce((acc, v) => acc + v, 0);
    avgCcu = sum / values.length;
    if (values.length >= 2 && avgCcu > 0) {
      const variance =
        values.reduce((acc, v) => acc + Math.pow(v - (avgCcu as number), 2), 0) / values.length;
      ccuVolatility = (Math.sqrt(variance) / avgCcu) * 100;
    }
  }

  let positiveGrowthPeriods = 0;
  let negativeGrowthPeriods = 0;
  for (let i = 1; i < validCcuSnaps.length; i++) {
    const prev = validCcuSnaps[i - 1].ccu as number;
    const curr = validCcuSnaps[i].ccu as number;
    if (curr > prev) positiveGrowthPeriods++;
    else if (curr < prev) negativeGrowthPeriods++;
  }

  const totalDirectionalPeriods = positiveGrowthPeriods + negativeGrowthPeriods;
  const growthConsistency =
    totalDirectionalPeriods >= 2 ? (positiveGrowthPeriods / totalDirectionalPeriods) * 100 : null;

  let daysTracked = 0;
  let hasDataGaps = sorted.some((s) => s.collectionStatus === 'unavailable' || s.ccu === null);
  if (sorted.length >= 2) {
    const firstMs = new Date(sorted[0].collectedAt).getTime();
    const lastMs = new Date(sorted[sorted.length - 1].collectedAt).getTime();
    daysTracked = Math.max(0, Math.round(((lastMs - firstMs) / (24 * 3600_000)) * 10) / 10);
    for (let i = 1; i < sorted.length; i++) {
      const gapHours =
        (new Date(sorted[i].collectedAt).getTime() -
          new Date(sorted[i - 1].collectedAt).getTime()) /
        3600_000;
      if (gapHours > 48) {
        hasDataGaps = true;
        break;
      }
    }
  }

  return {
    likeRatio,
    favoritesToVisitsRatio,
    visitToCcuRatio,
    ccuChange1h: d1h.abs,
    ccuGrowthPct1h: d1h.pct,
    ccuChange6h: d6h.abs,
    ccuGrowthPct6h: d6h.pct,
    ccuChange24h: d24h.abs,
    ccuGrowthPct24h: d24h.pct,
    ccuChange7d: d7d.abs,
    ccuGrowthPct7d: d7d.pct,
    ccuChange30d: d30d.abs,
    ccuGrowthPct30d: d30d.pct,
    estimatedDailyVisitGrowth,
    estimatedWeeklyVisitGrowth,
    favoritesGrowth7dPct,
    peakCcu,
    avgCcu,
    minCcu,
    ccuVolatility,
    growthConsistency,
    growthAcceleration,
    daysTracked,
    snapshotCount: sorted.length,
    positiveGrowthPeriods,
    negativeGrowthPeriods,
    dataFreshness: computeDataFreshness(game.lastSyncedAt, nowMs),
    hasDataGaps,
  };
}

export function enrichGame(
  game: GameRecord,
  snapshots: GameSnapshot[],
  nowMs: number = Date.now()
): EnrichedGame {
  return {
    ...game,
    metrics: calculateMetricsForGame(game, snapshots, nowMs),
    snapshots,
  };
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, v));
}

export interface CatalogTokenCorpus {
  tokenCounts: Map<string, number>;
  totalGames: number;
}

const CONCEPT_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'you',
  'your',
  'are',
  'this',
  'that',
  'from',
  'into',
  'out',
  'off',
  'all',
  'new',
  'upd',
  'update',
  'updates',
  'beta',
  'alpha',
  'test',
  'testing',
  'release',
  'early',
  'access',
  'code',
  'codes',
  'free',
  'game',
  'games',
  'roblox',
  'play',
  'now',
  'join',
  'like',
  'favorite',
  'follow',
  'group',
  'vip',
  'event',
  'part',
  'chapter',
  'season',
  'vol',
  'v1',
  'v2',
  'v3',
  'fix',
  'fixes',
  'bug',
  'bugs',
  'more',
  'just',
  'get',
  'can',
  'has',
  'have',
  'will',
  'use',
  'how',
  'who',
  'what',
  'when',
  'where',
  'why',
  'welcome',
  'hello',
  'guys',
  'friends',
  'server',
  'private',
  'mobile',
  'console',
  'pc',
]);

const CLONE_TEMPLATE_PATTERNS: Array<{ pattern: RegExp; label: string; hardClone: boolean }> = [
  { pattern: /\bsteal\s+(a|an|with|from|all|the)\b/i, label: 'steal-template formula', hardClone: true },
  { pattern: /\bbrainrot\b|\bskibidi\b|\bsigma\b|\brizz\b/i, label: 'meme-trend template', hardClone: true },
  { pattern: /\b99\s+nights?\b/i, label: '99-nights clone formula', hardClone: true },
  { pattern: /\bfree\s+admin\b|\badmin\s+abuse\b/i, label: 'free-admin template', hardClone: true },
  { pattern: /\b(mega|super|ultra)\s+easy\s+obby\b/i, label: 'generic easy obby', hardClone: true },
  { pattern: /\bcart\s+ride\s+into\b/i, label: 'cart-ride template', hardClone: true },
  { pattern: /\b\+1\s+[a-z]+\s+every\s+(sec|second|min|minute)\b/i, label: '+1-per-second formula', hardClone: true },
  { pattern: /\bfind\s+the\s+(markers|buttons|memes|pets|morphs)\b/i, label: 'find-the-items template', hardClone: false },
  { pattern: /\bescape\s+.{1,24}\s+obby\b/i, label: 'escape-obby template', hardClone: false },
  { pattern: /\b(modded|reupload|remake|fangame|fan\s+made|but\s+better)\b/i, label: 'derivative/modded build', hardClone: false },
  { pattern: /\b(block\s+pvp|troll\s+tower|slap\s+tower|aura\s+rng)\b/i, label: 'saturated template mode', hardClone: false },
];

const TWIST_HOOK_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bbut\s+(you|every|if|no|only|it)\b/i, label: 'rule-twist constraint' },
  { pattern: /\bevery\s+(stage|step|death|hit|round|jump|room|kill)\b/i, label: 'escalating mechanic twist' },
  { pattern: /\b(one\s+life|no\s+jumping|without\s+moving|turn\s+into|swap\s+bodies|build\s+your\s+own|draw\s+your)\b/i, label: 'inventive rule hook' },
];

const INVENTIVE_MECHANIC_KEYWORDS = new Set([
  'alchemy',
  'arcade',
  'asymmetric',
  'automate',
  'automation',
  'bakery',
  'ballistic',
  'billiards',
  'blacksmith',
  'breach',
  'card',
  'cards',
  'cartography',
  'chess',
  'circuit',
  'clinic',
  'colony',
  'conveyor',
  'coop',
  'co-op',
  'courtroom',
  'craft',
  'crafting',
  'deck',
  'deckbuilder',
  'delivery',
  'destruction',
  'detective',
  'dimension',
  'dispatch',
  'ecosystem',
  'egg',
  'engineering',
  'extraction',
  'factory',
  'forge',
  'gravity',
  'grid',
  'heist',
  'hex',
  'hybrid',
  'inventory',
  'journalism',
  'lighthouse',
  'logic',
  'mechanism',
  'meltdown',
  'museum',
  'mystery',
  'nuclear',
  'orbit',
  'origami',
  'permadeath',
  'photography',
  'physics',
  'pinball',
  'plots',
  'potion',
  'potions',
  'procedural',
  'program',
  'puzzle',
  'puzzles',
  'ragdoll',
  'reactor',
  'rhythm',
  'roguelike',
  'roguelite',
  'sandbox',
  'sculpture',
  'space',
  'spaceship',
  'stealth',
  'strategy',
  'submarine',
  'surgery',
  'symphony',
  'tactical',
  'terraform',
  'tinier',
  'train',
  'trains',
  'trap',
  'traps',
  'trial',
  'turn-based',
  'voxel',
  'wire',
  'wiring',
]);

const GENERIC_FILLER_KEYWORDS = new Set([
  'simulator',
  'tycoon',
  'obby',
  'tower',
  'rng',
  'pvp',
  'pets',
  'pet',
  'anime',
  'battlegrounds',
  'hangout',
  'roleplay',
  'rp',
  'clicker',
  'slap',
  'troll',
]);

function tokenizeConceptText(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ') // ignore bracketed [UPD] tags
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ');
  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 3 && !/^\d+$/.test(t) && !CONCEPT_STOPWORDS.has(t));
  return Array.from(new Set(tokens));
}

export function buildCatalogTokenFrequency(games: EnrichedGame[]): CatalogTokenCorpus {
  const tokenCounts = new Map<string, number>();
  for (const g of games) {
    const tokens = tokenizeConceptText(`${g.name} ${(g.description ?? '').slice(0, 220)}`);
    for (const tok of tokens) {
      tokenCounts.set(tok, (tokenCounts.get(tok) ?? 0) + 1);
    }
  }
  return { tokenCounts, totalGames: games.length };
}

export interface ConceptOriginalityEvaluation {
  originalityScore: number;
  isUniqueConcept: boolean;
  conceptSummary: string;
}

export function scoreConceptOriginality(
  game: GameRecord | EnrichedGame,
  corpus?: CatalogTokenCorpus
): ConceptOriginalityEvaluation {
  const title = game.name ?? '';
  const desc = (game.description ?? '').trim();
  const titleAndLead = `${title} ${desc.slice(0, 280)}`;

  let score = 52;
  const highlights: string[] = [];
  const penalties: string[] = [];
  let hasHardClone = false;

  for (const rule of CLONE_TEMPLATE_PATTERNS) {
    if (rule.pattern.test(titleAndLead)) {
      score -= rule.hardClone ? 40 : 22;
      if (rule.hardClone) hasHardClone = true;
      penalties.push(rule.label);
    }
  }

  const matchedTwists: string[] = [];
  for (const twist of TWIST_HOOK_PATTERNS) {
    if (twist.pattern.test(titleAndLead)) {
      matchedTwists.push(twist.label);
    }
  }
  if (matchedTwists.length > 0) {
    score += 20;
    highlights.push(matchedTwists[0]);
  }

  const titleTokens = tokenizeConceptText(title);
  const allTokens = tokenizeConceptText(titleAndLead);
  const mechanicMatches = allTokens.filter((t) => INVENTIVE_MECHANIC_KEYWORDS.has(t));
  if (mechanicMatches.length > 0) {
    score += Math.min(26, 12 + mechanicMatches.length * 6);
    highlights.push(`mechanic hook (${mechanicMatches.slice(0, 3).join(', ')})`);
  }

  const nonGenericTitleTokens = titleTokens.filter((t) => !GENERIC_FILLER_KEYWORDS.has(t));
  const genericTitleTokens = titleTokens.filter((t) => GENERIC_FILLER_KEYWORDS.has(t));
  if (titleTokens.length > 0 && nonGenericTitleTokens.length === 0) {
    score -= 18;
    penalties.push('generic title keywords only');
  } else if (
    genericTitleTokens.length >= 1 &&
    nonGenericTitleTokens.length <= 1 &&
    mechanicMatches.length === 0 &&
    matchedTwists.length === 0
  ) {
    score -= 10;
  }

  if (corpus && corpus.totalGames >= 10 && nonGenericTitleTokens.length > 0) {
    const rareThreshold = Math.max(2, Math.floor(corpus.totalGames * 0.015));
    const rareTitleTokens = nonGenericTitleTokens.filter(
      (tok) => (corpus.tokenCounts.get(tok) ?? 0) <= rareThreshold
    );
    if (rareTitleTokens.length >= 2) {
      score += 18;
      highlights.push(`distinct premise (${rareTitleTokens.slice(0, 2).join(', ')})`);
    } else if (rareTitleTokens.length === 1) {
      score += 10;
      highlights.push(`uncommon theme (${rareTitleTokens[0]})`);
    }
  } else if (nonGenericTitleTokens.length >= 2 && mechanicMatches.length === 0 && !hasHardClone) {
    // Fallback novelty credit when no catalog corpus is supplied
    score += 8;
    highlights.push('distinct title premise');
  }

  // Substantive non-spammy description explaining gameplay gives modest clarity credit
  const meaningfulDesc = desc.replace(/https?:\/\/\S+/g, '').trim();
  if (meaningfulDesc.length >= 70 && !/^(join|use code|codes?:)/i.test(meaningfulDesc)) {
    score += 6;
  }

  const originalityScore = clamp(Math.round(score));
  const isUniqueConcept = !hasHardClone && originalityScore >= 60;

  let conceptSummary = 'Standard genre framing without clear unique hook.';
  if (penalties.length > 0 && !isUniqueConcept) {
    conceptSummary = `Filtered as ${penalties.join(', ')}.`;
  } else if (highlights.length > 0) {
    const formatted = highlights.join(' + ');
    conceptSummary = `${formatted.charAt(0).toUpperCase()}${formatted.slice(1)}.`;
  } else if (isUniqueConcept) {
    conceptSummary = 'Original premise without saturated clone/template signals.';
  }

  return {
    originalityScore,
    isUniqueConcept,
    conceptSummary,
  };
}

export function scoreHiddenGem(
  game: EnrichedGame,
  weights: HiddenGemWeights = DEFAULT_HIDDEN_GEM_WEIGHTS,
  nowMs: number = Date.now(),
  corpus?: CatalogTokenCorpus
): HiddenGemResult {
  const m = game.metrics;
  const reasons: string[] = [];
  const signals: string[] = [];
  const categories: HiddenGemCategory[] = [];

  const visitsPerCcu =
    game.playing !== null && game.playing > 0 && game.visits !== null && game.visits > 0
      ? Math.round((game.visits / game.playing) * 10) / 10
      : null;

  const conceptEval = scoreConceptOriginality(game, corpus);

  // Data confidence (0-100): prevents missing data from inflating scores
  let confidencePts = 0;
  if (game.playing !== null) confidencePts += 20;
  if (game.visits !== null) confidencePts += 15;
  if (m.likeRatio !== null) confidencePts += 15;
  if (m.snapshotCount >= 3) confidencePts += 20;
  if (m.snapshotCount >= 8) confidencePts += 15;
  if (m.daysTracked >= 5) confidencePts += 15;
  if (m.hasDataGaps) confidencePts = Math.max(25, confidencePts - 10);
  const dataConfidence = clamp(confidencePts);

  // 1. Growth sub-score (0-100) based strictly on measured CCU growth
  let growthScore = 0;
  if (m.ccuGrowthPct7d !== null) {
    // Map -20%..+120% -> 0..100
    growthScore = clamp(((m.ccuGrowthPct7d + 10) / 130) * 100);
    if (m.ccuGrowthPct7d >= 15) {
      reasons.push(`CCU increased ${m.ccuGrowthPct7d.toFixed(1)}% over the past 7 days.`);
    }
  } else if (m.ccuGrowthPct24h !== null) {
    growthScore = clamp(((m.ccuGrowthPct24h + 10) / 90) * 100);
    if (m.ccuGrowthPct24h >= 12) {
      reasons.push(`CCU increased ${m.ccuGrowthPct24h.toFixed(1)}% over the past 24 hours.`);
    }
  }

  // 2. Engagement sub-score (0-100)
  let engagementScore = 0;
  if (m.likeRatio !== null) {
    // Map 60%..98% -> 0..100
    engagementScore = clamp(((m.likeRatio - 60) / 38) * 100);
    if (m.likeRatio >= 85) {
      reasons.push(`Strong community reception with ${m.likeRatio.toFixed(1)}% like ratio.`);
    }
  }
  if (m.favoritesGrowth7dPct !== null && m.favoritesGrowth7dPct >= 10) {
    engagementScore = clamp(engagementScore * 0.75 + clamp(m.favoritesGrowth7dPct * 2) * 0.25);
    reasons.push(`Favorites grew ${m.favoritesGrowth7dPct.toFixed(1)}% across recent snapshots.`);
  }

  // 3. Consistency sub-score (0-100)
  let consistencyScore = 0;
  if (m.growthConsistency !== null) {
    consistencyScore = clamp(m.growthConsistency);
    if (m.positiveGrowthPeriods >= 4 && m.growthConsistency >= 60) {
      reasons.push(
        `Positive CCU momentum across ${m.positiveGrowthPeriods} recorded snapshot intervals.`
      );
    }
  }

  // 4. CCU-to-visits efficiency score (0-100)
  let ccuToVisitsScore = 0;
  if (game.playing !== null && game.visits !== null && game.visits > 0) {
    const ccuPerMillionVisits = (game.playing / game.visits) * 1_000_000;
    // > 250 CCU per 1M visits is unusually high active concurrency relative to lifetime visits
    ccuToVisitsScore = clamp((ccuPerMillionVisits / 600) * 100);
    if (visitsPerCcu !== null && visitsPerCcu <= 500) {
      reasons.push(
        `Breakout CCU-to-visits ratio of 1 : ${visitsPerCcu.toLocaleString('en-US')} (${formatCompactNumber(game.playing)} CCU vs ${formatCompactNumber(game.visits)} visits).`
      );
    } else if (ccuPerMillionVisits >= 200) {
      reasons.push(
        `Current CCU (${formatCompactNumber(game.playing)}) is high relative to lifetime visits (${formatCompactNumber(game.visits)}).`
      );
    }
  }

  // 5. Recent activity score (0-100)
  let recentActivityScore = 0;
  if (game.updatedAt) {
    const daysSinceUpdate = (nowMs - new Date(game.updatedAt).getTime()) / (24 * 3600_000);
    if (daysSinceUpdate <= 7) recentActivityScore = 95;
    else if (daysSinceUpdate <= 30) recentActivityScore = 70;
    else if (daysSinceUpdate <= 90) recentActivityScore = 40;
    else recentActivityScore = 15;
    if (daysSinceUpdate <= 14) {
      reasons.push(`Experience metadata updated within the past ${Math.max(1, Math.round(daysSinceUpdate))} days.`);
    }
  }

  // 6. Historical performance score (0-100)
  let historicalScore = 0;
  if (m.peakCcu !== null && game.playing !== null && m.peakCcu > 0) {
    const ratio = game.playing / m.peakCcu;
    historicalScore = clamp(ratio * 100);
  }

  const totalWeight =
    weights.growth +
    weights.engagement +
    weights.consistency +
    weights.ccuToVisits +
    weights.recentActivity +
    weights.historical;

  const normFactor = totalWeight > 0 ? 1 / totalWeight : 0;
  const rawWeighted =
    (growthScore * weights.growth +
      engagementScore * weights.engagement +
      consistencyScore * weights.consistency +
      ccuToVisitsScore * weights.ccuToVisits +
      recentActivityScore * weights.recentActivity +
      historicalScore * weights.historical) *
    normFactor;

  // Dampen score proportionally when confidence is low so missing data never ranks artificially high
  const confidenceMultiplier = 0.4 + 0.6 * (dataConfidence / 100);
  const overallScore = Math.round(rawWeighted * confidenceMultiplier * 10) / 10;

  // Category classification based strictly on observed metrics
  const ccu = game.playing ?? 0;
  const visits = game.visits ?? Infinity;

  if (game.playing !== null && game.visits !== null && visits < 25_000_000 && (ccu >= 400 || (m.likeRatio ?? 0) >= 84)) {
    categories.push('Underrated Games');
  }
  if (m.ccuGrowthPct7d !== null && m.ccuGrowthPct7d >= 20) {
    categories.push('Rising Stars');
    signals.push('Strong recent growth');
  }
  if (game.playing !== null && ccu >= 100 && ccu <= 2500 && (m.likeRatio ?? 0) >= 82 && (m.growthConsistency ?? 0) >= 55) {
    categories.push('Small but Strong');
    signals.push('Unusual engagement');
  }
  if (m.growthAcceleration !== null && m.growthAcceleration >= 10 && (m.ccuGrowthPct24h ?? 0) >= 12) {
    categories.push('Breakout Potential');
    signals.push('Emerging interest');
  }
  if (game.playing !== null && game.visits !== null && game.visits > 0 && (game.playing / game.visits) * 1_000_000 >= 220) {
    categories.push('High CCU, Low Visits');
    signals.push('Potential opportunity');
  }
  const daysSinceDiscovered = (nowMs - new Date(game.firstDiscoveredAt).getTime()) / (24 * 3600_000);
  if (daysSinceDiscovered <= 7) {
    categories.push('Recently Discovered');
  }
  if (
    m.ccuGrowthPct7d !== null &&
    m.ccuGrowthPct7d >= 15 &&
    m.peakCcu !== null &&
    game.playing !== null &&
    game.playing < m.peakCcu * 0.75 &&
    (m.ccuGrowthPct30d ?? 0) < m.ccuGrowthPct7d
  ) {
    categories.push('Returning Hits');
    signals.push('Rising');
  }
  if (m.peakCcu !== null && game.playing !== null && m.peakCcu >= 3000 && game.playing <= m.peakCcu * 0.35) {
    categories.push('Sleeping Giants');
  }

  if (conceptEval.isUniqueConcept) {
    reasons.push(`Concept originality (${conceptEval.originalityScore}/100): ${conceptEval.conceptSummary}`);
    signals.unshift('Unique concept');
  }

  if (signals.length === 0 && overallScore >= 55) {
    signals.push('Potential opportunity');
  }

  if (reasons.length === 0) {
    reasons.push('Indexed in MT Studio; collecting additional snapshots to expand signal coverage.');
  }

  return {
    game,
    overallScore,
    growthScore: Math.round(growthScore),
    engagementScore: Math.round(engagementScore),
    consistencyScore: Math.round(consistencyScore),
    dataConfidence,
    visitsPerCcu,
    originalityScore: conceptEval.originalityScore,
    isUniqueConcept: conceptEval.isUniqueConcept,
    conceptSummary: conceptEval.conceptSummary,
    categories,
    signals,
    reasons,
  };
}

export function getFieldValue(game: EnrichedGame, field: MetricFieldKey): string | number | null {
  switch (field) {
    case 'playing':
      return game.playing;
    case 'peakCcu':
      return game.metrics.peakCcu;
    case 'avgCcu':
      return game.metrics.avgCcu;
    case 'minCcu':
      return game.metrics.minCcu;
    case 'ccuChange24h':
      return game.metrics.ccuChange24h;
    case 'ccuGrowthPct24h':
      return game.metrics.ccuGrowthPct24h;
    case 'ccuGrowthPct7d':
      return game.metrics.ccuGrowthPct7d;
    case 'ccuGrowthPct30d':
      return game.metrics.ccuGrowthPct30d;
    case 'visits':
      return game.visits;
    case 'visitToCcuRatio':
      return game.metrics.visitToCcuRatio;
    case 'estimatedDailyVisitGrowth':
      return game.metrics.estimatedDailyVisitGrowth;
    case 'estimatedWeeklyVisitGrowth':
      return game.metrics.estimatedWeeklyVisitGrowth;
    case 'favorites':
      return game.favorites;
    case 'likes':
      return game.likes;
    case 'likeRatio':
      return game.metrics.likeRatio;
    case 'favoritesToVisitsRatio':
      return game.metrics.favoritesToVisitsRatio;
    case 'ccuVolatility':
      return game.metrics.ccuVolatility;
    case 'growthConsistency':
      return game.metrics.growthConsistency;
    case 'daysTracked':
      return game.metrics.daysTracked;
    case 'positiveGrowthPeriods':
      return game.metrics.positiveGrowthPeriods;
    case 'negativeGrowthPeriods':
      return game.metrics.negativeGrowthPeriods;
    case 'maxPlayers':
      return game.maxPlayers;
    case 'genre':
      return game.genre;
    case 'creatorName':
      return game.creatorName;
    case 'creatorType':
      return game.creatorType;
    case 'name':
      return game.name;
    case 'description':
      return game.description;
    case 'createdAt':
      return game.createdAt ? new Date(game.createdAt).getTime() : null;
    case 'updatedAt':
      return game.updatedAt ? new Date(game.updatedAt).getTime() : null;
    default:
      return null;
  }
}

export function evaluateCondition(game: EnrichedGame, cond: FilterCondition): boolean {
  const rawVal = getFieldValue(game, cond.field);
  const isAvailable = rawVal !== null && rawVal !== undefined && rawVal !== '';

  let result = false;
  if (cond.operator === 'is_available') {
    result = isAvailable;
  } else if (cond.operator === 'is_unavailable') {
    result = !isAvailable;
  } else if (!isAvailable) {
    // Missing values never silently pass numeric/string comparisons as 0
    result = false;
  } else if (typeof rawVal === 'number') {
    const target = Number(cond.value);
    const targetTo = cond.valueTo !== undefined && cond.valueTo !== '' ? Number(cond.valueTo) : NaN;
    if (Number.isNaN(target)) {
      result = true;
    } else {
      switch (cond.operator) {
        case 'eq':
          result = rawVal === target;
          break;
        case 'neq':
          result = rawVal !== target;
          break;
        case 'gt':
          result = rawVal > target;
          break;
        case 'lt':
          result = rawVal < target;
          break;
        case 'gte':
          result = rawVal >= target;
          break;
        case 'lte':
          result = rawVal <= target;
          break;
        case 'between':
          result = !Number.isNaN(targetTo) ? rawVal >= target && rawVal <= targetTo : rawVal >= target;
          break;
        case 'not_between':
          result = !Number.isNaN(targetTo) ? rawVal < target || rawVal > targetTo : rawVal < target;
          break;
        case 'contains':
          result = String(rawVal).includes(cond.value);
          break;
        case 'not_contains':
          result = !String(rawVal).includes(cond.value);
          break;
      }
    }
  } else {
    const strVal = String(rawVal).toLowerCase();
    const targetStr = cond.value.trim().toLowerCase();
    if (!targetStr) {
      result = true;
    } else {
      switch (cond.operator) {
        case 'eq':
          result = strVal === targetStr;
          break;
        case 'neq':
          result = strVal !== targetStr;
          break;
        case 'contains':
          result = strVal.includes(targetStr);
          break;
        case 'not_contains':
          result = !strVal.includes(targetStr);
          break;
        default:
          result = false;
      }
    }
  }

  return cond.negate ? !result : result;
}

export function evaluateFilterGroup(game: EnrichedGame, group: FilterGroup): boolean {
  if (group.children.length === 0) return true;
  const evalChild = (child: FilterCondition | FilterGroup): boolean =>
    child.type === 'group' ? evaluateFilterGroup(game, child) : evaluateCondition(game, child);

  const raw =
    group.logic === 'AND' ? group.children.every(evalChild) : group.children.some(evalChild);
  return group.negate ? !raw : raw;
}

export function sortEnrichedGames(games: EnrichedGame[], rules: SortRule[]): EnrichedGame[] {
  if (rules.length === 0) return [...games];
  return [...games].sort((a, b) => {
    for (const rule of rules) {
      const av = getFieldValue(a, rule.field);
      const bv = getFieldValue(b, rule.field);
      if (av === null && bv === null) continue;
      if (av === null) return 1; // Always push unavailable values to the bottom
      if (bv === null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        if (av !== bv) return rule.direction === 'asc' ? av - bv : bv - av;
      } else {
        const cmp = String(av).localeCompare(String(bv));
        if (cmp !== 0) return rule.direction === 'asc' ? cmp : -cmp;
      }
    }
    return 0;
  });
}

export interface TrendingEntry {
  game: EnrichedGame;
  deltaAbs: number | null;
  growthPct: number | null;
  score: number;
  observationSupported: boolean;
}

export function rankTrendingGames(
  games: EnrichedGame[],
  category: TrendingCategory,
  window: TrendingWindow,
  nowMs: number = Date.now()
): TrendingEntry[] {
  const getWindowMetrics = (g: EnrichedGame) => {
    switch (window) {
      case '1h':
        return { abs: g.metrics.ccuChange1h, pct: g.metrics.ccuGrowthPct1h };
      case '6h':
        return { abs: g.metrics.ccuChange6h, pct: g.metrics.ccuGrowthPct6h };
      case '24h':
        return { abs: g.metrics.ccuChange24h, pct: g.metrics.ccuGrowthPct24h };
      case '7d':
        return { abs: g.metrics.ccuChange7d, pct: g.metrics.ccuGrowthPct7d };
      case '30d':
        return { abs: g.metrics.ccuChange30d, pct: g.metrics.ccuGrowthPct30d };
    }
  };

  const entries: TrendingEntry[] = [];
  for (const g of games) {
    const { abs, pct } = getWindowMetrics(g);
    const hasObs = category === 'Highest CCU' ? g.playing !== null : abs !== null && pct !== null;
    if (!hasObs) continue;

    if (category === 'New Trending Games') {
      const daysOld = g.createdAt
        ? (nowMs - new Date(g.createdAt).getTime()) / (24 * 3600_000)
        : 999;
      if (daysOld > 180 || (pct ?? 0) <= 0) continue;
    }
    if (category === 'Rising Small Games') {
      if ((g.playing ?? 0) > 5000 || (pct ?? 0) <= 5) continue;
    }
    if (category === 'Returning Popular Games') {
      if (
        (pct ?? 0) <= 5 ||
        g.metrics.peakCcu === null ||
        (g.playing ?? 0) >= g.metrics.peakCcu * 0.85
      ) {
        continue;
      }
    }
    if (category === 'Most Consistent Growth') {
      if ((g.metrics.growthConsistency ?? 0) < 55 || (pct ?? 0) <= 0) continue;
    }

    let score = 0;
    const normAbs = Math.max(0, abs ?? 0);
    const normPct = Math.max(0, pct ?? 0);
    const consistency = g.metrics.growthConsistency ?? 50;
    const accel = Math.max(0, g.metrics.growthAcceleration ?? 0);

    switch (category) {
      case 'Trending Now':
        score = normPct * 0.45 + Math.log10(normAbs + 1) * 18 + consistency * 0.25 + accel * 0.2;
        break;
      case 'Fastest Growing':
        score = pct ?? -999;
        break;
      case 'Biggest CCU Increase':
        score = abs ?? -999999;
        break;
      case 'Highest CCU':
        score = g.playing ?? -1;
        break;
      case 'New Trending Games':
        score = normPct * 0.6 + Math.log10(normAbs + 1) * 15;
        break;
      case 'Rising Small Games':
        score = normPct * 0.7 + consistency * 0.3;
        break;
      case 'Returning Popular Games':
        score = normPct * 0.6 + Math.log10((g.metrics.peakCcu ?? 1) + 1) * 12;
        break;
      case 'Most Consistent Growth':
        score = consistency * 0.7 + Math.min(normPct, 100) * 0.3;
        break;
    }

    entries.push({
      game: g,
      deltaAbs: abs,
      growthPct: pct,
      score: Math.round(score * 10) / 10,
      observationSupported: true,
    });
  }

  return entries.sort((a, b) => b.score - a.score);
}

export function buildCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const escape = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}
