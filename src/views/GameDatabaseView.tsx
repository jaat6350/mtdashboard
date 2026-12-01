import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Database, Download, RefreshCw, Search } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { buildCsv, formatCompactNumber, formatPercent } from '../lib/analytics';
import { GameArtwork } from '../components/GameArtwork';
import { QuickActionsMenu } from '../components/QuickActionsMenu';

export const GameDatabaseView: React.FC = () => {
  const {
    games,
    user,
    navigateTo,
    syncRobloxGames,
    prioritySearchRoblox,
    refreshAllSnapshots,
    autoIndexEnabled,
    setAutoIndexEnabled,
    autoIndexStatus,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [liveFilterSearching, setLiveFilterSearching] = useState(false);
  const [priorityMatchedIds, setPriorityMatchedIds] = useState<number[]>([]);
  const fetchedFilterQueriesRef = useRef<Set<string>>(new Set());
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [universeInput, setUniverseInput] = useState('');
  const [placeInput, setPlaceInput] = useState('');
  const [robloxSearchInput, setRobloxSearchInput] = useState('');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncWarnings, setSyncWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const coverageStats = useMemo(() => {
    const total = games.length;
    const liveApi = games.filter((g) => g.dataSource === 'roblox_public_api').length;
    const totalSnapshots = games.reduce((acc, g) => acc + g.metrics.snapshotCount, 0);
    const activeTracking = games.filter((g) => g.trackingStatus === 'active').length;
    return { total, liveApi, totalSnapshots, activeTracking };
  }, [games]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return games;
    const prioritySet = new Set(priorityMatchedIds);
    return games.filter(
      (g) =>
        prioritySet.has(g.universeId) ||
        g.name.toLowerCase().includes(q) ||
        g.creatorName.toLowerCase().includes(q) ||
        String(g.universeId).includes(q) ||
        String(g.rootPlaceId ?? '').includes(q) ||
        g.genre.toLowerCase().includes(q)
    );
  }, [games, query, priorityMatchedIds]);

  const runPriorityFilterLookup = useCallback(
    async (raw: string, force = false) => {
      const trimmed = raw.trim();
      if (trimmed.length < 2 && !/^\d+$/.test(trimmed)) return;
      const key = trimmed.toLowerCase();
      if (!force && fetchedFilterQueriesRef.current.has(key)) return;
      fetchedFilterQueriesRef.current.add(key);
      setLiveFilterSearching(true);
      try {
        const res = await prioritySearchRoblox(trimmed);
        if (res.games.length > 0) {
          setPriorityMatchedIds(res.games.map((g) => g.universeId));
        }
      } finally {
        setLiveFilterSearching(false);
      }
    },
    [prioritySearchRoblox]
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2 && !/^\d+$/.test(trimmed)) {
      setPriorityMatchedIds((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const qLower = trimmed.toLowerCase();
    const hasStrongMatch = games.some(
      (g) =>
        g.name.toLowerCase() === qLower ||
        g.name.toLowerCase().startsWith(qLower) ||
        String(g.universeId) === qLower ||
        String(g.rootPlaceId ?? '') === qLower
    );
    if (hasStrongMatch || fetchedFilterQueriesRef.current.has(qLower)) return;

    const timer = setTimeout(() => {
      void runPriorityFilterLookup(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, games, runPriorityFilterLookup]);

  const runSync = async (payload: {
    universeIds?: number[];
    placeId?: number | string;
    searchQuery?: string;
    discoverExplore?: boolean;
  }) => {
    setBusy(true);
    setSyncMessage(null);
    setSyncWarnings([]);
    try {
      const res = await syncRobloxGames(payload);
      setSyncMessage(`Synced ${res.updatedCount} Roblox experience(s) and recorded new snapshots.`);
      setSyncWarnings(res.warnings);
    } catch (err) {
      setSyncWarnings([err instanceof Error ? err.message : 'Sync failed.']);
    } finally {
      setBusy(false);
    }
  };

  const handleUniverseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ids = universeInput
      .split(/[\s,]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (ids.length > 0) runSync({ universeIds: ids });
  };

  const handlePlaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = placeInput.trim();
    if (trimmed) runSync({ placeId: trimmed });
  };

  const handleRobloxSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (robloxSearchInput.trim()) runSync({ searchQuery: robloxSearchInput.trim() });
  };

  const exportCsv = () => {
    const csv = buildCsv(
      [
        'Universe ID',
        'Place ID',
        'Name',
        'Creator',
        'Genre',
        'CCU',
        'Visits',
        'Favorites',
        'Likes',
        'Snapshots',
        'Data Source',
        'Last Synced',
      ],
      filtered.map((g) => [
        g.universeId,
        g.rootPlaceId ?? '',
        g.name,
        g.creatorName,
        g.genre,
        g.playing,
        g.visits,
        g.favorites,
        g.likes,
        g.metrics.snapshotCount,
        g.dataSource,
        g.lastSyncedAt ?? '',
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mt-studio-database.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight flex items-center gap-2">
            <Database className="w-6 h-6 text-[var(--mt-purple)]" />
            <span>Indexed Game Database</span>
          </h1>
          <p className="mt-1 text-sm text-[var(--mt-muted)]">
            Searchable catalog of indexed Roblox experiences, snapshot coverage, and official Roblox Public API ingestion.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runSync({ discoverExplore: true })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--mt-purple)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Discover from Roblox Explore</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setSyncWarnings([]);
              try {
                const res = await refreshAllSnapshots();
                setSyncMessage(`Recorded fresh snapshots for ${res.updatedCount} games.`);
                setSyncWarnings(res.warnings);
              } catch (err) {
                setSyncWarnings([err instanceof Error ? err.message : 'Snapshot refresh failed.']);
              } finally {
                setBusy(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>Snapshot All</span>
          </button>
        </div>
      </div>

      {/* Indexing Coverage Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="text-xs text-[var(--mt-muted)]">Indexed Experiences</div>
          <div className="mt-1 font-mono-tabular font-semibold text-xl">
            {coverageStats.total}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="text-xs text-[var(--mt-muted)]">Live Roblox API Verified</div>
          <div className="mt-1 font-mono-tabular font-semibold text-xl text-[var(--mt-cyan)]">
            {coverageStats.liveApi}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="text-xs text-[var(--mt-muted)]">Recorded Snapshots</div>
          <div className="mt-1 font-mono-tabular font-semibold text-xl">
            {coverageStats.totalSnapshots.toLocaleString()}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="text-xs text-[var(--mt-muted)]">Active Tracking</div>
          <div className="mt-1 font-mono-tabular font-semibold text-xl text-[var(--mt-green)]">
            {coverageStats.activeTracking}
          </div>
        </div>
      </div>

      {/* Live Roblox Public API Ingestion Panel */}
      <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-semibold text-sm">
            Official Roblox Public API Ingestion
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            {autoIndexStatus && (
              <span className="text-xs text-[var(--mt-muted)] font-mono-tabular">
                {autoIndexEnabled
                  ? autoIndexStatus.queueRemaining > 0
                    ? `Auto-discovering · ${autoIndexStatus.queueRemaining} queued`
                    : `Auto-index active · ${games.length} indexed`
                  : 'Auto-index paused'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setAutoIndexEnabled(!autoIndexEnabled)}
              className={`px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap ${
                autoIndexEnabled
                  ? 'bg-[var(--mt-elevated)] border-[var(--mt-cyan)]/40 text-[var(--mt-cyan)]'
                  : 'bg-[var(--mt-elevated)] border-[var(--mt-border)] text-[var(--mt-muted)]'
              }`}
            >
              {autoIndexEnabled ? 'Auto-Index: On' : 'Auto-Index: Paused'}
            </button>
            {user?.mode !== 'authenticated' && (
              <span className="text-xs text-[var(--mt-muted)]">
                Sign in with Google to save history to Cloud SQL.
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <form onSubmit={handleUniverseSubmit} className="flex gap-2">
            <input
              type="text"
              aria-label="Sync by Roblox Universe IDs"
              value={universeInput}
              onChange={(e) => setUniverseInput(e.target.value)}
              placeholder="Universe IDs (e.g. 994732206, 6035872082)"
              className="flex-1 h-9 px-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-mono-tabular"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3 h-9 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium hover:border-[var(--mt-purple)] disabled:opacity-45 whitespace-nowrap"
            >
              Index IDs
            </button>
          </form>

          <form onSubmit={handlePlaceSubmit} className="flex gap-2">
            <input
              type="text"
              aria-label="Resolve and sync by Roblox Place ID or URL"
              value={placeInput}
              onChange={(e) => setPlaceInput(e.target.value)}
              placeholder="Place ID or Roblox URL (e.g. 2753915549)"
              className="flex-1 h-9 px-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-mono-tabular"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3 h-9 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium hover:border-[var(--mt-purple)] disabled:opacity-45 whitespace-nowrap"
            >
              Resolve Place
            </button>
          </form>

          <form onSubmit={handleRobloxSearch} className="flex gap-2">
            <input
              type="text"
              aria-label="Search and index from Roblox API"
              value={robloxSearchInput}
              onChange={(e) => setRobloxSearchInput(e.target.value)}
              placeholder="Search live Roblox catalog..."
              className="flex-1 h-9 px-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3 h-9 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium hover:border-[var(--mt-purple)] disabled:opacity-45 whitespace-nowrap"
            >
              Index Search
            </button>
          </form>
        </div>

        {syncMessage && (
          <div className="text-xs text-[var(--mt-green)]">{syncMessage}</div>
        )}
        {syncWarnings.length > 0 && (
          <div className="text-xs text-[var(--mt-muted)]">
            API notices: {syncWarnings.join(' · ')}
          </div>
        )}
      </div>

      {/* Database Filter + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--mt-muted)] absolute left-3 top-2.5" />
            <input
              type="text"
              aria-label="Filter indexed database"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPriorityMatchedIds((prev) => (prev.length === 0 ? prev : []));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) {
                  e.preventDefault();
                  void runPriorityFilterLookup(query, true);
                }
              }}
              placeholder="Filter or priority-search any Roblox game, creator, or ID..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)] text-xs"
            />
          </div>
          {liveFilterSearching && (
            <span className="text-xs text-[var(--mt-cyan)] whitespace-nowrap">
              Fetching live...
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Index CSV</span>
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--mt-border)] text-[var(--mt-muted)]">
              <th className="py-3 px-4 font-medium">Experience</th>
              <th className="py-3 px-3 font-medium">Universe ID</th>
              <th className="py-3 px-3 font-medium">Creator</th>
              <th className="py-3 px-3 font-medium text-right">CCU</th>
              <th className="py-3 px-3 font-medium text-right">Visits</th>
              <th className="py-3 px-3 font-medium text-right">Like Ratio</th>
              <th className="py-3 px-3 font-medium text-right">Snapshots</th>
              <th className="py-3 px-3 font-medium">Provenance &amp; Freshness</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--mt-border)]">
            {filtered.slice(0, visibleLimit).map((g) => (
              <tr key={g.id} className="hover:bg-[var(--mt-elevated)]/60">
                <td className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => navigateTo('game-detail', g.universeId)}
                    className="flex items-center gap-2.5 text-left hover:text-[var(--mt-purple)]"
                  >
                    <GameArtwork
                      name={g.name}
                      genre={g.genre}
                      universeId={g.universeId}
                      iconUrl={g.iconUrl}
                      className="w-7 h-7 rounded-md shrink-0"
                    />
                    <span className="font-medium text-[var(--mt-text)]">{g.name}</span>
                  </button>
                </td>
                <td className="py-2.5 px-3 font-mono-tabular text-[var(--mt-muted)]">
                  {g.universeId}
                </td>
                <td className="py-2.5 px-3 text-[var(--mt-muted)]">{g.creatorName}</td>
                <td className="py-2.5 px-3 text-right font-mono-tabular">
                  {formatCompactNumber(g.playing)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular">
                  {formatCompactNumber(g.visits)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular">
                  {formatPercent(g.metrics.likeRatio)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular">
                  {g.metrics.snapshotCount} ({g.metrics.daysTracked}d)
                </td>
                <td className="py-2.5 px-3 text-[var(--mt-muted)]">
                  {g.dataSource === 'roblox_public_api' ? 'Roblox Public API' : 'Baseline Seed'} ·{' '}
                  {g.metrics.dataFreshness}
                </td>
                <td className="py-2.5 px-4 text-right">
                  <QuickActionsMenu game={g} compact />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length > visibleLimit && (
        <div className="flex items-center justify-between text-xs text-[var(--mt-muted)]">
          <span>
            Showing {Math.min(visibleLimit, filtered.length)} of {filtered.length} indexed experiences
          </span>
          <button
            type="button"
            onClick={() => setVisibleLimit((v) => v + 100)}
            className="px-3.5 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-[var(--mt-text)] font-medium hover:border-[var(--mt-purple)]"
          >
            Load 100 More
          </button>
        </div>
      )}
    </div>
  );
};
