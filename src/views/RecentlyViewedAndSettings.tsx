import React, { useState } from 'react';
import { History, Moon, Settings as SettingsIcon, Sun } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatCompactNumber, formatPercent } from '../lib/analytics';
import { GameArtwork } from '../components/GameArtwork';
import { QuickActionsMenu } from '../components/QuickActionsMenu';
import type { UserPreferences } from '../types/mt';

export const RecentlyViewedView: React.FC = () => {
  const { games, recentlyViewed, navigateTo } = useWorkspace();

  const items = recentlyViewed
    .map((rv) => ({
      viewedAt: rv.viewedAt,
      game: games.find((g) => g.id === rv.gameId),
    }))
    .filter((x): x is { viewedAt: string; game: NonNullable<typeof x.game> } => Boolean(x.game));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display font-bold text-2xl tracking-tight flex items-center gap-2">
          <History className="w-6 h-6 text-[var(--mt-purple)]" />
          <span>Recently Viewed Experiences</span>
        </h1>
        <p className="mt-1 text-sm text-[var(--mt-muted)]">
          Automatically recorded history of game research pages you have inspected.
        </p>
      </div>

      <div className="rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] divide-y divide-[var(--mt-border)]">
        {items.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--mt-muted)]">
            No game research pages viewed yet. Click any experience to inspect its analytics.
          </div>
        ) : (
          items.map(({ viewedAt, game }) => (
            <div
              key={game.id}
              className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--mt-elevated)]/50"
            >
              <button
                type="button"
                onClick={() => navigateTo('game-detail', game.universeId)}
                className="flex items-center gap-3 text-left group min-w-0"
              >
                <GameArtwork
                  name={game.name}
                  genre={game.genre}
                  universeId={game.universeId}
                  iconUrl={game.iconUrl}
                  className="w-10 h-10 rounded-lg shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-display font-semibold text-sm text-[var(--mt-text)] group-hover:text-[var(--mt-purple)] truncate">
                    {game.name}
                  </div>
                  <div className="text-xs text-[var(--mt-muted)]">
                    {game.creatorName} · {game.genre} · Viewed{' '}
                    {new Date(viewedAt).toLocaleString()}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right text-xs font-mono-tabular">
                  <div className="font-semibold">{formatCompactNumber(game.playing)} CCU</div>
                  <div className="text-[var(--mt-muted)]">
                    {formatPercent(game.metrics.ccuGrowthPct7d, true)} 7d
                  </div>
                </div>
                <QuickActionsMenu game={game} compact />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const SettingsView: React.FC = () => {
  const { user, theme, preferences, updateSettings } = useWorkspace();
  const [localTheme, setLocalTheme] = useState<'dark' | 'light'>(theme);
  const [localPrefs, setLocalPrefs] = useState<UserPreferences>(preferences);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(localTheme, localPrefs);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display font-bold text-2xl tracking-tight flex items-center gap-2">
          <SettingsIcon className="w-6 h-6 text-[var(--mt-purple)]" />
          <span>Workspace Settings</span>
        </h1>
        <p className="mt-1 text-sm text-[var(--mt-muted)]">
          Configure MT Studio theme, snapshot collection cadences, and overview dashboard widgets.
        </p>
      </div>

      {/* Theme */}
      <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
        <h2 className="font-display font-semibold text-base">Appearance Theme</h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setLocalTheme('dark')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium ${
              localTheme === 'dark'
                ? 'border-[var(--mt-purple)] bg-[var(--mt-elevated)] text-[var(--mt-text)]'
                : 'border-[var(--mt-border)] text-[var(--mt-muted)]'
            }`}
          >
            <Moon className="w-4 h-4" />
            <span>Dark Intelligence (Default)</span>
          </button>
          <button
            type="button"
            onClick={() => setLocalTheme('light')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium ${
              localTheme === 'light'
                ? 'border-[var(--mt-purple)] bg-[var(--mt-elevated)] text-[var(--mt-text)]'
                : 'border-[var(--mt-border)] text-[var(--mt-muted)]'
            }`}
          >
            <Sun className="w-4 h-4" />
            <span>Light Workspace</span>
          </button>
        </div>
      </div>

      {/* Snapshot Cadence */}
      <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-4">
        <h2 className="font-display font-semibold text-base">
          Historical Snapshot Collection Intervals
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label htmlFor="ccu-int" className="block text-[var(--mt-muted)] mb-1">
              CCU Polling (Minutes)
            </label>
            <input
              id="ccu-int"
              type="number"
              min={5}
              max={60}
              value={localPrefs.ccuIntervalMinutes}
              onChange={(e) =>
                setLocalPrefs((p) => ({ ...p, ccuIntervalMinutes: Number(e.target.value) || 10 }))
              }
              className="w-full h-9 px-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="visits-int" className="block text-[var(--mt-muted)] mb-1">
              Visits / Votes (Hours)
            </label>
            <input
              id="visits-int"
              type="number"
              min={1}
              max={24}
              value={localPrefs.visitsIntervalHours}
              onChange={(e) =>
                setLocalPrefs((p) => ({ ...p, visitsIntervalHours: Number(e.target.value) || 2 }))
              }
              className="w-full h-9 px-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
            />
          </div>
          <div>
            <label htmlFor="meta-int" className="block text-[var(--mt-muted)] mb-1">
              Metadata Refresh (Hours)
            </label>
            <input
              id="meta-int"
              type="number"
              min={6}
              max={48}
              value={localPrefs.metadataIntervalHours}
              onChange={(e) =>
                setLocalPrefs((p) => ({
                  ...p,
                  metadataIntervalHours: Number(e.target.value) || 12,
                }))
              }
              className="w-full h-9 px-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
            />
          </div>
        </div>
      </div>

      {/* Overview Dashboard Widgets */}
      <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
        <h2 className="font-display font-semibold text-base">Overview Dashboard Widgets</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {(
            [
              ['topByCcu', 'Top Games by CCU'],
              ['fastestGrowing', 'Fastest Growing Games'],
              ['hiddenGems', 'Hidden Gems Highlights'],
              ['newlyDiscovered', 'Newly Discovered Games'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={localPrefs.overviewWidgets[key]}
                onChange={(e) =>
                  setLocalPrefs((p) => ({
                    ...p,
                    overviewWidgets: {
                      ...p.overviewWidgets,
                      [key]: e.target.checked,
                    },
                  }))
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Account info */}
      <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] flex items-center justify-between text-xs">
        <div>
          <div className="font-medium text-[var(--mt-text)]">Account Session</div>
          <div className="text-[var(--mt-muted)] mt-0.5">
            {user?.email} ({user?.mode === 'authenticated' ? 'Cloud SQL Connected' : 'Local Preview Mode'})
          </div>
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-[var(--mt-purple)] text-white font-medium"
        >
          Save Settings
        </button>
      </div>
    </form>
  );
};
