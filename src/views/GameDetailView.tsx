import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Award,
  BellPlus,
  Bookmark,
  CheckCircle2,
  Coins,
  Download,
  ExternalLink,
  GitCompare,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  buildCsv,
  calculateLikeRatio,
  formatCompactNumber,
  formatExactNumber,
  formatPercent,
  scoreHiddenGem,
} from '../lib/analytics';
import { GameArtwork } from '../components/GameArtwork';
import type { AlertType, RobloxDeepDetails } from '../types/mt';

type DetailTab = 'overview' | 'history' | 'visits' | 'engagement' | 'performance' | 'notes';
type HistoryRange = '24h' | '48h' | '7d' | '14d' | '30d' | '90d' | 'all';

export const GameDetailView: React.FC = () => {
  const {
    games,
    selectedUniverseId,
    watchlist,
    collections,
    compareGameIds,
    notes,
    alerts,
    preferences,
    navigateTo,
    toggleWatchlist,
    addToCollection,
    toggleCompareGame,
    addNote,
    removeNote,
    addAlert,
    syncRobloxGames,
    fetchGameDeepDetails,
  } = useWorkspace();

  const [tab, setTab] = useState<DetailTab>('overview');
  const [range, setRange] = useState<HistoryRange>('30d');
  const [noteText, setNoteText] = useState('');
  const [noteCategory, setNoteCategory] = useState('Gameplay Loop');
  const [alertType, setAlertType] = useState<AlertType>('ccu_above');
  const [alertThreshold, setAlertThreshold] = useState('10000');
  const [syncing, setSyncing] = useState(false);
  const [deepDetails, setDeepDetails] = useState<RobloxDeepDetails | null>(null);
  const [deepLoading, setDeepLoading] = useState(false);

  const game = useMemo(
    () => games.find((g) => g.universeId === selectedUniverseId) ?? games[0],
    [games, selectedUniverseId]
  );

  useEffect(() => {
    if (!game?.universeId) return;
    let active = true;
    setDeepLoading(true);
    fetchGameDeepDetails(game.universeId)
      .then((res) => {
        if (active) setDeepDetails(res);
      })
      .finally(() => {
        if (active) setDeepLoading(false);
      });
    return () => {
      active = false;
    };
  }, [game?.universeId, fetchGameDeepDetails]);

  const rangeHours: Record<HistoryRange, number | null> = {
    '24h': 24,
    '48h': 48,
    '7d': 24 * 7,
    '14d': 24 * 14,
    '30d': 24 * 30,
    '90d': 24 * 90,
    all: null,
  };

  const chartSeries = useMemo(() => {
    if (!game) return [];
    const snaps = [...(game.snapshots ?? [])].sort(
      (a, b) => new Date(a.collectedAt).getTime() - new Date(b.collectedAt).getTime()
    );
    const maxH = rangeHours[range];
    const cutoff = maxH !== null ? Date.now() - maxH * 3600_000 : 0;
    return snaps
      .filter((s) => new Date(s.collectedAt).getTime() >= cutoff)
      .map((s) => ({
        collectedAt: s.collectedAt,
        label:
          maxH !== null && maxH <= 48
            ? new Date(s.collectedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : new Date(s.collectedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }),
        ccu: s.collectionStatus === 'unavailable' ? null : s.ccu,
        visits: s.visits,
        favorites: s.favorites,
        likes: s.likes,
        likeRatio: calculateLikeRatio(s.likes, s.dislikes),
        status: s.collectionStatus,
      }));
  }, [game, range]);

  if (!game) {
    return (
      <div className="p-8 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] text-center">
        <div className="text-sm font-medium">No experience selected</div>
        <button
          type="button"
          onClick={() => navigateTo('discover')}
          className="mt-3 px-4 py-2 rounded-lg bg-[var(--mt-purple)] text-white text-xs"
        >
          Return to Discover
        </button>
      </div>
    );
  }

  const isWatched = watchlist.some((w) => w.gameId === game.id);
  const isCompared = compareGameIds.includes(game.id);
  const gameNotes = notes.filter((n) => n.gameId === game.id);
  const gameAlerts = alerts.filter((a) => a.gameId === game.id);
  const gemEval = scoreHiddenGem(game, preferences.hiddenGemWeights);

  const exportSnapshotsCsv = () => {
    const csv = buildCsv(
      ['Collected At', 'CCU', 'Visits', 'Favorites', 'Likes', 'Dislikes', 'Status'],
      (game.snapshots ?? []).map((s) => [
        s.collectedAt,
        s.ccu,
        s.visits,
        s.favorites,
        s.likes,
        s.dislikes,
        s.collectionStatus,
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mt-studio-${game.universeId}-snapshots.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await addNote(game.id, noteText.trim(), noteCategory);
    setNoteText('');
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(alertThreshold);
    if (!Number.isFinite(num)) return;
    await addAlert(game.id, alertType, num);
  };

  return (
    <div className="space-y-6">
      {/* Back bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTo('discover')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mt-muted)] hover:text-[var(--mt-text)]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Discover</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={async () => {
              setSyncing(true);
              try {
                await syncRobloxGames({ universeIds: [game.universeId] });
                const fresh = await fetchGameDeepDetails(game.universeId);
                if (fresh) setDeepDetails(fresh);
              } catch {
                // Keep view responsive even if live Roblox sync temporarily fails
              } finally {
                setSyncing(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium hover:border-[var(--mt-purple)] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync Live Roblox Data'}</span>
          </button>
          <button
            type="button"
            onClick={exportSnapshotsCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Snapshots</span>
          </button>
        </div>
      </div>

      {/* Header */}
      <div className="p-6 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4">
          <GameArtwork
            name={game.name}
            genre={game.genre}
            universeId={game.universeId}
            iconUrl={game.iconUrl}
            thumbnailUrl={game.thumbnailUrl}
            variant="banner"
            className="w-full aspect-video rounded-xl"
          />
        </div>

        <div className="lg:col-span-8 flex flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <GameArtwork
                  name={game.name}
                  genre={game.genre}
                  universeId={game.universeId}
                  iconUrl={game.iconUrl}
                  className="w-12 h-12 rounded-xl shrink-0"
                />
                <div>
                  <h1 className="font-display font-bold text-2xl tracking-tight text-[var(--mt-text)]">
                    {game.name}
                  </h1>
                  <div className="mt-0.5 text-xs text-[var(--mt-muted)]">
                    By {game.creatorName}
                    {game.creatorGroupName ? ` (${game.creatorType})` : ''} · {game.genre} ·
                    Universe {game.universeId}
                    {game.rootPlaceId ? ` · Place ${game.rootPlaceId}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleWatchlist(game.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                    isWatched
                      ? 'bg-[var(--mt-purple)] text-white border-[var(--mt-purple)]'
                      : 'bg-[var(--mt-elevated)] border-[var(--mt-border)] text-[var(--mt-text)]'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{isWatched ? 'Watchlisted' : 'Watchlist'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleCompareGame(game.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                    isCompared
                      ? 'bg-[var(--mt-cyan)]/20 text-[var(--mt-cyan)] border-[var(--mt-cyan)]'
                      : 'bg-[var(--mt-elevated)] border-[var(--mt-border)] text-[var(--mt-text)]'
                  }`}
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>{isCompared ? 'In Compare' : 'Compare'}</span>
                </button>
                <a
                  href={game.robloxUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-purple)]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Roblox Page</span>
                </a>
              </div>
            </div>

            <p className="mt-3 text-sm text-[var(--mt-muted)] leading-relaxed">
              {game.description || 'No description provided in Roblox metadata.'}
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--mt-border)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--mt-muted)]">
            <div className="flex flex-wrap items-center gap-3 font-mono-tabular">
              <span>
                Created: {game.createdAt ? new Date(game.createdAt).toLocaleDateString() : 'Unavailable'}
              </span>
              <span>·</span>
              <span>
                Updated: {game.updatedAt ? new Date(game.updatedAt).toLocaleDateString() : 'Unavailable'}
              </span>
              <span>·</span>
              <span>Max Players: {game.maxPlayers ?? 'Unavailable'}</span>
            </div>
            <div>
              Source: {game.dataSource === 'roblox_public_api' ? 'Official Roblox API' : 'Seed Baseline'} ·{' '}
              Freshness: {game.metrics.dataFreshness}
            </div>
          </div>
        </div>
      </div>

      {/* Main Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Current CCU', val: formatCompactNumber(game.playing) },
          { label: 'Total Visits', val: formatCompactNumber(game.visits) },
          { label: 'Favorites', val: formatCompactNumber(game.favorites) },
          { label: 'Likes', val: formatCompactNumber(game.likes) },
          { label: 'Like Ratio', val: formatPercent(game.metrics.likeRatio) },
          { label: 'Peak CCU', val: formatCompactNumber(game.metrics.peakCcu) },
          {
            label: 'Average CCU',
            val:
              game.metrics.avgCcu !== null
                ? formatCompactNumber(Math.round(game.metrics.avgCcu))
                : 'Unavailable',
          },
          { label: '7d Growth', val: formatPercent(game.metrics.ccuGrowthPct7d, true) },
        ].map((stat) => (
          <div
            key={stat.label}
            className="p-3.5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]"
          >
            <div className="text-[11px] text-[var(--mt-muted)]">{stat.label}</div>
            <div
              className={`mt-1 font-mono-tabular font-semibold truncate ${
                stat.val === 'Unavailable'
                  ? 'text-sm text-[var(--mt-muted)]'
                  : 'text-base text-[var(--mt-text)]'
              }`}
              title={stat.val}
            >
              {stat.val}
            </div>
          </div>
        ))}
      </div>

      {/* Analytics Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--mt-border)] pb-2">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['overview', 'Overview'],
              ['history', 'Player History'],
              ['visits', 'Visits'],
              ['engagement', 'Engagement'],
              ['performance', 'Performance'],
              ['notes', `Research Notes (${gameNotes.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-[var(--mt-elevated)] text-[var(--mt-text)] border border-[var(--mt-border)]'
                  : 'text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(tab === 'overview' || tab === 'history' || tab === 'visits' || tab === 'engagement') && (
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)]">
            {(['24h', '48h', '7d', '14d', '30d', '90d', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono-tabular ${
                  range === r
                    ? 'bg-[var(--mt-purple)] text-white'
                    : 'text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
                }`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="font-display font-semibold text-base">
                  Concurrent Players (CCU) Trajectory
                </h2>
                <p className="text-xs text-[var(--mt-muted)]">
                  {game.metrics.hasDataGaps
                    ? 'Gaps in historical collection are intentionally left disconnected.'
                    : `Showing ${chartSeries.length} recorded snapshots.`}
                </p>
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <AreaChart data={chartSeries}>
                  <defs>
                    <linearGradient id="detailCcuGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B7CFF" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#8B7CFF" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--mt-border)" opacity={0.55} />
                  <XAxis dataKey="label" stroke="var(--mt-muted)" fontSize={11} />
                  <YAxis stroke="var(--mt-muted)" fontSize={11} tickFormatter={(v) => formatCompactNumber(v)} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--mt-card)',
                      border: '1px solid var(--mt-border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--mt-text)',
                    }}
                    formatter={(v) => [formatExactNumber(v === undefined || v === null ? null : Number(v)), 'CCU']}
                  />
                  <Area
                    type="monotone"
                    dataKey="ccu"
                    stroke="#8B7CFF"
                    strokeWidth={2}
                    isAnimationActive={false}
                    connectNulls={false}
                    fill="url(#detailCcuGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
              <h3 className="font-display font-semibold text-sm">
                MT Studio Intelligence Breakdown
              </h3>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-xs text-[var(--mt-muted)]">Opportunity Score</span>
                <span className="font-mono-tabular font-bold text-lg text-[var(--mt-cyan)]">
                  {gemEval.overallScore} ({gemEval.dataConfidence}% conf.)
                </span>
              </div>
              <ul className="mt-3 space-y-1.5 text-xs text-[var(--mt-muted)]">
                {gemEval.reasons.map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            </div>

            <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
              <h3 className="font-display font-semibold text-sm mb-2">Add to Collection</h3>
              <div className="space-y-1.5">
                {collections.map((c) => {
                  const inCol = c.items.some((i) => i.gameId === game.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => addToCollection(c.id, game.id)}
                      className="w-full px-3 py-1.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-left text-xs flex items-center justify-between hover:border-[var(--mt-purple)]"
                    >
                      <span className="truncate">{c.name}</span>
                      <span className="text-[11px] text-[var(--mt-cyan)]">
                        {inCol ? 'Included' : '+ Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Roblox Ecosystem Intelligence (Game Passes, Badges, Creator/Group, Places, Gallery) */}
          <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Creator / Group Profile */}
            <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-sm flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[var(--mt-purple)]" />
                  <span>Live Creator Intelligence</span>
                </h3>
                {deepDetails?.creatorProfile?.hasVerifiedBadge && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--mt-cyan)]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified
                  </span>
                )}
              </div>
              {deepLoading && !deepDetails ? (
                <div className="text-xs text-[var(--mt-muted)]">Loading Roblox creator API...</div>
              ) : deepDetails?.creatorProfile ? (
                <div className="space-y-2 text-xs">
                  <div className="font-medium text-[var(--mt-text)]">
                    {deepDetails.creatorProfile.name} ({deepDetails.creatorProfile.type})
                  </div>
                  {deepDetails.creatorProfile.memberCount !== null && (
                    <div className="font-mono-tabular text-[var(--mt-cyan)]">
                      {deepDetails.creatorProfile.memberCount.toLocaleString()} group members
                    </div>
                  )}
                  {deepDetails.creatorProfile.ownerName && (
                    <div className="text-[var(--mt-muted)]">
                      Owner: {deepDetails.creatorProfile.ownerName}
                    </div>
                  )}
                  {deepDetails.creatorProfile.shoutText && (
                    <div className="p-2.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-[11px] text-[var(--mt-muted)] line-clamp-3">
                      Shout: &ldquo;{deepDetails.creatorProfile.shoutText}&rdquo;
                    </div>
                  )}
                  {deepDetails.places.length > 0 && (
                    <div className="pt-2 border-t border-[var(--mt-border)]">
                      <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--mt-text)] mb-1">
                        <Layers className="w-3.5 h-3.5 text-[var(--mt-muted)]" />
                        <span>Universe Places ({deepDetails.places.length})</span>
                      </div>
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {deepDetails.places.slice(0, 6).map((pl) => (
                          <div key={pl.id} className="flex items-center justify-between text-[11px] text-[var(--mt-muted)]">
                            <span className="truncate">{pl.name}</span>
                            <span className="font-mono-tabular shrink-0 ml-2">{pl.id}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-[var(--mt-muted)]">
                  Creator ID: {game.creatorId ?? 'Unavailable'} · {game.creatorName}
                </div>
              )}
            </div>

            {/* Live Game Passes */}
            <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-sm flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-[var(--mt-cyan)]" />
                  <span>Live Game Passes</span>
                </h3>
                <span className="text-[11px] font-mono-tabular text-[var(--mt-muted)]">
                  {deepDetails?.gamePasses.length ?? 0} listed
                </span>
              </div>
              {deepLoading && !deepDetails ? (
                <div className="text-xs text-[var(--mt-muted)]">Loading Roblox Game Passes API...</div>
              ) : (deepDetails?.gamePasses.length ?? 0) === 0 ? (
                <div className="text-xs text-[var(--mt-muted)]">
                  No public Game Passes returned for this universe.
                </div>
              ) : (
                <div className="divide-y divide-[var(--mt-border)] max-h-52 overflow-y-auto text-xs">
                  {deepDetails!.gamePasses.slice(0, 10).map((gp) => (
                    <div key={gp.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[var(--mt-text)]">{gp.name}</span>
                      <span className="font-mono-tabular text-[var(--mt-cyan)] shrink-0">
                        {gp.price !== null ? `${gp.price.toLocaleString()} R$` : 'Off-sale'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Badges */}
            <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-sm flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[var(--mt-green)]" />
                  <span>Live Badges &amp; Progression</span>
                </h3>
                <span className="text-[11px] font-mono-tabular text-[var(--mt-muted)]">
                  {deepDetails?.badges.length ?? 0} recent
                </span>
              </div>
              {deepLoading && !deepDetails ? (
                <div className="text-xs text-[var(--mt-muted)]">Loading Roblox Badges API...</div>
              ) : (deepDetails?.badges.length ?? 0) === 0 ? (
                <div className="text-xs text-[var(--mt-muted)]">
                  No public badges returned for this universe.
                </div>
              ) : (
                <div className="divide-y divide-[var(--mt-border)] max-h-52 overflow-y-auto text-xs">
                  {deepDetails!.badges.slice(0, 10).map((b) => (
                    <div key={b.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[var(--mt-text)]">{b.name}</span>
                      <span className="font-mono-tabular text-[var(--mt-muted)] shrink-0">
                        {b.pastDayAwardedCount !== null
                          ? `${formatCompactNumber(b.pastDayAwardedCount)}/24h`
                          : b.winRatePercentage !== null
                          ? `${b.winRatePercentage}%`
                          : formatCompactNumber(b.awardedCount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Gallery */}
            {(deepDetails?.galleryUrls.length ?? 0) > 1 && (
              <div className="lg:col-span-3 p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
                <h3 className="font-display font-semibold text-sm">
                  Official Roblox Media Gallery ({deepDetails!.galleryUrls.length})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {deepDetails!.galleryUrls.map((url, idx) => (
                    <img
                      key={`${url}-${idx}`}
                      src={url}
                      alt={`${game.name} screenshot ${idx + 1}`}
                      loading="lazy"
                      className="w-full aspect-video object-cover rounded-lg border border-[var(--mt-border)]"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
            <h2 className="font-display font-semibold text-base mb-1">
              Historical CCU with Interactive Zoom
            </h2>
            <p className="text-xs text-[var(--mt-muted)] mb-4">
              Drag the brush below the chart to inspect specific intervals. Missing snapshots remain disconnected.
            </p>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <LineChart data={chartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--mt-border)" opacity={0.55} />
                  <XAxis dataKey="label" stroke="var(--mt-muted)" fontSize={11} />
                  <YAxis stroke="var(--mt-muted)" fontSize={11} tickFormatter={(v) => formatCompactNumber(v)} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--mt-card)',
                      border: '1px solid var(--mt-border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--mt-text)',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ccu"
                    stroke="#42D6C5"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                    isAnimationActive={false}
                    connectNulls={false}
                  />
                  <Brush dataKey="label" height={24} stroke="#8B7CFF" fill="var(--mt-elevated)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--mt-border)] text-[var(--mt-muted)]">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-3 text-right">CCU</th>
                  <th className="py-2.5 px-3 text-right">Visits</th>
                  <th className="py-2.5 px-3 text-right">Favorites</th>
                  <th className="py-2.5 px-3 text-right">Likes</th>
                  <th className="py-2.5 px-4 text-right">Collection Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mt-border)]">
                {[...(game.snapshots ?? [])].reverse().slice(0, 20).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 px-4 font-mono-tabular text-[var(--mt-muted)]">
                      {new Date(s.collectedAt).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular">
                      {formatExactNumber(s.ccu)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular">
                      {formatCompactNumber(s.visits)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular">
                      {formatCompactNumber(s.favorites)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular">
                      {formatCompactNumber(s.likes)}
                    </td>
                    <td className="py-2 px-4 text-right text-[var(--mt-muted)]">
                      {s.collectionStatus}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'visits' && (
        <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display font-semibold text-base">Visit Accumulation Over Time</h2>
              <p className="text-xs text-[var(--mt-muted)]">
                Est. Daily Velocity: {formatCompactNumber(game.metrics.estimatedDailyVisitGrowth)} ·
                Est. Weekly Velocity: {formatCompactNumber(game.metrics.estimatedWeeklyVisitGrowth)}
              </p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <AreaChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--mt-border)" opacity={0.55} />
                <XAxis dataKey="label" stroke="var(--mt-muted)" fontSize={11} />
                <YAxis stroke="var(--mt-muted)" fontSize={11} tickFormatter={(v) => formatCompactNumber(v)} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--mt-card)',
                    border: '1px solid var(--mt-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--mt-text)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="visits"
                  stroke="#36D399"
                  fill="#36D399"
                  fillOpacity={0.15}
                  isAnimationActive={false}
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {tab === 'engagement' && (
        <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <h2 className="font-display font-semibold text-base mb-1">
            Favorites &amp; Sentiment History
          </h2>
          <p className="text-xs text-[var(--mt-muted)] mb-4">
            Favorites-to-visits ratio: {formatPercent(game.metrics.favoritesToVisitsRatio)} ·
            7d favorites growth: {formatPercent(game.metrics.favoritesGrowth7dPct, true)}
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <BarChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--mt-border)" opacity={0.55} />
                <XAxis dataKey="label" stroke="var(--mt-muted)" fontSize={11} />
                <YAxis stroke="var(--mt-muted)" fontSize={11} tickFormatter={(v) => formatCompactNumber(v)} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--mt-card)',
                    border: '1px solid var(--mt-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--mt-text)',
                  }}
                />
                <Bar dataKey="favorites" fill="#8B7CFF" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {tab === 'performance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3 text-xs">
            <h2 className="font-display font-semibold text-base">
              Calculated Historical Performance
            </h2>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {[
                ['24h CCU Change', `${game.metrics.ccuChange24h ?? 'Unavailable'} (${formatPercent(game.metrics.ccuGrowthPct24h, true)})`],
                ['7d CCU Change', `${game.metrics.ccuChange7d ?? 'Unavailable'} (${formatPercent(game.metrics.ccuGrowthPct7d, true)})`],
                ['30d CCU Change', `${game.metrics.ccuChange30d ?? 'Unavailable'} (${formatPercent(game.metrics.ccuGrowthPct30d, true)})`],
                ['Minimum Recorded CCU', formatCompactNumber(game.metrics.minCcu)],
                ['CCU Volatility (CV)', formatPercent(game.metrics.ccuVolatility)],
                ['Growth Consistency', formatPercent(game.metrics.growthConsistency)],
                ['Positive Growth Periods', String(game.metrics.positiveGrowthPeriods)],
                ['Negative Growth Periods', String(game.metrics.negativeGrowthPeriods)],
                ['Visit-to-CCU Ratio', game.metrics.visitToCcuRatio !== null ? game.metrics.visitToCcuRatio.toFixed(1) : 'Unavailable'],
                ['Tracking Coverage', `${game.metrics.snapshotCount} snapshots / ${game.metrics.daysTracked}d`],
              ].map(([k, v]) => (
                <div key={k} className="p-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)]">
                  <div className="text-[11px] text-[var(--mt-muted)]">{k}</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-sm">{v}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-4">
            <h2 className="font-display font-semibold text-base flex items-center gap-2">
              <BellPlus className="w-4 h-4 text-[var(--mt-purple)]" />
              <span>Configure CCU &amp; Milestone Alerts</span>
            </h2>
            <form onSubmit={handleCreateAlert} className="flex flex-wrap gap-2 text-xs">
              <select
                aria-label="Alert condition type"
                value={alertType}
                onChange={(e) => setAlertType(e.target.value as AlertType)}
                className="h-9 px-2.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)]"
              >
                <option value="ccu_above">CCU Exceeds</option>
                <option value="ccu_below">CCU Falls Below</option>
                <option value="ccu_spike">CCU Spike (%)</option>
                <option value="growth_above">7d Growth Above (%)</option>
                <option value="favorites_milestone">Favorites Milestone</option>
              </select>
              <input
                aria-label="Alert threshold"
                type="number"
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(e.target.value)}
                className="h-9 w-28 px-2.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[var(--mt-purple)] text-white font-medium"
              >
                Add Alert
              </button>
            </form>

            <div className="divide-y divide-[var(--mt-border)] text-xs">
              {gameAlerts.length === 0 ? (
                <div className="py-4 text-[var(--mt-muted)]">No alert rules configured for this experience.</div>
              ) : (
                gameAlerts.map((a) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between">
                    <span>
                      {a.alertType} · Threshold {a.threshold.toLocaleString()}
                    </span>
                    <span className="text-[var(--mt-muted)]">
                      {a.enabled ? 'Active' : 'Paused'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={handleCreateNote}
            className="lg:col-span-5 p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3"
          >
            <h2 className="font-display font-semibold text-base">Add Research Note</h2>
            <div>
              <label htmlFor="note-category" className="block text-xs text-[var(--mt-muted)] mb-1">
                Observation Category
              </label>
              <select
                id="note-category"
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs"
              >
                <option value="Gameplay Loop">Interesting game loop</option>
                <option value="Retention Signal">Measured player activity signal</option>
                <option value="Unusual Growth">Unusual growth</option>
                <option value="Competitor Research">Competitor research</option>
                <option value="Gameplay Inspiration">Gameplay inspiration</option>
              </select>
            </div>
            <div>
              <label htmlFor="note-content" className="block text-xs text-[var(--mt-muted)] mb-1">
                Research Observation
              </label>
              <textarea
                id="note-content"
                rows={4}
                required
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Record loop mechanics, update cadence, or growth drivers..."
                className="w-full p-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--mt-purple)] text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Note</span>
            </button>
          </form>

          <div className="lg:col-span-7 p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
            <h2 className="font-display font-semibold text-base">Recorded Notes</h2>
            {gameNotes.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--mt-muted)]">
                No research notes recorded for {game.name} yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--mt-border)]">
                {gameNotes.map((n) => (
                  <div key={n.id} className="py-3 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-medium text-[var(--mt-purple)]">
                        {n.category} · {new Date(n.createdAt).toLocaleString()}
                      </div>
                      <p className="mt-1 text-xs text-[var(--mt-text)] leading-relaxed">
                        {n.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete research note"
                      onClick={() => removeNote(n.id)}
                      className="p-1.5 text-[var(--mt-muted)] hover:text-[var(--mt-red)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
