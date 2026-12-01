import React, { useMemo, useState } from 'react';
import { Flame, Info } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatCompactNumber, formatPercent, rankTrendingGames } from '../lib/analytics';
import { GameArtwork } from '../components/GameArtwork';
import { QuickActionsMenu } from '../components/QuickActionsMenu';
import type { TrendingCategory, TrendingWindow } from '../types/mt';

const TRENDING_CATEGORIES: TrendingCategory[] = [
  'Trending Now',
  'Fastest Growing',
  'Biggest CCU Increase',
  'Highest CCU',
  'New Trending Games',
  'Rising Small Games',
  'Returning Popular Games',
  'Most Consistent Growth',
];

const WINDOWS: Array<{ id: TrendingWindow; label: string }> = [
  { id: '1h', label: '1 hour' },
  { id: '6h', label: '6 hours' },
  { id: '24h', label: '24 hours' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
];

export const TrendingView: React.FC = () => {
  const { games, navigateTo } = useWorkspace();
  const [category, setCategory] = useState<TrendingCategory>('Trending Now');
  const [window, setWindow] = useState<TrendingWindow>('7d');

  const ranked = useMemo(
    () => rankTrendingGames(games, category, window),
    [games, category, window]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight flex items-center gap-2">
            <Flame className="w-6 h-6 text-[var(--mt-purple)]" />
            <span>Trending Engine</span>
          </h1>
          <p className="mt-1 text-sm text-[var(--mt-muted)]">
            Rankings derived strictly from timestamp-aligned snapshot observations across {window}.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)] shrink-0">
          {WINDOWS.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => setWindow(w.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                window === w.id
                  ? 'bg-[var(--mt-purple)] text-white'
                  : 'text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
        {TRENDING_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              category === cat
                ? 'bg-[var(--mt-elevated)] text-[var(--mt-text)] border border-[var(--mt-border)]'
                : 'text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Methodology disclosure */}
      <div className="px-4 py-3 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] flex items-start gap-2.5 text-xs text-[var(--mt-muted)]">
        <Info className="w-4 h-4 text-[var(--mt-cyan)] shrink-0 mt-0.5" />
        <div>
          <span className="font-medium text-[var(--mt-text)]">Ranking Methodology: </span>
          {category === 'Trending Now' &&
            'Combines percentage CCU growth (45%), log-scaled absolute player delta, snapshot growth consistency (25%), and growth acceleration (20%). Games without valid baseline snapshots for the selected window are excluded.'}
          {category === 'Fastest Growing' &&
            `Ranked purely by percentage CCU change over the selected ${window} snapshot interval.`}
          {category === 'Biggest CCU Increase' &&
            `Ranked by absolute concurrent player net increase over ${window}.`}
          {category === 'Highest CCU' &&
            'Ranked by latest recorded concurrent player count.'}
          {category === 'New Trending Games' &&
            'Experiences created within the last 180 days showing positive CCU momentum.'}
          {category === 'Rising Small Games' &&
            'Experiences at or below 5,000 CCU growing at least +5% over the selected period.'}
          {category === 'Returning Popular Games' &&
            'Experiences recovering above +5% while currently below 85% of their historical peak CCU.'}
          {category === 'Most Consistent Growth' &&
            'Experiences with >= 55% positive directional snapshot intervals and positive net window growth.'}
        </div>
      </div>

      {/* Ranked Table */}
      <div className="rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--mt-border)] text-[var(--mt-muted)]">
              <th className="py-3 px-4 font-medium w-12">Rank</th>
              <th className="py-3 px-3 font-medium">Experience</th>
              <th className="py-3 px-3 font-medium">Genre</th>
              <th className="py-3 px-3 font-medium text-right">Current CCU</th>
              <th className="py-3 px-3 font-medium text-right">{window} Delta</th>
              <th className="py-3 px-3 font-medium text-right">{window} Growth</th>
              <th className="py-3 px-3 font-medium text-right">Consistency</th>
              <th className="py-3 px-3 font-medium text-right">Like Ratio</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--mt-border)]">
            {ranked.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-[var(--mt-muted)]">
                  Insufficient historical observations exist for {category} over {window}.
                </td>
              </tr>
            ) : (
              ranked.map((entry, idx) => (
                <tr
                  key={entry.game.id}
                  className="hover:bg-[var(--mt-elevated)]/60 transition-colors"
                >
                  <td className="py-2.5 px-4 font-mono-tabular text-[var(--mt-muted)]">
                    #{idx + 1}
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => navigateTo('game-detail', entry.game.universeId)}
                      className="flex items-center gap-2.5 text-left hover:text-[var(--mt-purple)]"
                    >
                      <GameArtwork
                        name={entry.game.name}
                        genre={entry.game.genre}
                        universeId={entry.game.universeId}
                        iconUrl={entry.game.iconUrl}
                        className="w-7 h-7 rounded-md shrink-0"
                      />
                      <div>
                        <div className="font-medium text-[var(--mt-text)]">
                          {entry.game.name}
                        </div>
                        <div className="text-[11px] text-[var(--mt-muted)]">
                          {entry.game.creatorName}
                        </div>
                      </div>
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-[var(--mt-muted)]">{entry.game.genre}</td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold">
                    {formatCompactNumber(entry.game.playing)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono-tabular ${
                      entry.deltaAbs === null
                        ? 'text-[var(--mt-muted)]'
                        : entry.deltaAbs >= 0
                        ? 'text-[var(--mt-green)]'
                        : 'text-[var(--mt-red)]'
                    }`}
                  >
                    {entry.deltaAbs !== null
                      ? `${entry.deltaAbs >= 0 ? '+' : ''}${formatCompactNumber(entry.deltaAbs)}`
                      : 'Unavailable'}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono-tabular font-semibold ${
                      entry.growthPct === null
                        ? 'text-[var(--mt-muted)]'
                        : entry.growthPct >= 0
                        ? 'text-[var(--mt-green)]'
                        : 'text-[var(--mt-red)]'
                    }`}
                  >
                    {formatPercent(entry.growthPct, true)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular">
                    {formatPercent(entry.game.metrics.growthConsistency)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular">
                    {formatPercent(entry.game.metrics.likeRatio)}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <QuickActionsMenu game={entry.game} compact />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
