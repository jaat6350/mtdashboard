import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, Info, RefreshCw } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  buildCatalogTokenFrequency,
  evaluateFilterGroup,
  formatCompactNumber,
  formatPercent,
  rankTrendingGames,
  scoreHiddenGem,
} from '../lib/analytics';
import { GameArtwork } from '../components/GameArtwork';
import { QuickActionsMenu } from '../components/QuickActionsMenu';

interface MetricCardInfo {
  label: string;
  value: string;
  delta?: string | null;
  positive?: boolean | null;
  tooltip: string;
}

export const OverviewView: React.FC = () => {
  const { games, savedFilters, preferences, navigateTo, refreshAllSnapshots } = useWorkspace();
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const stats = useMemo(() => {
    const now = Date.now();
    const totalIndexed = games.length;
    const totalActiveCcu = games.reduce((acc, g) => acc + (g.playing ?? 0), 0);

    const gaining = games.filter((g) => (g.metrics.ccuChange24h ?? 0) > 0).length;
    const losing = games.filter((g) => (g.metrics.ccuChange24h ?? 0) < 0).length;
    const trending = rankTrendingGames(games, 'Trending Now', '24h', now).filter(
      (t) => (t.growthPct ?? 0) >= 8
    ).length;
    const discoveredToday = games.filter(
      (g) => now - new Date(g.firstDiscoveredAt).getTime() <= 48 * 3600_000
    ).length;
    const withHistory = games.filter((g) => g.metrics.snapshotCount >= 2).length;
    const liveApiCount = games.filter((g) => g.dataSource === 'roblox_public_api').length;

    const matchingSaved = new Set<number>();
    for (const sf of savedFilters) {
      for (const g of games) {
        if (evaluateFilterGroup(g, sf.filterConfiguration)) matchingSaved.add(g.id);
      }
    }

    // Aggregate 24h previous CCU where snapshots exist
    const prev24hTotal = games.reduce((acc, g) => {
      if (g.playing === null) return acc;
      if (g.metrics.ccuChange24h === null) return acc + g.playing;
      return acc + Math.max(0, g.playing - g.metrics.ccuChange24h);
    }, 0);
    const totalCcuDeltaPct =
      prev24hTotal > 0 ? ((totalActiveCcu - prev24hTotal) / prev24hTotal) * 100 : null;

    return {
      totalIndexed,
      totalActiveCcu,
      totalCcuDeltaPct,
      trending,
      gaining,
      losing,
      discoveredToday,
      withHistory,
      liveApiCount,
      matchingSavedCount: matchingSaved.size,
    };
  }, [games, savedFilters]);

  const metricCards: MetricCardInfo[] = [
    {
      label: 'Indexed Experiences',
      value: formatCompactNumber(stats.totalIndexed),
      delta: `${stats.liveApiCount} live API`,
      positive: true,
      tooltip: 'Total Roblox experiences indexed in MT Studio (subset of Roblox platform).',
    },
    {
      label: 'Tracked Active CCU',
      value: formatCompactNumber(stats.totalActiveCcu),
      delta: stats.totalCcuDeltaPct !== null ? formatPercent(stats.totalCcuDeltaPct, true) : null,
      positive: stats.totalCcuDeltaPct !== null ? stats.totalCcuDeltaPct >= 0 : null,
      tooltip: 'Combined concurrent players across MT Studio indexed games vs 24h prior snapshots.',
    },
    {
      label: 'Currently Trending',
      value: String(stats.trending),
      delta: '24h >= +8%',
      positive: stats.trending > 0,
      tooltip: 'Indexed games showing >= 8% 24-hour CCU acceleration.',
    },
    {
      label: 'Gaining CCU (24h)',
      value: String(stats.gaining),
      delta: `${stats.totalIndexed ? Math.round((stats.gaining / stats.totalIndexed) * 100) : 0}% of index`,
      positive: true,
      tooltip: 'Games whose latest snapshot CCU exceeds their 24h baseline snapshot.',
    },
    {
      label: 'Losing CCU (24h)',
      value: String(stats.losing),
      delta: `${stats.totalIndexed ? Math.round((stats.losing / stats.totalIndexed) * 100) : 0}% of index`,
      positive: false,
      tooltip: 'Games whose latest snapshot CCU is below their 24h baseline snapshot.',
    },
    {
      label: 'Discovered Recently',
      value: String(stats.discoveredToday),
      delta: 'Last 48h',
      positive: true,
      tooltip: 'Experiences newly added to the MT Studio index within the past 48 hours.',
    },
    {
      label: 'Historical Coverage',
      value: String(stats.withHistory),
      delta: `${stats.totalIndexed ? Math.round((stats.withHistory / stats.totalIndexed) * 100) : 0}% multi-point`,
      positive: true,
      tooltip: 'Indexed games with at least 2 recorded time-series snapshots.',
    },
    {
      label: 'Matching Saved Criteria',
      value: String(stats.matchingSavedCount),
      delta: `${savedFilters.length} saved rules`,
      positive: null,
      tooltip: 'Unique games currently matching one or more of your saved Analyze filters.',
    },
  ];

  // Build real time-series chart from stored snapshots across all indexed games
  const ccuTimelineData = useMemo(() => {
    const buckets = new Map<string, { ts: number; label: string; totalCcu: number; gaining: number }>();
    const targetHours = [720, 504, 360, 264, 168, 120, 72, 48, 24, 12, 6, 0];
    const now = Date.now();
    for (const h of targetHours) {
      const bucketTs = now - h * 3600_000;
      const d = new Date(bucketTs);
      const label =
        h === 0
          ? 'Latest'
          : h < 48
          ? `-${h}h`
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      buckets.set(String(h), { ts: bucketTs, label, totalCcu: 0, gaining: 0 });
    }

    for (const g of games) {
      const snaps = g.snapshots ?? [];
      for (const h of targetHours) {
        const targetTs = now - h * 3600_000;
        let closestCcu: number | null = null;
        let closestDiff = Infinity;
        for (const s of snaps) {
          if (s.ccu === null) continue;
          const diff = Math.abs(new Date(s.collectedAt).getTime() - targetTs);
          if (diff < closestDiff && diff <= 36 * 3600_000) {
            closestDiff = diff;
            closestCcu = s.ccu;
          }
        }
        const entry = buckets.get(String(h))!;
        if (closestCcu !== null) {
          entry.totalCcu += closestCcu;
        }
      }
    }
    return Array.from(buckets.values());
  }, [games]);

  const genreDistribution = useMemo(() => {
    const map = new Map<string, { genre: string; games: number; totalCcu: number; avgGrowth: number; growthCount: number }>();
    for (const g of games) {
      const cur = map.get(g.genre) ?? {
        genre: g.genre,
        games: 0,
        totalCcu: 0,
        avgGrowth: 0,
        growthCount: 0,
      };
      cur.games += 1;
      cur.totalCcu += g.playing ?? 0;
      if (g.metrics.ccuGrowthPct7d !== null) {
        cur.avgGrowth += g.metrics.ccuGrowthPct7d;
        cur.growthCount += 1;
      }
      map.set(g.genre, cur);
    }
    return Array.from(map.values())
      .map((r) => ({
        genre: r.genre,
        games: r.games,
        totalCcu: r.totalCcu,
        avgGrowth7d: r.growthCount > 0 ? Math.round((r.avgGrowth / r.growthCount) * 10) / 10 : 0,
      }))
      .sort((a, b) => b.totalCcu - a.totalCcu)
      .slice(0, 8);
  }, [games]);

  const topByCcu = useMemo(
    () => [...games].sort((a, b) => (b.playing ?? -1) - (a.playing ?? -1)).slice(0, 5),
    [games]
  );

  const fastestGrowing = useMemo(
    () =>
      [...games]
        .filter((g) => g.metrics.ccuGrowthPct7d !== null)
        .sort((a, b) => (b.metrics.ccuGrowthPct7d ?? -999) - (a.metrics.ccuGrowthPct7d ?? -999))
        .slice(0, 5),
    [games]
  );

  const topByLikeRatio = useMemo(
    () =>
      [...games]
        .filter((g) => g.metrics.likeRatio !== null && (g.likes ?? 0) >= 100)
        .sort((a, b) => (b.metrics.likeRatio ?? -1) - (a.metrics.likeRatio ?? -1))
        .slice(0, 5),
    [games]
  );

  const newlyDiscovered = useMemo(
    () =>
      [...games]
        .sort(
          (a, b) =>
            new Date(b.firstDiscoveredAt).getTime() - new Date(a.firstDiscoveredAt).getTime()
        )
        .slice(0, 5),
    [games]
  );

  const catalogCorpus = useMemo(() => buildCatalogTokenFrequency(games), [games]);

  const hiddenGemsTop = useMemo(
    () =>
      games
        .map((g) => scoreHiddenGem(g, preferences.hiddenGemWeights, Date.now(), catalogCorpus))
        .filter((res) => res.isUniqueConcept)
        .sort((a, b) => b.overallScore - a.overallScore)
        .slice(0, 5),
    [games, preferences.hiddenGemWeights, catalogCorpus]
  );

  const recentlyUpdated = useMemo(
    () =>
      [...games]
        .filter((g) => g.updatedAt)
        .sort(
          (a, b) =>
            new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime()
        )
        .slice(0, 5),
    [games]
  );

  const handleRefreshAll = async () => {
    setSyncing(true);
    try {
      await refreshAllSnapshots();
    } catch {
      // Handled via WorkspaceContext / UI state without unhandled rejection
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight text-[var(--mt-text)]">
            Intelligence Overview
          </h1>
          <p className="mt-1 text-sm text-[var(--mt-muted)]">
            Market snapshot across {stats.totalIndexed} indexed Roblox experiences and their recorded snapshot history.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-purple)] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Collecting Snapshots...' : 'Collect Live Snapshots'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('analyze')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--mt-purple)] text-white text-xs font-medium hover:opacity-90 whitespace-nowrap"
          >
            <span>Open Analyze Builder</span>
          </button>
        </div>
      </div>

      {/* 8 Main KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {metricCards.map((card) => (
          <div
            key={card.label}
            className="relative p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--mt-muted)]">{card.label}</span>
              <button
                type="button"
                aria-label={`Explain ${card.label}`}
                onClick={() =>
                  setActiveTooltip((prev) => (prev === card.label ? null : card.label))
                }
                className="text-[var(--mt-muted)] hover:text-[var(--mt-text)] p-0.5 rounded"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            {activeTooltip === card.label && (
              <div className="mt-1.5 text-[11px] text-[var(--mt-muted)] leading-snug">
                {card.tooltip}
              </div>
            )}
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="font-mono-tabular font-semibold text-2xl text-[var(--mt-text)]">
                {card.value}
              </span>
              {card.delta && (
                <span
                  className={`inline-flex items-center gap-0.5 text-xs font-mono-tabular ${
                    card.positive === true
                      ? 'text-[var(--mt-green)]'
                      : card.positive === false
                      ? 'text-[var(--mt-red)]'
                      : 'text-[var(--mt-muted)]'
                  }`}
                >
                  {card.positive === true && <ArrowUpRight className="w-3.5 h-3.5" />}
                  {card.positive === false && <ArrowDownRight className="w-3.5 h-3.5" />}
                  {card.delta}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Primary Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-[var(--mt-text)]">
                Total Tracked CCU Over Time
              </h2>
              <p className="text-xs text-[var(--mt-muted)]">
                Aggregated from stored historical snapshots across indexed experiences
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <AreaChart data={ccuTimelineData}>
                <defs>
                  <linearGradient id="mtCcuGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8B7CFF" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#8B7CFF" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--mt-border)" opacity={0.55} />
                <XAxis dataKey="label" stroke="var(--mt-muted)" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="var(--mt-muted)"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactNumber(v)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--mt-card)',
                    border: '1px solid var(--mt-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--mt-text)',
                  }}
                  formatter={(v) => [formatCompactNumber(Number(v ?? 0)), 'Tracked CCU']}
                />
                <Area
                  type="monotone"
                  dataKey="totalCcu"
                  stroke="#8B7CFF"
                  strokeWidth={2}
                  isAnimationActive={false}
                  fill="url(#mtCcuGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="mb-4">
            <h2 className="font-display font-semibold text-base text-[var(--mt-text)]">
              Genre Distribution by CCU
            </h2>
            <p className="text-xs text-[var(--mt-muted)]">
              Current active concurrency across indexed categories
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <BarChart data={genreDistribution} layout="vertical" margin={{ left: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--mt-border)" opacity={0.45} />
                <XAxis
                  type="number"
                  stroke="var(--mt-muted)"
                  fontSize={11}
                  tickFormatter={(v) => formatCompactNumber(v)}
                />
                <YAxis
                  type="category"
                  dataKey="genre"
                  stroke="var(--mt-muted)"
                  fontSize={11}
                  width={105}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--mt-card)',
                    border: '1px solid var(--mt-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--mt-text)',
                  }}
                  formatter={(v) => [formatCompactNumber(Number(v ?? 0)), 'Active CCU']}
                />
                <Bar dataKey="totalCcu" fill="#42D6C5" radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Intelligence Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {preferences.overviewWidgets.topByCcu && (
          <section className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-semibold text-base">Top Games by CCU</h2>
              <button
                type="button"
                onClick={() => navigateTo('discover')}
                className="text-xs text-[var(--mt-purple)] hover:underline"
              >
                Explore all
              </button>
            </div>
            <div className="divide-y divide-[var(--mt-border)]">
              {topByCcu.map((g) => (
                <div key={g.id} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => navigateTo('game-detail', g.universeId)}
                    className="flex items-center gap-3 min-w-0 text-left group"
                  >
                    <GameArtwork
                      name={g.name}
                      genre={g.genre}
                      universeId={g.universeId}
                      iconUrl={g.iconUrl}
                      className="w-9 h-9 rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--mt-text)] group-hover:text-[var(--mt-purple)] truncate">
                        {g.name}
                      </div>
                      <div className="text-xs text-[var(--mt-muted)] truncate">
                        {g.creatorName} · {g.genre}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-mono-tabular font-semibold text-[var(--mt-text)]">
                        {formatCompactNumber(g.playing)}
                      </div>
                      <div
                        className={`text-xs font-mono-tabular ${
                          (g.metrics.ccuGrowthPct24h ?? 0) >= 0
                            ? 'text-[var(--mt-green)]'
                            : 'text-[var(--mt-red)]'
                        }`}
                      >
                        {formatPercent(g.metrics.ccuGrowthPct24h, true)} 24h
                      </div>
                    </div>
                    <QuickActionsMenu game={g} compact />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {preferences.overviewWidgets.fastestGrowing && (
          <section className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="font-display font-semibold text-base">
                  {fastestGrowing.length > 0
                    ? 'Fastest Growing (7d)'
                    : 'Highest Sentiment (Live Ratio)'}
                </h2>
                {fastestGrowing.length === 0 && (
                  <p className="text-[11px] text-[var(--mt-muted)]">
                    7d growth activates once multi-day snapshots accumulate; showing top live like ratios.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigateTo('trending')}
                className="text-xs text-[var(--mt-purple)] hover:underline whitespace-nowrap"
              >
                Trending engine
              </button>
            </div>
            <div className="divide-y divide-[var(--mt-border)]">
              {(fastestGrowing.length > 0 ? fastestGrowing : topByLikeRatio).map((g) => (
                <div key={g.id} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => navigateTo('game-detail', g.universeId)}
                    className="flex items-center gap-3 min-w-0 text-left group"
                  >
                    <GameArtwork
                      name={g.name}
                      genre={g.genre}
                      universeId={g.universeId}
                      iconUrl={g.iconUrl}
                      className="w-9 h-9 rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--mt-text)] group-hover:text-[var(--mt-purple)] truncate">
                        {g.name}
                      </div>
                      <div className="text-xs text-[var(--mt-muted)] truncate">
                        {formatCompactNumber(g.playing)} CCU · {formatCompactNumber(g.visits)} visits
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      {fastestGrowing.length > 0 ? (
                        <>
                          <div className="text-sm font-mono-tabular font-semibold text-[var(--mt-green)]">
                            {formatPercent(g.metrics.ccuGrowthPct7d, true)}
                          </div>
                          <div className="text-xs font-mono-tabular text-[var(--mt-muted)]">
                            +{formatCompactNumber(g.metrics.ccuChange7d)} CCU
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-mono-tabular font-semibold text-[var(--mt-green)]">
                            {formatPercent(g.metrics.likeRatio)}
                          </div>
                          <div className="text-xs font-mono-tabular text-[var(--mt-muted)]">
                            {formatCompactNumber(g.likes)} likes
                          </div>
                        </>
                      )}
                    </div>
                    <QuickActionsMenu game={g} compact />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {preferences.overviewWidgets.hiddenGems && (
          <section className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-semibold text-base">Hidden Gems Highlights</h2>
              <button
                type="button"
                onClick={() => navigateTo('hidden-gems')}
                className="text-xs text-[var(--mt-purple)] hover:underline"
              >
                Open Hidden Gems
              </button>
            </div>
            <div className="divide-y divide-[var(--mt-border)]">
              {hiddenGemsTop.map((gem) => (
                <div key={gem.game.id} className="py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => navigateTo('game-detail', gem.game.universeId)}
                    className="flex items-center gap-3 min-w-0 text-left group"
                  >
                    <GameArtwork
                      name={gem.game.name}
                      genre={gem.game.genre}
                      universeId={gem.game.universeId}
                      iconUrl={gem.game.iconUrl}
                      className="w-9 h-9 rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--mt-text)] group-hover:text-[var(--mt-purple)] truncate">
                        {gem.game.name}
                      </div>
                      <div className="text-xs text-[var(--mt-muted)] truncate">
                        {gem.reasons[0]}
                      </div>
                    </div>
                  </button>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono-tabular font-semibold text-[var(--mt-cyan)]">
                      {gem.overallScore} score
                    </div>
                    <div className="text-xs font-mono-tabular text-[var(--mt-muted)]">
                      {gem.dataConfidence}% conf.
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {(preferences.overviewWidgets.newlyDiscovered || preferences.overviewWidgets.recentlyUpdated) && (
          <section className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-semibold text-base">
                Newly Discovered &amp; Updated
              </h2>
              <button
                type="button"
                onClick={() => navigateTo('database')}
                className="text-xs text-[var(--mt-purple)] hover:underline"
              >
                View Database
              </button>
            </div>
            <div className="divide-y divide-[var(--mt-border)]">
              {(preferences.overviewWidgets.newlyDiscovered ? newlyDiscovered : recentlyUpdated).map(
                (g) => (
                  <div key={g.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => navigateTo('game-detail', g.universeId)}
                      className="flex items-center gap-3 min-w-0 text-left group"
                    >
                      <GameArtwork
                        name={g.name}
                        genre={g.genre}
                        universeId={g.universeId}
                        iconUrl={g.iconUrl}
                        className="w-9 h-9 rounded-lg shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--mt-text)] group-hover:text-[var(--mt-purple)] truncate">
                          {g.name}
                        </div>
                        <div className="text-xs text-[var(--mt-muted)] truncate">
                          Indexed {new Date(g.firstDiscoveredAt).toLocaleDateString()} · {g.genre}
                        </div>
                      </div>
                    </button>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono-tabular text-[var(--mt-text)]">
                        {formatCompactNumber(g.playing)} CCU
                      </div>
                      <div className="text-xs text-[var(--mt-muted)]">
                        Updated {g.updatedAt ? new Date(g.updatedAt).toLocaleDateString() : 'Unavailable'}
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
