import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  GitCompare,
  LogOut,
  Menu,
  Search,
  User as UserIcon,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatCompactNumber } from '../lib/analytics';
import { GameArtwork } from './GameArtwork';

interface TopBarProps {
  onOpenMobileNav: () => void;
}

const SECTION_LABELS: Record<string, string> = {
  overview: 'Overview',
  discover: 'Discover',
  analyze: 'Analyze',
  'hidden-gems': 'Hidden Gems',
  trending: 'Trending',
  database: 'Game Database',
  compare: 'Compare',
  watchlist: 'Watchlist',
  collections: 'Collections',
  'recently-viewed': 'Recently Viewed',
  settings: 'Settings',
  'game-detail': 'Game Research',
  scouts: 'Scout Operations',
};

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileNav }) => {
  const {
    user,
    scoutUser,
    isLeadScout,
    games,
    notifications,
    activeSection,
    selectedUniverseId,
    compareGameIds,
    navigateTo,
    markAllNotificationsRead,
    signInWithGoogle,
    logout,
    prioritySearchRoblox,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [liveSearching, setLiveSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fetchedQueriesRef = useRef<Set<string>>(new Set());
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const scored: Array<{ game: (typeof games)[number]; score: number }> = [];
    for (const g of games) {
      const nameLower = g.name.toLowerCase();
      const uidStr = String(g.universeId);
      const placeStr = String(g.rootPlaceId ?? '');
      let score = 0;
      if (uidStr === q || placeStr === q || nameLower === q) score = 100;
      else if (nameLower.startsWith(q)) score = 80;
      else if (nameLower.includes(q)) score = 60;
      else if (uidStr.includes(q) || placeStr.includes(q)) score = 50;
      else if (g.creatorName.toLowerCase().includes(q) || (g.creatorGroupName ?? '').toLowerCase().includes(q))
        score = 40;
      else if (g.genre.toLowerCase().includes(q) || (g.description ?? '').toLowerCase().includes(q))
        score = 20;

      if (score > 0) scored.push({ game: g, score });
    }
    scored.sort((a, b) => b.score - a.score || (b.game.playing ?? -1) - (a.game.playing ?? -1));
    return scored.slice(0, 8).map((s) => s.game);
  }, [games, query]);

  const runPriorityLookup = useCallback(
    async (raw: string, force = false) => {
      const q = raw.trim();
      if (q.length < 2 && !/^\d+$/.test(q)) return;
      const key = q.toLowerCase();
      if (!force && fetchedQueriesRef.current.has(key)) return;
      fetchedQueriesRef.current.add(key);
      setLiveSearching(true);
      try {
        await prioritySearchRoblox(q);
      } finally {
        setLiveSearching(false);
      }
    },
    [prioritySearchRoblox]
  );

  useEffect(() => {
    const q = query.trim();
    if (!searchFocused || (q.length < 2 && !/^\d+$/.test(q))) return;
    const qLower = q.toLowerCase();
    const hasStrongMatch = searchResults.some(
      (g) =>
        g.name.toLowerCase() === qLower ||
        g.name.toLowerCase().startsWith(qLower) ||
        String(g.universeId) === qLower ||
        String(g.rootPlaceId ?? '') === qLower
    );
    if (hasStrongMatch && searchResults.length >= 3) return;
    if (fetchedQueriesRef.current.has(qLower)) return;

    const timer = setTimeout(() => {
      void runPriorityLookup(q);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, searchFocused, searchResults, runPriorityLookup]);

  const currentGameName =
    activeSection === 'game-detail' && selectedUniverseId
      ? games.find((g) => g.universeId === selectedUniverseId)?.name
      : null;

  return (
    <header className="sticky top-0 z-30 h-14 bg-[var(--mt-sidebar)]/95 backdrop-blur-sm border-b border-[var(--mt-border)] px-4 lg:px-6 flex items-center justify-between gap-4">
      {/* Left: Mobile menu + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--mt-border)] text-[var(--mt-text)] hover:bg-[var(--mt-elevated)]"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="font-display font-semibold text-[var(--mt-text)] truncate">
            {SECTION_LABELS[activeSection] ?? 'MT Studio'}
          </span>
          {currentGameName && (
            <>
              <span className="text-[var(--mt-muted)]">/</span>
              <span className="text-[var(--mt-muted)] truncate max-w-[200px]">
                {currentGameName}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Center: Global Command Search */}
      <div className="relative flex-1 max-w-md">
        <label htmlFor="global-search" className="sr-only">
          Search games, universe IDs, creators, groups, or keywords
        </label>
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[var(--mt-muted)] absolute left-3 pointer-events-none" />
          <input
            ref={searchInputRef}
            id="global-search"
            type="search"
            value={query}
            onFocus={() => {
              if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
              setSearchFocused(true);
            }}
            onBlur={() => {
              if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
              blurTimerRef.current = setTimeout(() => setSearchFocused(false), 180);
            }}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                e.preventDefault();
                setSearchFocused(true);
                void runPriorityLookup(query, true);
              }
            }}
            placeholder="Search games, universe IDs, creators, keywords... (⌘K)"
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-sm text-[var(--mt-text)] placeholder:text-[var(--mt-muted)] focus:outline-none focus:border-[var(--mt-purple)]"
          />
        </div>

        {searchFocused && query.trim().length > 0 && (
          <div className="absolute left-0 right-0 mt-1.5 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-xl overflow-hidden z-50">
            {searchResults.length === 0 ? (
              <div className="px-4 py-3 text-xs text-[var(--mt-muted)]">
                {liveSearching
                  ? `Priority fetching "${query.trim()}" from live Roblox API...`
                  : `No indexed games match "${query}" yet.`}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--mt-border)] max-h-72 overflow-y-auto">
                {searchResults.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        navigateTo('game-detail', g.universeId);
                        setQuery('');
                        setSearchFocused(false);
                      }}
                      className="w-full px-3 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--mt-elevated)] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GameArtwork
                          name={g.name}
                          genre={g.genre}
                          universeId={g.universeId}
                          iconUrl={g.iconUrl}
                          className="w-8 h-8 rounded-md shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--mt-text)] truncate">
                            {g.name}
                          </div>
                          <div className="text-xs text-[var(--mt-muted)] truncate">
                            {g.creatorName} · {g.genre} · ID {g.universeId}
                          </div>
                        </div>
                      </div>
                      <div className="text-xs font-mono-tabular text-[var(--mt-cyan)] shrink-0">
                        {formatCompactNumber(g.playing)} CCU
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-[var(--mt-border)] bg-[var(--mt-elevated)]/60 p-2">
              <button
                type="button"
                disabled={liveSearching}
                onMouseDown={async (e) => {
                  e.preventDefault();
                  await runPriorityLookup(query, true);
                }}
                className="w-full px-3 py-1.5 rounded-md bg-[var(--mt-purple)]/15 border border-[var(--mt-purple)]/40 text-xs font-medium text-[var(--mt-purple)] hover:bg-[var(--mt-purple)]/25 text-center disabled:opacity-50"
              >
                {liveSearching
                  ? 'Priority fetching from Roblox API...'
                  : `Priority fetch live Roblox results for "${query.trim()}"`}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right: Compare shortcut, Notifications, Account */}
      <div className="flex items-center gap-2 shrink-0">
        {compareGameIds.length > 0 && (
          <button
            type="button"
            onClick={() => navigateTo('compare')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--mt-border)] bg-[var(--mt-elevated)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-purple)] whitespace-nowrap"
          >
            <GitCompare className="w-3.5 h-3.5 text-[var(--mt-purple)]" />
            <span>Compare ({compareGameIds.length})</span>
          </button>
        )}

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label={`Tracking alerts (${unreadCount} unread)`}
            className="relative w-9 h-9 rounded-lg border border-[var(--mt-border)] bg-[var(--mt-elevated)] flex items-center justify-center text-[var(--mt-text)] hover:border-[var(--mt-purple)] transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--mt-purple)] text-white text-[10px] font-mono-tabular flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-xl z-50 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[var(--mt-border)] flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--mt-text)]">
                  Tracking Alerts
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllNotificationsRead()}
                    className="inline-flex items-center gap-1 text-xs text-[var(--mt-purple)] hover:underline"
                  >
                    <Check className="w-3 h-3" />
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[var(--mt-border)]">
                {notifications.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-[var(--mt-muted)]">
                    No alert notifications triggered yet.
                  </div>
                ) : (
                  notifications.slice(0, 12).map((n) => (
                    <div
                      key={n.id}
                      className={`px-3.5 py-2.5 text-xs ${
                        n.isRead ? 'opacity-70' : 'bg-[var(--mt-elevated)]/50'
                      }`}
                    >
                      <div className="text-[var(--mt-text)]">{n.message}</div>
                      <div className="mt-1 text-[11px] text-[var(--mt-muted)] font-mono-tabular">
                        {new Date(n.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Account */}
        {scoutUser ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => isLeadScout && navigateTo('scouts')}
              title={isLeadScout ? 'Open Scout Operations' : 'Active Scout Session'}
              className={`hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--mt-border)] bg-[var(--mt-elevated)]/60 text-xs transition-colors ${
                isLeadScout
                  ? 'hover:border-[var(--mt-purple)] cursor-pointer'
                  : 'cursor-default'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isLeadScout ? 'bg-[var(--mt-purple)]' : 'bg-[var(--mt-green)]'
                }`}
              />
              <span className="font-semibold text-[var(--mt-text)]">
                {scoutUser.displayName || scoutUser.username}
              </span>
              <span className="text-[10px] text-[var(--mt-muted)] font-mono capitalize">
                {isLeadScout ? 'Lead Scout' : scoutUser.role.replace('_', ' ')}
              </span>
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out of Scout Terminal"
              className="w-9 h-9 rounded-lg border border-[var(--mt-border)] bg-[var(--mt-elevated)] flex items-center justify-center text-[var(--mt-muted)] hover:text-[var(--mt-text)] transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : user?.mode === 'preview' ? (
          <button
            type="button"
            onClick={signInWithGoogle}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--mt-purple)] text-white text-xs font-medium hover:opacity-90 whitespace-nowrap"
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>Sign in with Google</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="hidden md:inline text-xs text-[var(--mt-muted)] truncate max-w-[160px]">
              {user?.email}
            </span>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
              className="w-9 h-9 rounded-lg border border-[var(--mt-border)] bg-[var(--mt-elevated)] flex items-center justify-center text-[var(--mt-muted)] hover:text-[var(--mt-text)] transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
