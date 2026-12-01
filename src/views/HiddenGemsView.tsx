import React, { useMemo, useState } from 'react';
import { Download, Gem, Sliders, Sparkles } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  buildCatalogTokenFrequency,
  buildCsv,
  DEFAULT_HIDDEN_GEM_WEIGHTS,
  formatCompactNumber,
  formatPercent,
  scoreHiddenGem,
} from '../lib/analytics';
import { GameArtwork } from '../components/GameArtwork';
import { QuickActionsMenu } from '../components/QuickActionsMenu';
import type { HiddenGemCategory, HiddenGemWeights } from '../types/mt';

const GEM_CATEGORIES: HiddenGemCategory[] = [
  'All Gems',
  'Underrated Games',
  'Rising Stars',
  'Small but Strong',
  'Breakout Potential',
  'High CCU, Low Visits',
  'Recently Discovered',
  'Returning Hits',
  'Sleeping Giants',
];

const RATIO_PRESETS: Array<{ label: string; ccu: string; visits: string }> = [
  { label: '100 : 1K (1:10)', ccu: '100', visits: '1000' },
  { label: '100 : 5K (1:50)', ccu: '100', visits: '5000' },
  { label: '3K : 600K (1:200)', ccu: '3000', visits: '600000' },
  { label: '1K : 500K (1:500)', ccu: '1000', visits: '500000' },
  { label: 'Any Ratio', ccu: '', visits: '' },
];

