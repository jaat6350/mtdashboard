import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Columns3,
  Copy,
  Download,
  GitCompare,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  buildCsv,
  evaluateFilterGroup,
  formatCompactNumber,
  formatPercent,
  sortEnrichedGames,
} from '../lib/analytics';
import { GameArtwork } from '../components/GameArtwork';
import { QuickActionsMenu } from '../components/QuickActionsMenu';
import type {
  EnrichedGame,
  FilterCondition,
  FilterGroup,
  FilterOperator,
  MetricFieldKey,
  SavedFilterConfig,
  SortRule,
} from '../types/mt';

const METRIC_CATEGORIES: Array<{
  category: string;
  fields: Array<{ key: MetricFieldKey; label: string; kind: 'number' | 'text' | 'date' }>;
}> = [
  {
    category: 'Concurrent Players (CCU)',
    fields: [
      { key: 'playing', label: 'Current CCU', kind: 'number' },
      { key: 'peakCcu', label: 'Peak Recorded CCU', kind: 'number' },
      { key: 'avgCcu', label: 'Average Recorded CCU', kind: 'number' },
      { key: 'minCcu', label: 'Minimum Recorded CCU', kind: 'number' },
      { key: 'ccuChange24h', label: '24h CCU Change (Abs)', kind: 'number' },
      { key: 'ccuGrowthPct24h', label: '24h CCU Growth (%)', kind: 'number' },
      { key: 'ccuGrowthPct7d', label: '7d CCU Growth (%)', kind: 'number' },
      { key: 'ccuGrowthPct30d', label: '30d CCU Growth (%)', kind: 'number' },
    ],
  },
  {
    category: 'Visits',
    fields: [
      { key: 'visits', label: 'Total Visits', kind: 'number' },
      { key: 'visitToCcuRatio', label: 'Visits-to-CCU Ratio', kind: 'number' },
      { key: 'estimatedDailyVisitGrowth', label: 'Est. Daily Visit Growth', kind: 'number' },
      { key: 'estimatedWeeklyVisitGrowth', label: 'Est. Weekly Visit Growth', kind: 'number' },
    ],
  },
  {
    category: 'Engagement',
    fields: [
      { key: 'favorites', label: 'Favorites', kind: 'number' },
      { key: 'likes', label: 'Likes', kind: 'number' },
      { key: 'likeRatio', label: 'Like Ratio (%)', kind: 'number' },
      { key: 'favoritesToVisitsRatio', label: 'Favorites-to-Visits (%)', kind: 'number' },
    ],
  },
  {
    category: 'Historical & Growth',
    fields: [
      { key: 'growthConsistency', label: 'Growth Consistency (%)', kind: 'number' },
      { key: 'ccuVolatility', label: 'CCU Volatility (%)', kind: 'number' },
      { key: 'daysTracked', label: 'Days Tracked', kind: 'number' },
      { key: 'positiveGrowthPeriods', label: 'Positive Growth Periods', kind: 'number' },
      { key: 'negativeGrowthPeriods', label: 'Negative Growth Periods', kind: 'number' },
    ],
  },
  {
    category: 'Game Metadata',
    fields: [
      { key: 'genre', label: 'Genre', kind: 'text' },
      { key: 'creatorName', label: 'Creator Name', kind: 'text' },
      { key: 'creatorType', label: 'Creator Type (User/Group)', kind: 'text' },
      { key: 'name', label: 'Game Name Keywords', kind: 'text' },
      { key: 'description', label: 'Description Keywords', kind: 'text' },
      { key: 'maxPlayers', label: 'Max Players / Server', kind: 'number' },
    ],
  },
];

