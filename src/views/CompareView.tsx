import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, GitCompare, Save, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { buildCsv, formatCompactNumber, formatPercent } from '../lib/analytics';
import { GameArtwork } from '../components/GameArtwork';

const COMPARE_COLORS = ['#8B7CFF', '#42D6C5', '#36D399', '#FBBF24', '#F87171'];

type ChartMetricMode = 'ccu' | 'growth' | 'favorites';

export const CompareView: React.FC = () => {
  const {
    games,
    compareGameIds,
    savedComparisons,
    setCompareGameIds,
    toggleCompareGame,
    saveComparison,
    deleteComparison,
    navigateTo,
  } = useWorkspace();

  const [chartMode, setChartMode] = useState<ChartMetricMode>('ccu');
  const [presetName, setPresetName] = useState('');

  const comparedGames = useMemo(
    () =>
      compareGameIds
        .map((id) => games.find((g) => g.id === id))
        .filter((g): g is NonNullable<typeof g> => Boolean(g)),
    [games, compareGameIds]
  );

  const synchronizedChartData = useMemo(() => {
    if (comparedGames.length === 0) return [];
    const offsetsHours = [720, 504, 360, 264, 168, 120, 72, 48, 24, 6, 0];
    const now = Date.now();

    const baselines = new Map<number, number>();
    for (const g of comparedGames) {
      const snaps = g.snapshots ?? [];
      const oldest = snaps.find((s) => s.ccu !== null && s.ccu > 0);
      if (oldest?.ccu) baselines.set(g.id, oldest.ccu);
    }

    return offsetsHours.map((h) => {
      const targetTs = now - h * 3600_000;
      const label =
        h === 0
          ? 'Latest'
          : h < 48
          ? `-${h}h`
          : new Date(targetTs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const row: Record<string, string | number | null> = { label };

      for (const g of comparedGames) {
        const snaps = g.snapshots ?? [];
        let bestSnap: (typeof snaps)[number] | null = null;
        let bestDiff = Infinity;
        for (const s of snaps) {
          const diff = Math.abs(new Date(s.collectedAt).getTime() - targetTs);
          if (diff < bestDiff && diff <= 36 * 3600_000) {
            bestDiff = diff;
            bestSnap = s;
          }
        }
        const key = `g_${g.id}`;
        if (!bestSnap || bestSnap.collectionStatus === 'unavailable') {
          row[key] = null;
        } else if (chartMode === 'ccu') {
          row[key] = bestSnap.ccu;
        } else if (chartMode === 'favorites') {
          row[key] = bestSnap.favorites;
        } else {
          const base = baselines.get(g.id);
          row[key] =
            base && bestSnap.ccu !== null
              ? Math.round(((bestSnap.ccu - base) / base) * 1000) / 10
              : null;
        }
      }
      return row;
    });
  }, [comparedGames, chartMode]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim() || comparedGames.length < 2) return;
    await saveComparison(
      presetName.trim(),
      comparedGames.map((g) => g.id)
    );
    setPresetName('');
  };

  const exportCsv = () => {
    const csv = buildCsv(
      ['Metric', ...comparedGames.map((g) => g.name)],
      [
        ['Current CCU', ...comparedGames.map((g) => g.playing)],
        ['Total Visits', ...comparedGames.map((g) => g.visits)],
        ['Favorites', ...comparedGames.map((g) => g.favorites)],
        ['Likes', ...comparedGames.map((g) => g.likes)],
        ['Like Ratio %', ...comparedGames.map((g) => g.metrics.likeRatio?.toFixed(1) ?? '')],
        ['Peak CCU', ...comparedGames.map((g) => g.metrics.peakCcu)],
        ['24h Growth %', ...comparedGames.map((g) => g.metrics.ccuGrowthPct24h?.toFixed(1) ?? '')],
        ['7d Growth %', ...comparedGames.map((g) => g.metrics.ccuGrowthPct7d?.toFixed(1) ?? '')],
        ['30d Growth %', ...comparedGames.map((g) => g.metrics.ccuGrowthPct30d?.toFixed(1) ?? '')],
        ['Genre', ...comparedGames.map((g) => g.genre)],
      ]
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mt-studio-comparison.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight flex items-center gap-2">
            <GitCompare className="w-6 h-6 text-[var(--mt-cyan)]" />
            <span>Multi-Game Compare (2–5 Experiences)</span>
          </h1>
          <p className="mt-1 text-sm text-[var(--mt-muted)]">
            Synchronized historical CCU trajectories, growth normalization, and engagement metrics side by side.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={comparedGames.length < 2}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Comparison CSV</span>
          </button>
        </div>
      </div>

      {/* Picker & Saved Comparisons */}
      <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {comparedGames.map((g, idx) => (
            <div
              key={g.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs"
            >
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
              />
              <span className="font-medium">{g.name}</span>
              <button
                type="button"
                aria-label={`Remove ${g.name} from comparison`}
                onClick={() => toggleCompareGame(g.id)}
                className="text-[var(--mt-muted)] hover:text-[var(--mt-red)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {comparedGames.length < 5 && (
            <select
              aria-label="Add experience to compare"
              value=""
              onChange={(e) => {
                const id = Number(e.target.value);
                if (id) toggleCompareGame(id);
              }}
              className="h-8 px-2.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs"
            >
              <option value="">+ Add experience...</option>
              {games
                .filter((g) => !compareGameIds.includes(g.id))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({formatCompactNumber(g.playing)} CCU)
                  </option>
                ))}
            </select>
          )}
        </div>

        <form onSubmit={handleSave} className="flex items-center gap-2">
          <input
            type="text"
            aria-label="Comparison preset name"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Save comparison name..."
            className="h-8 px-2.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs"
          />
          <button
            type="submit"
            disabled={comparedGames.length < 2 || !presetName.trim()}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[var(--mt-purple)] text-white text-xs font-medium disabled:opacity-45"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
        </form>
      </div>

      {savedComparisons.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[var(--mt-muted)]">Saved Comparisons:</span>
          {savedComparisons.map((sc) => (
            <div
              key={sc.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)]"
            >
              <button
                type="button"
                onClick={() => setCompareGameIds(sc.gameIds)}
                className="font-medium text-[var(--mt-text)] hover:text-[var(--mt-purple)]"
              >
                {sc.name}
              </button>
              <button
                type="button"
                aria-label={`Delete comparison ${sc.name}`}
                onClick={() => deleteComparison(sc.id)}
                className="text-[var(--mt-muted)] hover:text-[var(--mt-red)]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {comparedGames.length < 2 ? (
        <div className="p-10 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] text-center text-sm text-[var(--mt-muted)]">
          Select at least 2 experiences above to generate synchronized historical comparisons.
        </div>
      ) : (
        <>
          <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display font-semibold text-base">
                  Synchronized Historical Chart
                </h2>
                <p className="text-xs text-[var(--mt-muted)]">
                  Compare absolute CCU, normalized percentage growth, or favorites accumulation.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)]">
                {(
                  [
                    ['ccu', 'Absolute CCU'],
                    ['growth', 'Growth % (vs 30d)'],
                    ['favorites', 'Favorites'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChartMode(m)}
                    className={`px-3 py-1 rounded text-xs font-medium ${
                      chartMode === m
                        ? 'bg-[var(--mt-purple)] text-white'
                        : 'text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <LineChart data={synchronizedChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--mt-border)" opacity={0.55} />
                  <XAxis dataKey="label" stroke="var(--mt-muted)" fontSize={11} />
                  <YAxis
                    stroke="var(--mt-muted)"
                    fontSize={11}
                    tickFormatter={(v) =>
                      chartMode === 'growth' ? `${v}%` : formatCompactNumber(v)
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--mt-card)',
                      border: '1px solid var(--mt-border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--mt-text)',
                    }}
                  />
                  <Legend />
                  {comparedGames.map((g, idx) => (
                    <Line
                      key={g.id}
                      type="monotone"
                      dataKey={`g_${g.id}`}
                      name={g.name}
                      stroke={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
                      strokeWidth={2}
                      isAnimationActive={false}
                      connectNulls={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--mt-border)] text-[var(--mt-muted)]">
                  <th className="py-3 px-4 font-medium">Metric</th>
                  {comparedGames.map((g) => (
                    <th key={g.id} className="py-3 px-4 font-medium">
                      <button
                        type="button"
                        onClick={() => navigateTo('game-detail', g.universeId)}
                        className="flex items-center gap-2 text-[var(--mt-text)] hover:text-[var(--mt-purple)]"
                      >
                        <GameArtwork
                          name={g.name}
                          genre={g.genre}
                          universeId={g.universeId}
                          iconUrl={g.iconUrl}
                          className="w-6 h-6 rounded shrink-0"
                        />
                        <span>{g.name}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mt-border)]">
                {[
                  ['Current CCU', (g: (typeof comparedGames)[number]) => formatCompactNumber(g.playing)],
                  ['Peak Recorded CCU', (g: (typeof comparedGames)[number]) => formatCompactNumber(g.metrics.peakCcu)],
                  ['Average CCU', (g: (typeof comparedGames)[number]) => g.metrics.avgCcu !== null ? formatCompactNumber(Math.round(g.metrics.avgCcu)) : 'Unavailable'],
                  ['24h CCU Growth', (g: (typeof comparedGames)[number]) => formatPercent(g.metrics.ccuGrowthPct24h, true)],
                  ['7d CCU Growth', (g: (typeof comparedGames)[number]) => formatPercent(g.metrics.ccuGrowthPct7d, true)],
                  ['30d CCU Growth', (g: (typeof comparedGames)[number]) => formatPercent(g.metrics.ccuGrowthPct30d, true)],
                  ['Total Visits', (g: (typeof comparedGames)[number]) => formatCompactNumber(g.visits)],
                  ['Favorites', (g: (typeof comparedGames)[number]) => formatCompactNumber(g.favorites)],
                  ['Likes', (g: (typeof comparedGames)[number]) => formatCompactNumber(g.likes)],
                  ['Like Ratio', (g: (typeof comparedGames)[number]) => formatPercent(g.metrics.likeRatio)],
                  ['Genre', (g: (typeof comparedGames)[number]) => g.genre],
                  ['Created', (g: (typeof comparedGames)[number]) => g.createdAt ? new Date(g.createdAt).toLocaleDateString() : 'Unavailable'],
                  ['Last Updated', (g: (typeof comparedGames)[number]) => g.updatedAt ? new Date(g.updatedAt).toLocaleDateString() : 'Unavailable'],
                ].map(([label, getter]) => (
                  <tr key={label as string}>
                    <td className="py-2.5 px-4 text-[var(--mt-muted)] font-medium">
                      {label as string}
                    </td>
                    {comparedGames.map((g) => (
                      <td key={g.id} className="py-2.5 px-4 font-mono-tabular">
                        {(getter as (x: (typeof comparedGames)[number]) => string)(g)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