export const HiddenGemsView: React.FC = () => {
  const { games, preferences, theme, updateSettings, navigateTo } = useWorkspace();

  const [category, setCategory] = useState<HiddenGemCategory>('All Gems');
  const [weights, setWeights] = useState<HiddenGemWeights>(
    preferences.hiddenGemWeights ?? DEFAULT_HIDDEN_GEM_WEIGHTS
  );
  const [showConfig, setShowConfig] = useState(false);

  // Breakout CCU : Visits ratio filter (default 3,000 CCU : 600,000 Visits => max 200 visits per CCU)
  const [ratioCcu, setRatioCcu] = useState('3000');
  const [ratioVisits, setRatioVisits] = useState('600000');
  const [uniqueConceptOnly, setUniqueConceptOnly] = useState(true);

  const [minCcu, setMinCcu] = useState('100');
  const [maxCcu, setMaxCcu] = useState('');
  const [maxVisits, setMaxVisits] = useState('');
  const [minGrowth, setMinGrowth] = useState('');
  const [minLikeRatio, setMinLikeRatio] = useState('');
  const [genreFilter, setGenreFilter] = useState('All');
  const [minDays, setMinDays] = useState('0');
  const [minSnaps, setMinSnaps] = useState('0');
  const [minConfidence, setMinConfidence] = useState('40');

  const genres = useMemo(
    () => [
      'All',
      ...Array.from(new Set(games.map((g) => g.genre).filter((gn) => gn && gn !== 'All'))).sort(),
    ],
    [games]
  );

  const catalogCorpus = useMemo(() => buildCatalogTokenFrequency(games), [games]);

  const parsedRatioCcu = Number(ratioCcu);
  const parsedRatioVisits = Number(ratioVisits);
  const maxVisitsPerCcu =
    ratioCcu !== '' &&
    ratioVisits !== '' &&
    Number.isFinite(parsedRatioCcu) &&
    Number.isFinite(parsedRatioVisits) &&
    parsedRatioCcu > 0 &&
    parsedRatioVisits > 0
      ? parsedRatioVisits / parsedRatioCcu
      : null;

  const { scoredGems, ratioMatchCount, filteredOutByConceptCount } = useMemo(() => {
    const minC = minCcu !== '' ? Number(minCcu) : null;
    const maxC = maxCcu !== '' ? Number(maxCcu) : null;
    const maxV = maxVisits !== '' ? Number(maxVisits) : null;
    const minG = minGrowth !== '' ? Number(minGrowth) : null;
    const minLr = minLikeRatio !== '' ? Number(minLikeRatio) : null;
    const minD = Number(minDays) || 0;
    const minS = Number(minSnaps) || 0;
    const minConf = Number(minConfidence) || 0;

    const nowMs = Date.now();
    const baseMatches = games
      .map((g) => scoreHiddenGem(g, weights, nowMs, catalogCorpus))
      .filter((res) => {
        const g = res.game;
        if (category !== 'All Gems' && !res.categories.includes(category)) return false;
        if (minC !== null && (g.playing === null || g.playing < minC)) return false;
        if (maxC !== null && (g.playing === null || g.playing > maxC)) return false;
        if (maxV !== null && (g.visits === null || g.visits > maxV)) return false;
        if (maxVisitsPerCcu !== null) {
          if (res.visitsPerCcu === null || res.visitsPerCcu > maxVisitsPerCcu) return false;
        }
        if (minG !== null && (g.metrics.ccuGrowthPct7d === null || g.metrics.ccuGrowthPct7d < minG))
          return false;
        if (minLr !== null && (g.metrics.likeRatio === null || g.metrics.likeRatio < minLr))
          return false;
        if (genreFilter !== 'All' && g.genre !== genreFilter) return false;
        if (g.metrics.daysTracked < minD) return false;
        if (g.metrics.snapshotCount < minS) return false;
        if (res.dataConfidence < minConf) return false;
        return true;
      });

    const filtered = (
      uniqueConceptOnly ? baseMatches.filter((res) => res.isUniqueConcept) : baseMatches
    ).sort((a, b) => {
      const rankA = a.overallScore + a.originalityScore * 0.25;
      const rankB = b.overallScore + b.originalityScore * 0.25;
      if (rankB !== rankA) return rankB - rankA;
      return (a.visitsPerCcu ?? Infinity) - (b.visitsPerCcu ?? Infinity);
    });

    return {
      scoredGems: filtered,
      ratioMatchCount: baseMatches.length,
      filteredOutByConceptCount: uniqueConceptOnly ? baseMatches.length - filtered.length : 0,
    };
  }, [
    games,
    weights,
    catalogCorpus,
    category,
    minCcu,
    maxCcu,
    maxVisits,
    maxVisitsPerCcu,
    uniqueConceptOnly,
    minGrowth,
    minLikeRatio,
    genreFilter,
    minDays,
    minSnaps,
    minConfidence,
  ]);

  const exportCsv = () => {
    const csv = buildCsv(
      [
        'Universe ID',
        'Game',
        'Opportunity Score',
        'Concept Originality',
        'Unique Concept',
        'Concept Angle',
        'Data Confidence',
        'CCU',
        'Visits',
        'Visits per CCU',
        '7d Growth %',
        'Categories',
        'Evidence',
      ],
      scoredGems.map((r) => [
        r.game.universeId,
        r.game.name,
        r.overallScore,
        r.originalityScore,
        r.isUniqueConcept ? 'Yes' : 'No',
        r.conceptSummary,
        r.dataConfidence,
        r.game.playing,
        r.game.visits,
        r.visitsPerCcu ?? '',
        r.game.metrics.ccuGrowthPct7d?.toFixed(1) ?? '',
        r.categories.join(' | '),
        r.reasons.join(' '),
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mt-studio-hidden-gems.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight flex items-center gap-2">
            <Gem className="w-6 h-6 text-[var(--mt-cyan)]" />
            <span>Hidden Gems Discovery Engine</span>
          </h1>
          <p className="mt-1 text-sm text-[var(--mt-muted)]">
            Surfaces original game concepts with high active CCU relative to lifetime visits.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-purple)] whitespace-nowrap"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{showConfig ? 'Hide Scoring & Filters' : 'Configure Weights & Filters'}</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-purple)] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Breakout CCU : Visits Ratio & Concept Filter Bar */}
      <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3 text-xs">
            <div>
              <label
                htmlFor="gem-ratio-ccu"
                className="block text-[11px] text-[var(--mt-muted)] mb-1"
              >
                Ratio CCU
              </label>
              <input
                id="gem-ratio-ccu"
                type="number"
                min={1}
                value={ratioCcu}
                onChange={(e) => setRatioCcu(e.target.value)}
                placeholder="3000"
                className="w-28 h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
              />
            </div>

            <div className="h-8 flex items-center text-sm font-mono-tabular text-[var(--mt-muted)]">
              :
            </div>

            <div>
              <label
                htmlFor="gem-ratio-visits"
                className="block text-[11px] text-[var(--mt-muted)] mb-1"
              >
                Ratio Visits
              </label>
              <input
                id="gem-ratio-visits"
                type="number"
                min={1}
                value={ratioVisits}
                onChange={(e) => setRatioVisits(e.target.value)}
                placeholder="600000"
                className="w-32 h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
              />
            </div>

            <div>
              <label
                htmlFor="gem-bar-min-ccu"
                className="block text-[11px] text-[var(--mt-muted)] mb-1"
              >
                Min CCU
              </label>
              <input
                id="gem-bar-min-ccu"
                type="number"
                min={0}
                value={minCcu}
                onChange={(e) => setMinCcu(e.target.value)}
                className="w-24 h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
              />
            </div>

            <div>
              <label
                htmlFor="gem-bar-max-visits"
                className="block text-[11px] text-[var(--mt-muted)] mb-1"
              >
                Max Visits Cap
              </label>
              <input
                id="gem-bar-max-visits"
                type="number"
                min={0}
                value={maxVisits}
                onChange={(e) => setMaxVisits(e.target.value)}
                placeholder="Optional"
                className="w-32 h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
              />
            </div>

            <button
              type="button"
              onClick={() => setUniqueConceptOnly((v) => !v)}
              aria-pressed={uniqueConceptOnly}
              className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                uniqueConceptOnly
                  ? 'bg-[var(--mt-purple)]/15 border-[var(--mt-purple)] text-[var(--mt-text)]'
                  : 'bg-[var(--mt-elevated)] border-[var(--mt-border)] text-[var(--mt-muted)]'
              }`}
            >
              <Sparkles
                className={`w-3.5 h-3.5 ${
                  uniqueConceptOnly ? 'text-[var(--mt-cyan)]' : 'text-[var(--mt-muted)]'
                }`}
              />
              <span>Unique Concept Only: {uniqueConceptOnly ? 'On' : 'Off'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-[var(--mt-muted)] mr-1">Ratio Presets:</span>
            {RATIO_PRESETS.map((preset) => {
              const active = ratioCcu === preset.ccu && ratioVisits === preset.visits;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setRatioCcu(preset.ccu);
                    setRatioVisits(preset.visits);
                  }}
                  className={`px-2.5 py-1 rounded-md border font-mono-tabular transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--mt-cyan)]/15 border-[var(--mt-cyan)] text-[var(--mt-text)] font-medium'
                      : 'bg-[var(--mt-elevated)] border-[var(--mt-border)] text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--mt-border)] text-xs text-[var(--mt-muted)]">
          <span>
            {maxVisitsPerCcu !== null ? (
              <>
                Active limit:{' '}
                <strong className="text-[var(--mt-text)] font-mono-tabular">
                  Visits / CCU &le; {maxVisitsPerCcu.toLocaleString('en-US', { maximumFractionDigits: 1 })}
                </strong>{' '}
                (1 CCU per &le; {maxVisitsPerCcu.toLocaleString('en-US', { maximumFractionDigits: 1 })} lifetime visits)
              </>
            ) : (
              'Active limit: Any CCU-to-Visits ratio'
            )}
          </span>
          <span className="font-mono-tabular">
            Showing <strong className="text-[var(--mt-text)]">{scoredGems.length}</strong>{' '}
            {uniqueConceptOnly ? 'unique-concept ' : ''}gems
            {filteredOutByConceptCount > 0
              ? ` (${filteredOutByConceptCount} derivative/clone matches hidden)`
              : ''}
          </span>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
        {GEM_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              category === cat
                ? 'bg-[var(--mt-purple)] text-white'
                : 'text-[var(--mt-muted)] hover:text-[var(--mt-text)] hover:bg-[var(--mt-elevated)]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Configurable Weights & Filters */}
      {showConfig && (
        <div className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm">
                  Configurable Scoring Weights
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWeights(DEFAULT_HIDDEN_GEM_WEIGHTS)}
                    className="text-xs text-[var(--mt-muted)] hover:text-[var(--mt-text)]"
                  >
                    Reset defaults
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings(theme, { ...preferences, hiddenGemWeights: weights })
                    }
                    className="px-2.5 py-1 rounded bg-[var(--mt-purple)] text-white text-xs font-medium"
                  >
                    Save as Preset
                  </button>
                </div>
              </div>
              {(
                [
                  ['growth', 'Recent CCU Growth'],
                  ['engagement', 'Engagement & Like Ratio'],
                  ['consistency', 'Player Growth Consistency'],
                  ['ccuToVisits', 'CCU-to-Visits Relationship'],
                  ['recentActivity', 'Recent Update Activity'],
                  ['historical', 'Historical Performance'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="flex items-center gap-3 text-xs">
                  <label htmlFor={`weight-${key}`} className="w-44 text-[var(--mt-muted)]">
                    {label}
                  </label>
                  <input
                    id={`weight-${key}`}
                    type="range"
                    min={0}
                    max={60}
                    value={weights[key]}
                    onChange={(e) =>
                      setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                    }
                    className="flex-1 accent-[var(--mt-purple)]"
                  />
                  <span className="w-10 text-right font-mono-tabular">{weights[key]}%</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label htmlFor="gem-max-ccu" className="block text-[11px] text-[var(--mt-muted)] mb-1">
                  Max CCU
                </label>
                <input
                  id="gem-max-ccu"
                  type="number"
                  value={maxCcu}
                  onChange={(e) => setMaxCcu(e.target.value)}
                  placeholder="Any"
                  className="w-full h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="gem-min-growth" className="block text-[11px] text-[var(--mt-muted)] mb-1">
                  Min 7d Growth %
                </label>
                <input
                  id="gem-min-growth"
                  type="number"
                  value={minGrowth}
                  onChange={(e) => setMinGrowth(e.target.value)}
                  placeholder="Any"
                  className="w-full h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="gem-min-like" className="block text-[11px] text-[var(--mt-muted)] mb-1">
                  Min Like Ratio %
                </label>
                <input
                  id="gem-min-like"
                  type="number"
                  value={minLikeRatio}
                  onChange={(e) => setMinLikeRatio(e.target.value)}
                  placeholder="Any"
                  className="w-full h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="gem-genre" className="block text-[11px] text-[var(--mt-muted)] mb-1">
                  Genre
                </label>
                <select
                  id="gem-genre"
                  value={genreFilter}
                  onChange={(e) => setGenreFilter(e.target.value)}
                  className="w-full h-8 px-2 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)]"
                >
                  {genres.map((gn) => (
                    <option key={gn} value={gn}>
                      {gn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gem-min-days" className="block text-[11px] text-[var(--mt-muted)] mb-1">
                  Min Days Tracked
                </label>
                <input
                  id="gem-min-days"
                  type="number"
                  value={minDays}
                  onChange={(e) => setMinDays(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="gem-min-snaps" className="block text-[11px] text-[var(--mt-muted)] mb-1">
                  Min Snapshots
                </label>
                <input
                  id="gem-min-snaps"
                  type="number"
                  value={minSnaps}
                  onChange={(e) => setMinSnaps(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="gem-min-conf" className="block text-[11px] text-[var(--mt-muted)] mb-1">
                  Min Confidence %
                </label>
                <input
                  id="gem-min-conf"
                  type="number"
                  value={minConfidence}
                  onChange={(e) => setMinConfidence(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] font-mono-tabular"
                />
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[var(--mt-muted)] border-t border-[var(--mt-border)] pt-3">
            Note: Opportunity scores are weighted algorithmic interpretations of recorded snapshots, not predictions of future virality. Concept originality evaluates premise rarity, gameplay twist hooks, and clone/template patterns across the live catalog.
          </p>
        </div>
      )}

      {/* Gems list */}
      {scoredGems.length === 0 ? (
        <div className="p-10 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] text-center space-y-3">
          <p className="text-sm text-[var(--mt-muted)]">
            No indexed games currently match{' '}
            {maxVisitsPerCcu !== null
              ? `a Visits/CCU ratio <= 1 : ${maxVisitsPerCcu.toLocaleString('en-US', { maximumFractionDigits: 1 })}`
              : 'this ratio'}
            {uniqueConceptOnly ? ' with a unique concept score' : ''}.
            {ratioMatchCount > 0 && uniqueConceptOnly
              ? ` (${ratioMatchCount} ratio match${ratioMatchCount === 1 ? '' : 'es'} were hidden as derivative/template concepts.)`
              : ''}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setRatioCcu('3000');
                setRatioVisits('600000');
              }}
              className="px-3 py-1.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-[var(--mt-text)] hover:border-[var(--mt-purple)]"
            >
              Use 3K : 600K (1:200)
            </button>
            <button
              type="button"
              onClick={() => {
                setRatioCcu('1000');
                setRatioVisits('500000');
              }}
              className="px-3 py-1.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-[var(--mt-text)] hover:border-[var(--mt-purple)]"
            >
              Widen to 1K : 500K (1:500)
            </button>
            {uniqueConceptOnly && ratioMatchCount > 0 && (
              <button
                type="button"
                onClick={() => setUniqueConceptOnly(false)}
                className="px-3 py-1.5 rounded-md bg-[var(--mt-purple)]/15 border border-[var(--mt-purple)] text-[var(--mt-text)]"
              >
                Show All {ratioMatchCount} Ratio Matches
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {scoredGems.map((res) => {
            const g = res.game;
            return (
              <article
                key={g.id}
                className="p-5 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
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
                        className="w-12 h-12 rounded-xl shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="font-display font-semibold text-base text-[var(--mt-text)] group-hover:text-[var(--mt-purple)] truncate">
                          {g.name}
                        </h3>
                        <div className="text-xs text-[var(--mt-muted)] truncate">
                          {g.creatorName} · {g.genre}
                          {res.signals[0] ? ` · ${res.signals[0]}` : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-mono-tabular font-bold text-xl text-[var(--mt-cyan)]">
                          {res.overallScore}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[var(--mt-muted)]">
                          {res.dataConfidence}% confidence
                        </div>
                      </div>
                      <QuickActionsMenu game={g} compact />
                    </div>
                  </div>

                  {/* Measured performance vs ratio & originality */}
                  <div className="mt-4 grid grid-cols-5 gap-2 py-3 border-y border-[var(--mt-border)] text-xs">
                    <div>
                      <div className="text-[11px] text-[var(--mt-muted)]">CCU</div>
                      <div className="font-mono-tabular font-semibold">
                        {formatCompactNumber(g.playing)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--mt-muted)]">Visits</div>
                      <div className="font-mono-tabular font-semibold">
                        {formatCompactNumber(g.visits)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--mt-muted)]">Visits / CCU</div>
                      <div className="font-mono-tabular font-semibold text-[var(--mt-cyan)]">
                        {res.visitsPerCcu !== null ? `1 : ${res.visitsPerCcu}` : 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--mt-muted)]">Concept</div>
                      <div className="font-mono-tabular font-semibold text-[var(--mt-green)]">
                        {res.originalityScore}/100
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--mt-muted)]">
                        {g.metrics.ccuGrowthPct7d !== null ? '7d Growth' : 'Like Ratio'}
                      </div>
                      <div
                        className={`font-mono-tabular font-semibold ${
                          g.metrics.ccuGrowthPct7d !== null
                            ? (g.metrics.ccuGrowthPct7d ?? 0) >= 0
                              ? 'text-[var(--mt-green)]'
                              : 'text-[var(--mt-red)]'
                            : 'text-[var(--mt-text)]'
                        }`}
                      >
                        {g.metrics.ccuGrowthPct7d !== null
                          ? formatPercent(g.metrics.ccuGrowthPct7d, true)
                          : formatPercent(g.metrics.likeRatio)}
                      </div>
                    </div>
                  </div>

                  {/* Concept angle summary */}
                  <div className="mt-3 px-3 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs">
                    <span className="font-semibold text-[var(--mt-text)]">Concept Angle: </span>
                    <span className="text-[var(--mt-muted)]">{res.conceptSummary}</span>
                  </div>

                  {/* Evidence breakdown */}
                  <div className="mt-3">
                    <div className="text-xs font-semibold text-[var(--mt-text)] mb-1.5">
                      Why MT Studio identified this game
                    </div>
                    <ul className="space-y-1 text-xs text-[var(--mt-muted)]">
                      {res.reasons.map((reason, idx) => (
                        <li key={idx} className="leading-snug">
                          • {reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--mt-muted)] pt-2 border-t border-[var(--mt-border)]">
                  <span className="truncate">
                    Categories:{' '}
                    {res.categories.length > 0 ? res.categories.join(' · ') : 'General Index'}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigateTo('game-detail', g.universeId)}
                    className="text-[var(--mt-purple)] font-medium hover:underline whitespace-nowrap shrink-0"
                  >
                    Full research
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