const OPERATORS: Array<{ value: FilterOperator; label: string }> = [
  { value: 'gt', label: 'Greater than (>)' },
  { value: 'gte', label: 'Greater or equal (>=)' },
  { value: 'lt', label: 'Less than (<)' },
  { value: 'lte', label: 'Less or equal (<=)' },
  { value: 'eq', label: 'Equals (=)' },
  { value: 'neq', label: 'Does not equal (!=)' },
  { value: 'between', label: 'Between' },
  { value: 'not_between', label: 'Not between' },
  { value: 'contains', label: 'Contains' },
  { value: 'not_contains', label: 'Does not contain' },
  { value: 'is_available', label: 'Is available' },
  { value: 'is_unavailable', label: 'Is unavailable' },
];

interface TableColumnDef {
  key: string;
  label: string;
  align?: 'left' | 'right';
}

const ALL_COLUMNS: TableColumnDef[] = [
  { key: 'name', label: 'Game', align: 'left' },
  { key: 'creatorName', label: 'Creator', align: 'left' },
  { key: 'playing', label: 'CCU', align: 'right' },
  { key: 'ccuGrowthPct24h', label: '24h CCU Δ', align: 'right' },
  { key: 'ccuGrowthPct7d', label: '7d CCU Δ', align: 'right' },
  { key: 'visits', label: 'Visits', align: 'right' },
  { key: 'favorites', label: 'Favorites', align: 'right' },
  { key: 'likes', label: 'Likes', align: 'right' },
  { key: 'likeRatio', label: 'Like Ratio', align: 'right' },
  { key: 'genre', label: 'Genre', align: 'left' },
  { key: 'peakCcu', label: 'Peak CCU', align: 'right' },
  { key: 'daysTracked', label: 'Tracked', align: 'right' },
  { key: 'updatedAt', label: 'Updated', align: 'right' },
];

const DEFAULT_FILTER: FilterGroup = {
  id: 'root',
  type: 'group',
  logic: 'AND',
  children: [
    { id: 'c-init-1', type: 'condition', field: 'playing', operator: 'gte', value: '500' },
  ],
};

function countActiveConditions(group: FilterGroup): number {
  return group.children.reduce(
    (acc, child) => acc + (child.type === 'group' ? countActiveConditions(child) : 1),
    0
  );
}

let nextNodeSeq = 1;

function makeCondition(): FilterCondition {
  return {
    id: `c-${Date.now()}-${nextNodeSeq++}`,
    type: 'condition',
    field: 'playing',
    operator: 'gt',
    value: '1000',
  };
}

function makeSubGroup(): FilterGroup {
  return {
    id: `g-${Date.now()}-${nextNodeSeq++}`,
    type: 'group',
    logic: 'AND',
    children: [makeCondition()],
  };
}

export const AnalyzeView: React.FC = () => {
  const {
    games,
    savedFilters,
    user,
    saveFilter,
    deleteFilter,
    navigateTo,
    toggleWatchlist,
    setCompareGameIds,
    apiQueryAnalyze,
  } = useWorkspace();

  const [filterTree, setFilterTree] = useState<FilterGroup>(DEFAULT_FILTER);
  const [sortRules, setSortRules] = useState<SortRule[]>([
    { field: 'playing', direction: 'desc' },
  ]);
  const [visibleColKeys, setVisibleColKeys] = useState<string[]>([
    'name',
    'creatorName',
    'playing',
    'ccuGrowthPct24h',
    'ccuGrowthPct7d',
    'visits',
    'favorites',
    'likeRatio',
    'genre',
    'peakCcu',
    'daysTracked',
  ]);
  const [pinnedFirstCol, setPinnedFirstCol] = useState(true);
  const [dense, setDense] = useState(true);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [saveName, setSaveName] = useState('');
  const [saveDesc, setSaveDesc] = useState('');
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [serverResult, setServerResult] = useState<{
    totalMatches: number;
    items: EnrichedGame[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (user?.mode === 'authenticated') {
      apiQueryAnalyze(filterTree, sortRules, 1, 200)
        .then((res) => {
          if (active && res) setServerResult(res);
        })
        .catch(() => {
          if (active) setServerResult(null);
        });
    } else {
      setServerResult((prev) => (prev === null ? prev : null));
    }
    return () => {
      active = false;
    };
  }, [filterTree, sortRules, user?.mode, apiQueryAnalyze]);

  const results = useMemo(() => {
    if (serverResult) return serverResult.items;
    const filtered = games.filter((g) => evaluateFilterGroup(g, filterTree));
    return sortEnrichedGames(filtered, sortRules);
  }, [serverResult, games, filterTree, sortRules]);

  const activeConditionCount = countActiveConditions(filterTree);

  const updateGroupById = (
    node: FilterGroup,
    targetId: string,
    updater: (g: FilterGroup) => FilterGroup
  ): FilterGroup => {
    if (node.id === targetId) return updater(node);
    return {
      ...node,
      children: node.children.map((ch) =>
        ch.type === 'group' ? updateGroupById(ch, targetId, updater) : ch
      ),
    };
  };

  const updateConditionById = (
    node: FilterGroup,
    targetId: string,
    updater: (c: FilterCondition) => FilterCondition
  ): FilterGroup => ({
    ...node,
    children: node.children.map((ch) => {
      if (ch.type === 'group') return updateConditionById(ch, targetId, updater);
      return ch.id === targetId ? updater(ch) : ch;
    }),
  });

  const removeNodeById = (node: FilterGroup, targetId: string): FilterGroup => ({
    ...node,
    children: node.children
      .filter((ch) => ch.id !== targetId)
      .map((ch) => (ch.type === 'group' ? removeNodeById(ch, targetId) : ch)),
  });

  const applySavedPreset = (sf: SavedFilterConfig) => {
    setFilterTree(sf.filterConfiguration);
    setSortRules(sf.sortConfiguration);
    if (sf.visibleColumns?.length) setVisibleColKeys(sf.visibleColumns);
    setSaveName(sf.name);
    setSaveDesc(sf.description ?? '');
    setEditingId(sf.id);
  };

  const handleSaveAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveName.trim()) return;
    await saveFilter({
      id: editingId,
      name: saveName.trim(),
      description: saveDesc.trim() || undefined,
      filterConfiguration: filterTree,
      sortConfiguration: sortRules,
      visibleColumns: visibleColKeys,
    });
    setShowSaveForm(false);
  };

  const toggleColumn = (key: string) => {
    setVisibleColKeys((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key]
    );
  };

  const moveColumn = (key: string, dir: -1 | 1) => {
    setVisibleColKeys((prev) => {
      const idx = prev.indexOf(key);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const exportCsv = () => {
    const cols = visibleColKeys.map((k) => ALL_COLUMNS.find((c) => c.key === k)?.label ?? k);
    const rows = results.map((g) =>
      visibleColKeys.map((k) => {
        switch (k) {
          case 'name':
            return g.name;
          case 'creatorName':
            return g.creatorName;
          case 'playing':
            return g.playing;
          case 'ccuGrowthPct24h':
            return g.metrics.ccuGrowthPct24h?.toFixed(1) ?? '';
          case 'ccuGrowthPct7d':
            return g.metrics.ccuGrowthPct7d?.toFixed(1) ?? '';
          case 'visits':
            return g.visits;
          case 'favorites':
            return g.favorites;
          case 'likes':
            return g.likes;
          case 'likeRatio':
            return g.metrics.likeRatio?.toFixed(1) ?? '';
          case 'genre':
            return g.genre;
          case 'peakCcu':
            return g.metrics.peakCcu;
          case 'daysTracked':
            return g.metrics.daysTracked;
          case 'updatedAt':
            return g.updatedAt ?? '';
          default:
            return '';
        }
      })
    );
    const csv = buildCsv(cols, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mt-studio-analyze-results.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderGroup = (group: FilterGroup, isRoot = false) => (
    <div
      key={group.id}
      className={`rounded-xl border border-[var(--mt-border)] p-3.5 space-y-3 ${
        isRoot ? 'bg-[var(--mt-card)]' : 'bg-[var(--mt-elevated)]/60'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] p-0.5">
            {(['AND', 'OR'] as const).map((logic) => (
              <button
                key={logic}
                type="button"
                onClick={() =>
                  setFilterTree((prev) =>
                    updateGroupById(prev, group.id, (g) => ({ ...g, logic }))
                  )
                }
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  group.logic === logic
                    ? 'bg-[var(--mt-purple)] text-white'
                    : 'text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
                }`}
              >
                {logic}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setFilterTree((prev) =>
                updateGroupById(prev, group.id, (g) => ({ ...g, negate: !g.negate }))
              )
            }
            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
              group.negate
                ? 'border-[var(--mt-red)] text-[var(--mt-red)] bg-[var(--mt-red)]/10'
                : 'border-[var(--mt-border)] text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
            }`}
          >
            {group.negate ? 'Exclude Group (NOT)' : 'Include Group'}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setFilterTree((prev) =>
                updateGroupById(prev, group.id, (g) => ({
                  ...g,
                  children: [...g.children, makeCondition()],
                }))
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-purple)] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Condition</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setFilterTree((prev) =>
                updateGroupById(prev, group.id, (g) => ({
                  ...g,
                  children: [...g.children, makeSubGroup()],
                }))
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-cyan)] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Group</span>
          </button>
          {!isRoot && (
            <button
              type="button"
              onClick={() => setFilterTree((prev) => removeNodeById(prev, group.id))}
              aria-label="Remove group"
              className="p-1.5 rounded-md text-[var(--mt-muted)] hover:text-[var(--mt-red)]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {group.children.length === 0 ? (
        <div className="text-xs text-[var(--mt-muted)] py-2">
          No conditions in this group. All indexed games match.
        </div>
      ) : (
        <div className="space-y-2">
          {group.children.map((child) => {
            if (child.type === 'group') return renderGroup(child, false);

            const needsNoValue =
              child.operator === 'is_available' || child.operator === 'is_unavailable';
            const needsRange =
              child.operator === 'between' || child.operator === 'not_between';

            return (
              <div
                key={child.id}
                className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-[var(--mt-bg)] border border-[var(--mt-border)]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setFilterTree((prev) =>
                      updateConditionById(prev, child.id, (c) => ({
                        ...c,
                        negate: !c.negate,
                      }))
                    )
                  }
                  className={`px-2 py-1 rounded text-[11px] font-medium border ${
                    child.negate
                      ? 'border-[var(--mt-red)] text-[var(--mt-red)] bg-[var(--mt-red)]/10'
                      : 'border-[var(--mt-border)] text-[var(--mt-muted)]'
                  }`}
                >
                  {child.negate ? 'NOT' : 'IF'}
                </button>

                <select
                  aria-label="Metric field"
                  value={child.field}
                  onChange={(e) =>
                    setFilterTree((prev) =>
                      updateConditionById(prev, child.id, (c) => ({
                        ...c,
                        field: e.target.value as MetricFieldKey,
                      }))
                    )
                  }
                  className="h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs text-[var(--mt-text)]"
                >
                  {METRIC_CATEGORIES.map((cat) => (
                    <optgroup key={cat.category} label={cat.category}>
                      {cat.fields.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <select
                  aria-label="Operator"
                  value={child.operator}
                  onChange={(e) =>
                    setFilterTree((prev) =>
                      updateConditionById(prev, child.id, (c) => ({
                        ...c,
                        operator: e.target.value as FilterOperator,
                      }))
                    )
                  }
                  className="h-8 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs text-[var(--mt-text)]"
                >
                  {OPERATORS.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>

                {!needsNoValue && (
                  <input
                    aria-label="Filter value"
                    type="text"
                    value={child.value}
                    onChange={(e) =>
                      setFilterTree((prev) =>
                        updateConditionById(prev, child.id, (c) => ({
                          ...c,
                          value: e.target.value,
                        }))
                      )
                    }
                    placeholder="Value..."
                    className="h-8 w-28 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-mono-tabular text-[var(--mt-text)]"
                  />
                )}

                {needsRange && (
                  <input
                    aria-label="Range upper bound"
                    type="text"
                    value={child.valueTo ?? ''}
                    onChange={(e) =>
                      setFilterTree((prev) =>
                        updateConditionById(prev, child.id, (c) => ({
                          ...c,
                          valueTo: e.target.value,
                        }))
                      )
                    }
                    placeholder="To..."
                    className="h-8 w-24 px-2.5 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-mono-tabular text-[var(--mt-text)]"
                  />
                )}

                <button
                  type="button"
                  onClick={() => setFilterTree((prev) => removeNodeById(prev, child.id))}
                  aria-label="Remove condition"
                  className="ml-auto p-1.5 rounded-md text-[var(--mt-muted)] hover:text-[var(--mt-red)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl tracking-tight">
            Analyze — Custom Intelligence Builder
          </h1>
          <p className="mt-1 text-sm text-[var(--mt-muted)]">
            Construct compound AND/OR metric queries across concurrent players, visits, engagement, and historical growth.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditingId(undefined);
              setSaveName('');
              setSaveDesc('');
              setShowSaveForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--mt-purple)] text-white text-xs font-medium hover:opacity-90 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Analysis</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFilterTree({ id: 'root', type: 'group', logic: 'AND', children: [] });
              setEditingId(undefined);
            }}
            className="px-3 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-purple)] whitespace-nowrap"
          >
            Reset Query
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:border-[var(--mt-purple)] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Save modal inline form */}
      {showSaveForm && (
        <form
          onSubmit={handleSaveAnalysis}
          className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-purple)]/60 flex flex-col sm:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <label htmlFor="save-analysis-name" className="block text-xs font-medium mb-1">
              Analysis Name
            </label>
            <input
              id="save-analysis-name"
              required
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="e.g., High CCU Breakout Candidates"
              className="w-full h-9 px-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs text-[var(--mt-text)]"
            />
          </div>
          <div className="flex-1 w-full">
            <label htmlFor="save-analysis-desc" className="block text-xs font-medium mb-1">
              Description (optional)
            </label>
            <input
              id="save-analysis-desc"
              type="text"
              value={saveDesc}
              onChange={(e) => setSaveDesc(e.target.value)}
              placeholder="Criteria summary..."
              className="w-full h-9 px-3 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs text-[var(--mt-text)]"
            />
          </div>
          <button
            type="submit"
            className="px-4 h-9 rounded-lg bg-[var(--mt-purple)] text-white text-xs font-medium whitespace-nowrap"
          >
            {editingId ? 'Update Saved' : 'Save Preset'}
          </button>
        </form>
      )}

      {/* Main layout: Saved Analyses + Visual Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Saved Analyses rail */}
        <aside className="lg:col-span-3 p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-sm">Saved Analyses</h2>
            <span className="text-xs font-mono-tabular text-[var(--mt-muted)]">
              {savedFilters.length}
            </span>
          </div>
          <div className="space-y-2 max-h-72 lg:max-h-[420px] overflow-y-auto pr-1">
            {savedFilters.map((sf) => (
              <div
                key={sf.id}
                className={`p-2.5 rounded-lg border transition-colors ${
                  editingId === sf.id
                    ? 'bg-[var(--mt-elevated)] border-[var(--mt-purple)]'
                    : 'bg-[var(--mt-bg)] border-[var(--mt-border)] hover:border-[var(--mt-muted)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => applySavedPreset(sf)}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-xs font-semibold text-[var(--mt-text)] truncate">
                      {sf.name}
                    </div>
                    {sf.description && (
                      <div className="mt-0.5 text-[11px] text-[var(--mt-muted)] line-clamp-2">
                        {sf.description}
                      </div>
                    )}
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      title={`Duplicate ${sf.name}`}
                      aria-label={`Duplicate ${sf.name}`}
                      onClick={() =>
                        saveFilter({
                          name: `${sf.name} (Copy)`,
                          description: sf.description ?? undefined,
                          filterConfiguration: sf.filterConfiguration,
                          sortConfiguration: sf.sortConfiguration,
                        })
                      }
                      className="p-1 text-[var(--mt-muted)] hover:text-[var(--mt-text)]"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title={`Delete ${sf.name}`}
                      aria-label={`Delete ${sf.name}`}
                      onClick={() => deleteFilter(sf.id)}
                      className="p-1 text-[var(--mt-muted)] hover:text-[var(--mt-red)]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Visual Query Builder & Multi-Sort */}
        <div className="lg:col-span-9 space-y-4">
          {renderGroup(filterTree, true)}

          {/* Multi-Rule Sorting */}
          <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--mt-text)]">
                Multi-Rule Sorting Priority
              </span>
              <button
                type="button"
                onClick={() =>
                  setSortRules((prev) => [
                    ...prev,
                    { field: 'likeRatio', direction: 'desc' },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs text-[var(--mt-text)] hover:border-[var(--mt-purple)]"
              >
                <Plus className="w-3 h-3" />
                <span>Add Sort Rule</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {sortRules.map((rule, idx) => (
                <div
                  key={`${rule.field}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-xs"
                >
                  <span className="text-[var(--mt-muted)] font-mono-tabular">#{idx + 1}</span>
                  <select
                    aria-label={`Sort field ${idx + 1}`}
                    value={rule.field}
                    onChange={(e) =>
                      setSortRules((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, field: e.target.value as MetricFieldKey } : r
                        )
                      )
                    }
                    className="bg-transparent text-[var(--mt-text)] focus:outline-none"
                  >
                    {METRIC_CATEGORIES.flatMap((c) => c.fields).map((f) => (
                      <option key={f.key} value={f.key} className="bg-[var(--mt-card)]">
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setSortRules((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? { ...r, direction: r.direction === 'desc' ? 'asc' : 'desc' }
                            : r
                        )
                      )
                    }
                    className="px-1.5 py-0.5 rounded bg-[var(--mt-card)] text-[var(--mt-cyan)] font-mono-tabular"
                  >
                    {rule.direction.toUpperCase()}
                  </button>
                  {sortRules.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove sort rule ${idx + 1}`}
                      onClick={() => setSortRules((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[var(--mt-muted)] hover:text-[var(--mt-red)]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Results Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] text-xs">
        <div className="flex flex-wrap items-center gap-3 font-mono-tabular">
          <span className="font-semibold text-[var(--mt-text)]">
            {results.length} matching games
          </span>
          <span className="text-[var(--mt-muted)]">·</span>
          <span className="text-[var(--mt-muted)]">{games.length} indexed</span>
          <span className="text-[var(--mt-muted)]">·</span>
          <span className="text-[var(--mt-purple)]">{activeConditionCount} active conditions</span>
          {selectedIds.length > 0 && (
            <>
              <span className="text-[var(--mt-muted)]">·</span>
              <button
                type="button"
                onClick={() => {
                  setCompareGameIds(selectedIds.slice(0, 5));
                  navigateTo('compare');
                }}
                className="inline-flex items-center gap-1 text-[var(--mt-cyan)] hover:underline"
              >
                <GitCompare className="w-3.5 h-3.5" />
                Compare selected ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={async () => {
                  for (const id of selectedIds) await toggleWatchlist(id);
                  setSelectedIds([]);
                }}
                className="inline-flex items-center gap-1 text-[var(--mt-purple)] hover:underline"
              >
                <Bookmark className="w-3.5 h-3.5" />
                Toggle Watchlist
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setPinnedFirstCol((v) => !v)}
            className={`px-2.5 py-1.5 rounded-md border ${
              pinnedFirstCol
                ? 'border-[var(--mt-purple)] text-[var(--mt-text)]'
                : 'border-[var(--mt-border)] text-[var(--mt-muted)]'
            }`}
          >
            {pinnedFirstCol ? 'Game Column Pinned' : 'Unpin Game Column'}
          </button>
          <button
            type="button"
            onClick={() => setDense((v) => !v)}
            className="px-2.5 py-1.5 rounded-md border border-[var(--mt-border)] text-[var(--mt-text)]"
          >
            Density: {dense ? 'Compact' : 'Comfortable'}
          </button>
          <button
            type="button"
            onClick={() => setColMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--mt-border)] text-[var(--mt-text)]"
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Columns ({visibleColKeys.length})</span>
          </button>

          {colMenuOpen && (
            <div className="absolute right-0 top-10 w-64 p-3 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-xl z-40 space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--mt-muted)] mb-1">
                Show &amp; Reorder Columns
              </div>
              {ALL_COLUMNS.map((col) => {
                const active = visibleColKeys.includes(col.key);
                return (
                  <div key={col.key} className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleColumn(col.key)}
                      />
                      <span>{col.label}</span>
                    </label>
                    {active && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveColumn(col.key, -1)}
                          aria-label={`Move ${col.label} up`}
                          className="p-0.5 text-[var(--mt-muted)] hover:text-[var(--mt-text)]"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveColumn(col.key, 1)}
                          aria-label={`Move ${col.label} down`}
                          className="p-0.5 text-[var(--mt-muted)] hover:text-[var(--mt-text)]"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Live Results Table */}
      <div className="rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--mt-border)] text-[var(--mt-muted)]">
              <th className="py-2.5 px-3 w-8">
                <input
                  type="checkbox"
                  aria-label="Select all visible games"
                  checked={results.length > 0 && selectedIds.length === results.length}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? results.map((r) => r.id) : [])
                  }
                />
              </th>
              {visibleColKeys.map((key, idx) => {
                const col = ALL_COLUMNS.find((c) => c.key === key);
                if (!col) return null;
                return (
                  <th
                    key={key}
                    className={`py-2.5 px-3 font-medium whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${
                      pinnedFirstCol && idx === 0
                        ? 'sticky left-0 bg-[var(--mt-card)] z-10'
                        : ''
                    }`}
                  >
                    {col.label}
                  </th>
                );
              })}
              <th className="py-2.5 px-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--mt-border)]">
            {results.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleColKeys.length + 2}
                  className="py-10 text-center text-[var(--mt-muted)]"
                >
                  No indexed experiences match this query configuration.
                </td>
              </tr>
            ) : (
              results.map((g) => (
                <tr key={g.id} className="hover:bg-[var(--mt-elevated)]/60 transition-colors">
                  <td className={`${dense ? 'py-2' : 'py-3'} px-3`}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${g.name}`}
                      checked={selectedIds.includes(g.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          e.target.checked
                            ? [...prev, g.id]
                            : prev.filter((id) => id !== g.id)
                        )
                      }
                    />
                  </td>
                  {visibleColKeys.map((key, idx) => {
                    const stickyCls =
                      pinnedFirstCol && idx === 0
                        ? 'sticky left-0 bg-[var(--mt-card)] z-10'
                        : '';
                    const pad = dense ? 'py-2' : 'py-3';
                    switch (key) {
                      case 'name':
                        return (
                          <td key={key} className={`${pad} px-3 ${stickyCls}`}>
                            <button
                              type="button"
                              onClick={() => navigateTo('game-detail', g.universeId)}
                              className="flex items-center gap-2 text-left hover:text-[var(--mt-purple)]"
                            >
                              <GameArtwork
                                name={g.name}
                                genre={g.genre}
                                universeId={g.universeId}
                                iconUrl={g.iconUrl}
                                className="w-6 h-6 rounded shrink-0"
                              />
                              <span className="font-medium text-[var(--mt-text)] whitespace-nowrap">
                                {g.name}
                              </span>
                            </button>
                          </td>
                        );
                      case 'creatorName':
                        return (
                          <td key={key} className={`${pad} px-3 text-[var(--mt-muted)] whitespace-nowrap ${stickyCls}`}>
                            {g.creatorName}
                          </td>
                        );
                      case 'playing':
                        return (
                          <td key={key} className={`${pad} px-3 text-right font-mono-tabular font-medium ${stickyCls}`}>
                            {formatCompactNumber(g.playing)}
                          </td>
                        );
                      case 'ccuGrowthPct24h':
                        return (
                          <td
                            key={key}
                            className={`${pad} px-3 text-right font-mono-tabular ${
                              g.metrics.ccuGrowthPct24h === null
                                ? 'text-[var(--mt-muted)]'
                                : g.metrics.ccuGrowthPct24h >= 0
                                ? 'text-[var(--mt-green)]'
                                : 'text-[var(--mt-red)]'
                            } ${stickyCls}`}
                          >
                            {formatPercent(g.metrics.ccuGrowthPct24h, true)}
                          </td>
                        );
                      case 'ccuGrowthPct7d':
                        return (
                          <td
                            key={key}
                            className={`${pad} px-3 text-right font-mono-tabular ${
                              g.metrics.ccuGrowthPct7d === null
                                ? 'text-[var(--mt-muted)]'
                                : g.metrics.ccuGrowthPct7d >= 0
                                ? 'text-[var(--mt-green)]'
                                : 'text-[var(--mt-red)]'
                            } ${stickyCls}`}
                          >
                            {formatPercent(g.metrics.ccuGrowthPct7d, true)}
                          </td>
                        );
                      case 'visits':
                        return (
                          <td key={key} className={`${pad} px-3 text-right font-mono-tabular ${stickyCls}`}>
                            {formatCompactNumber(g.visits)}
                          </td>
                        );
                      case 'favorites':
                        return (
                          <td key={key} className={`${pad} px-3 text-right font-mono-tabular ${stickyCls}`}>
                            {formatCompactNumber(g.favorites)}
                          </td>
                        );
                      case 'likes':
                        return (
                          <td key={key} className={`${pad} px-3 text-right font-mono-tabular ${stickyCls}`}>
                            {formatCompactNumber(g.likes)}
                          </td>
                        );
                      case 'likeRatio':
                        return (
                          <td key={key} className={`${pad} px-3 text-right font-mono-tabular ${stickyCls}`}>
                            {formatPercent(g.metrics.likeRatio)}
                          </td>
                        );
                      case 'genre':
                        return (
                          <td key={key} className={`${pad} px-3 text-[var(--mt-muted)] whitespace-nowrap ${stickyCls}`}>
                            {g.genre}
                          </td>
                        );
                      case 'peakCcu':
                        return (
                          <td key={key} className={`${pad} px-3 text-right font-mono-tabular ${stickyCls}`}>
                            {formatCompactNumber(g.metrics.peakCcu)}
                          </td>
                        );
                      case 'daysTracked':
                        return (
                          <td key={key} className={`${pad} px-3 text-right font-mono-tabular text-[var(--mt-muted)] ${stickyCls}`}>
                            {g.metrics.daysTracked}d
                          </td>
                        );
                      case 'updatedAt':
                        return (
                          <td key={key} className={`${pad} px-3 text-right font-mono-tabular text-[var(--mt-muted)] ${stickyCls}`}>
                            {g.updatedAt ? new Date(g.updatedAt).toLocaleDateString() : 'Unavailable'}
                          </td>
                        );
                      default:
                        return <td key={key} />;
                    }
                  })}
                  <td className={`${dense ? 'py-2' : 'py-3'} px-3 text-right`}>
                    <QuickActionsMenu game={g} compact />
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
