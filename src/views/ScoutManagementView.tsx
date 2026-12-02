import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bookmark,
  Check,
  Copy,
  Edit2,
  Eye,
  EyeOff,
  FolderPlus,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ScoutAccount, ScoutActivity } from '../types/mt';

export const ScoutManagementView: React.FC = () => {
  const {
    scoutUser,
    isLeadScout,
    scouts,
    scoutActivities,
    scoutLoading,
    fetchScouts,
    createScout,
    updateScout,
    deleteScout,
    fetchScoutActivities,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<'roster' | 'activities'>('roster');
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [revealedPasswords, setRevealedPasswords] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // New scout modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createUsername, setCreateUsername] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createDisplayName, setCreateDisplayName] = useState('');
  const [createRole, setCreateRole] = useState<ScoutAccount['role']>('scout');
  const [createNotes, setCreateNotes] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSubmitting, setCreateSubmitting] = useState(false);

  // Edit scout modal
  const [editingScout, setEditingScout] = useState<ScoutAccount | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<ScoutAccount['role']>('scout');
  const [editStatus, setEditStatus] = useState<'active' | 'suspended'>('active');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Surveillance activity filter
  const [activityScoutFilter, setActivityScoutFilter] = useState('all');
  const [activityTypeFilter, setActivityTypeFilter] = useState('all');
  const [refreshingActivities, setRefreshingActivities] = useState(false);

  useEffect(() => {
    if (isLeadScout) {
      void fetchScouts();
      void fetchScoutActivities();
    }
  }, [isLeadScout, fetchScouts, fetchScoutActivities]);

  const togglePasswordReveal = (id: number) => {
    setRevealedPasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyPassword = (id: number, pass: string) => {
    navigator.clipboard?.writeText(pass);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenCreate = () => {
    setCreateUsername('');
    setCreatePassword('');
    setCreateDisplayName('');
    setCreateRole('scout');
    setCreateNotes('');
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    if (!createUsername.trim()) {
      setCreateError('Username is required.');
      return;
    }
    if (createUsername.trim().length < 3) {
      setCreateError('Username must be at least 3 characters.');
      return;
    }
    if (!createPassword.trim()) {
      setCreateError('Password is required.');
      return;
    }
    if (createPassword.trim().length < 4) {
      setCreateError('Password must be at least 4 characters.');
      return;
    }

    setCreateSubmitting(true);
    try {
      const res = await createScout({
        username: createUsername.trim(),
        password: createPassword.trim(),
        displayName: createDisplayName.trim() || createUsername.trim(),
        role: createRole,
        notes: createNotes.trim() || undefined,
      });

      if (!res.success) {
        setCreateError(res.error || 'Failed to create scout.');
        return;
      }

      setIsCreateOpen(false);
      void fetchScouts();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Error creating scout.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleOpenEdit = (scout: ScoutAccount) => {
    setEditingScout(scout);
    setEditUsername(scout.username);
    setEditPassword(scout.password);
    setEditDisplayName(scout.displayName);
    setEditRole(scout.role);
    setEditStatus(scout.status);
    setEditNotes(scout.notes || '');
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingScout) return;
    setEditError(null);

    if (!editUsername.trim()) {
      setEditError('Username cannot be empty.');
      return;
    }
    if (!editPassword.trim()) {
      setEditError('Password cannot be empty.');
      return;
    }

    setEditSubmitting(true);
    try {
      const res = await updateScout(editingScout.id, {
        username: editUsername.trim(),
        password: editPassword.trim(),
        displayName: editDisplayName.trim(),
        role: editRole,
        status: editStatus,
        notes: editNotes.trim(),
      });

      if (!res.success) {
        setEditError(res.error || 'Failed to update scout.');
        return;
      }

      setEditingScout(null);
      void fetchScouts();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Error updating scout.');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDeleteScout = async (scout: ScoutAccount) => {
    if (scout.isMaster || scout.username.toLowerCase() === 'youroyyy') {
      alert('The master Lead Scout account (Youroyyy) cannot be deleted.');
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to permanently delete scout "${scout.username}" (${scout.displayName})? This cannot be undone.`
    );
    if (!confirmed) return;

    const res = await deleteScout(scout.id);
    if (!res.success) {
      alert(res.error || 'Failed to delete scout.');
    }
  };

  const handleRefreshActivities = async () => {
    setRefreshingActivities(true);
    try {
      await fetchScoutActivities({
        username: activityScoutFilter !== 'all' ? activityScoutFilter : undefined,
        actionType: activityTypeFilter !== 'all' ? activityTypeFilter : undefined,
      });
    } finally {
      setRefreshingActivities(false);
    }
  };

  const filteredScouts = useMemo(() => {
    return scouts.filter((s) => {
      const matchesSearch =
        s.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.displayName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (s.notes && s.notes.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchesRole = roleFilter === 'all' || s.role === roleFilter;

      return matchesSearch && matchesRole;
    });
  }, [scouts, searchTerm, roleFilter]);

  const filteredActivities = useMemo(() => {
    return scoutActivities.filter((a) => {
      const matchesScout =
        activityScoutFilter === 'all' ||
        a.username.toLowerCase() === activityScoutFilter.toLowerCase();
      const matchesType =
        activityTypeFilter === 'all' || a.actionType === activityTypeFilter;
      return matchesScout && matchesType;
    });
  }, [scoutActivities, activityScoutFilter, activityTypeFilter]);

  if (!isLeadScout) {
    return (
      <div className="p-8 rounded-2xl bg-[var(--mt-card)] border border-[var(--mt-border)] text-center max-w-lg mx-auto mt-12 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-[var(--mt-red)]/10 text-[var(--mt-red)] flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="font-display font-bold text-xl text-[var(--mt-text)]">
          Restricted Security Level
        </h2>
        <p className="mt-2 text-sm text-[var(--mt-muted)] leading-relaxed">
          The Scout Operations Hub and Activity Surveillance center are exclusively accessible to Master Lead Scout (<span className="font-semibold text-[var(--mt-text)]">Youroyyy</span>).
        </p>
      </div>
    );
  }

  const activeScoutsCount = scouts.filter((s) => s.status === 'active').length;

  return (
    <div className="space-y-6">
      {/* Top Banner and Summary Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--mt-purple)]/10 text-[var(--mt-purple)] flex items-center justify-center font-bold">
              <Shield className="w-4 h-4" />
            </div>
            <h1 className="font-display font-bold text-2xl text-[var(--mt-text)]">
              Scout Operations &amp; Intelligence Hub
            </h1>
            <span className="px-2 py-0.5 rounded-md bg-[var(--mt-purple)] text-white text-[11px] font-semibold tracking-wide uppercase">
              Master Level
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[var(--mt-muted)] leading-relaxed">
            Lead Scout: <span className="font-semibold text-[var(--mt-text)]">Youroyyy</span>. Provision scout access, view &amp; modify security passwords, and inspect live scout surveillance activity logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 rounded-xl bg-[var(--mt-purple)] text-white text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Provision New Scout</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="flex items-center justify-between text-xs text-[var(--mt-muted)]">
            <span>Total Scouts</span>
            <Users className="w-4 h-4 text-[var(--mt-purple)]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-[var(--mt-text)]">
            {scouts.length}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--mt-muted)]">Indexed accounts</div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="flex items-center justify-between text-xs text-[var(--mt-muted)]">
            <span>Active Scouts</span>
            <UserCheck className="w-4 h-4 text-[var(--mt-green)]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-[var(--mt-green)]">
            {activeScoutsCount}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--mt-muted)]">Authorized to scout</div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="flex items-center justify-between text-xs text-[var(--mt-muted)]">
            <span>Surveillance Logs</span>
            <Activity className="w-4 h-4 text-[var(--mt-cyan)]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-[var(--mt-cyan)]">
            {scoutActivities.length}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--mt-muted)]">Recorded scout events</div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div className="flex items-center justify-between text-xs text-[var(--mt-muted)]">
            <span>Master Lead Scout</span>
            <ShieldCheck className="w-4 h-4 text-[var(--mt-purple)]" />
          </div>
          <div className="mt-2 text-base font-bold text-[var(--mt-text)] truncate">
            Youroyyy
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--mt-muted)]">Full surveillance authority</div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center justify-between border-b border-[var(--mt-border)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('roster')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'roster'
                ? 'border-[var(--mt-purple)] text-[var(--mt-purple)]'
                : 'border-transparent text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Scout Roster &amp; Credentials ({scouts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('activities')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'activities'
                ? 'border-[var(--mt-purple)] text-[var(--mt-purple)]'
                : 'border-transparent text-[var(--mt-muted)] hover:text-[var(--mt-text)]'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Live Scout Surveillance ({scoutActivities.length})</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Scout Roster & Passwords Management */}
      {activeTab === 'roster' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[var(--mt-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search scout by username, name, or note..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] placeholder:text-[var(--mt-muted)] focus:outline-none focus:border-[var(--mt-purple)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
              >
                <option value="all">All Roles</option>
                <option value="lead_scout">Lead Scout</option>
                <option value="senior_scout">Senior Scout</option>
                <option value="scout">Scout</option>
                <option value="analyst">Analyst</option>
              </select>

              <button
                type="button"
                onClick={() => fetchScouts()}
                title="Refresh scouts"
                className="w-9 h-9 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-elevated)]/60 flex items-center justify-center text-[var(--mt-muted)] hover:text-[var(--mt-text)] transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scoutLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Roster Table Card */}
          <div className="rounded-2xl bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--mt-border)] bg-[var(--mt-elevated)]/40 text-[var(--mt-muted)] font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Scout</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Security Password</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Last Login</th>
                    <th className="py-3 px-4">Created By</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mt-border)]">
                  {filteredScouts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-[var(--mt-muted)]">
                        No scout accounts found matching query.
                      </td>
                    </tr>
                  ) : (
                    filteredScouts.map((scout) => {
                      const isRevealed = revealedPasswords[scout.id];
                      const isCopied = copiedId === scout.id;
                      const isMasterUser = scout.isMaster || scout.username.toLowerCase() === 'youroyyy';

                      return (
                        <tr key={scout.id} className="hover:bg-[var(--mt-elevated)]/30 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${
                                  isMasterUser
                                    ? 'bg-[var(--mt-purple)] text-white'
                                    : 'bg-[var(--mt-elevated)] text-[var(--mt-text)]'
                                }`}
                              >
                                {scout.username.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-semibold text-[var(--mt-text)] flex items-center gap-1.5">
                                  <span>{scout.displayName}</span>
                                  {isMasterUser && (
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--mt-purple)]/15 text-[var(--mt-purple)] font-medium">
                                      Master
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[var(--mt-muted)] font-mono">
                                  @{scout.username}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-md bg-[var(--mt-elevated)] text-[var(--mt-text)] text-[11px] font-medium capitalize">
                              {scout.role.replace('_', ' ')}
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs px-2 py-1 rounded-md bg-[var(--mt-elevated)]/70 border border-[var(--mt-border)] text-[var(--mt-text)] min-w-[90px] select-all">
                                {isRevealed ? scout.password : '••••••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() => togglePasswordReveal(scout.id)}
                                title={isRevealed ? 'Hide password' : 'View password'}
                                className="p-1 rounded-md text-[var(--mt-muted)] hover:text-[var(--mt-text)] hover:bg-[var(--mt-elevated)] transition-colors"
                              >
                                {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyPassword(scout.id, scout.password)}
                                title="Copy password"
                                className="p-1 rounded-md text-[var(--mt-muted)] hover:text-[var(--mt-text)] hover:bg-[var(--mt-elevated)] transition-colors"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-[var(--mt-green)]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${
                                scout.status === 'active'
                                  ? 'bg-[var(--mt-green)]/15 text-[var(--mt-green)]'
                                  : 'bg-[var(--mt-red)]/15 text-[var(--mt-red)]'
                              }`}
                            >
                              {scout.status}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-[11px] text-[var(--mt-muted)] font-mono-tabular">
                            {scout.lastLoginAt ? new Date(scout.lastLoginAt).toLocaleString() : 'Never logged in'}
                          </td>

                          <td className="py-3 px-4 text-[11px] text-[var(--mt-muted)]">
                            {scout.createdBy || 'system'}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(scout)}
                                title="Edit scout credentials"
                                className="p-1.5 rounded-lg border border-[var(--mt-border)] text-[var(--mt-text)] hover:bg-[var(--mt-elevated)] hover:border-[var(--mt-purple)] transition-colors"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              {!isMasterUser && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteScout(scout)}
                                  title="Delete scout account"
                                  className="p-1.5 rounded-lg border border-[var(--mt-border)] text-[var(--mt-red)] hover:bg-[var(--mt-red)]/10 hover:border-[var(--mt-red)]/40 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Live Activity Surveillance */}
      {activeTab === 'activities' && (
        <div className="space-y-4">
          {/* Surveillance Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activityScoutFilter}
                onChange={(e) => setActivityScoutFilter(e.target.value)}
                className="h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
              >
                <option value="all">All Scouts</option>
                {scouts.map((s) => (
                  <option key={s.id} value={s.username}>
                    @{s.username} ({s.displayName})
                  </option>
                ))}
              </select>

              <select
                value={activityTypeFilter}
                onChange={(e) => setActivityTypeFilter(e.target.value)}
                className="h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
              >
                <option value="all">All Event Types</option>
                <option value="login">Logins</option>
                <option value="search">Searches</option>
                <option value="priority_search">Priority Searches</option>
                <option value="view_game">Game Research</option>
                <option value="watchlist_toggle">Watchlist Updates</option>
                <option value="create_collection">Collections Created</option>
                <option value="save_note">Research Notes</option>
                <option value="create_scout">Scout Provisioning</option>
                <option value="edit_scout">Scout Updates</option>
                <option value="delete_scout">Scout Deletions</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleRefreshActivities}
              className="px-3 py-1.5 rounded-xl border border-[var(--mt-border)] bg-[var(--mt-card)] text-xs font-medium text-[var(--mt-text)] hover:bg-[var(--mt-elevated)] transition-colors flex items-center justify-center gap-1.5 self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingActivities ? 'animate-spin' : ''}`} />
              <span>Refresh Surveillance Feed</span>
            </button>
          </div>

          {/* Activities Feed Card */}
          <div className="rounded-2xl bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-xs divide-y divide-[var(--mt-border)] overflow-hidden">
            {filteredActivities.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--mt-muted)]">
                No surveillance activity events match the selected filters.
              </div>
            ) : (
              filteredActivities.map((act) => {
                const isMaster = act.username.toLowerCase() === 'youroyyy';

                return (
                  <div key={act.id} className="p-4 hover:bg-[var(--mt-elevated)]/25 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            act.actionType === 'login'
                              ? 'bg-[var(--mt-green)]/15 text-[var(--mt-green)]'
                              : act.actionType === 'view_game'
                              ? 'bg-[var(--mt-cyan)]/15 text-[var(--mt-cyan)]'
                              : act.actionType === 'priority_search'
                              ? 'bg-[var(--mt-purple)]/15 text-[var(--mt-purple)]'
                              : act.actionType === 'watchlist_toggle'
                              ? 'bg-amber-500/15 text-amber-600'
                              : 'bg-[var(--mt-elevated)] text-[var(--mt-text)]'
                          }`}
                        >
                          {act.actionType === 'login' && <UserCheck className="w-4 h-4" />}
                          {act.actionType === 'view_game' && <Eye className="w-4 h-4" />}
                          {(act.actionType === 'search' || act.actionType === 'priority_search') && (
                            <Search className="w-4 h-4" />
                          )}
                          {act.actionType === 'watchlist_toggle' && <Bookmark className="w-4 h-4" />}
                          {act.actionType === 'create_collection' && <FolderPlus className="w-4 h-4" />}
                          {act.actionType === 'save_note' && <StickyNote className="w-4 h-4" />}
                          {act.actionType === 'create_scout' && <UserPlus className="w-4 h-4" />}
                          {act.actionType === 'edit_scout' && <Edit2 className="w-4 h-4" />}
                          {act.actionType === 'delete_scout' && <Trash2 className="w-4 h-4" />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-xs text-[var(--mt-text)]">
                              @{act.username}
                            </span>
                            {isMaster && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--mt-purple)]/15 text-[var(--mt-purple)] font-medium">
                                Lead Scout
                              </span>
                            )}
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--mt-elevated)] text-[var(--mt-muted)] font-mono capitalize">
                              {act.actionType.replace('_', ' ')}
                            </span>
                          </div>

                          <div className="mt-1 text-xs text-[var(--mt-text)] font-medium">
                            {act.actionSummary}
                          </div>

                          {act.details && Object.keys(act.details).length > 0 && (
                            <div className="mt-1.5 text-[11px] text-[var(--mt-muted)] font-mono bg-[var(--mt-elevated)]/50 px-2.5 py-1.5 rounded-lg border border-[var(--mt-border)]/60 inline-block">
                              {JSON.stringify(act.details)}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-[11px] text-[var(--mt-muted)] font-mono-tabular shrink-0">
                        {new Date(act.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* CREATE SCOUT MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--mt-border)]">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[var(--mt-purple)]" />
                <h3 className="font-display font-semibold text-base text-[var(--mt-text)]">
                  Provision New Scout Account
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-[var(--mt-muted)] hover:text-[var(--mt-text)] text-sm font-semibold"
              >
                ✕
              </button>
            </div>

            {createError && (
              <div className="mt-4 p-3 rounded-xl border border-[var(--mt-red)]/30 bg-[var(--mt-red)]/10 text-xs text-[var(--mt-red)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Scout Username *
                </label>
                <input
                  type="text"
                  required
                  value={createUsername}
                  onChange={(e) => setCreateUsername(e.target.value)}
                  placeholder="e.g. ScoutBravo, Alex99"
                  className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Security Password *
                </label>
                <input
                  type="text"
                  required
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  placeholder="Set scout login password"
                  className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)] font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={createDisplayName}
                  onChange={(e) => setCreateDisplayName(e.target.value)}
                  placeholder="e.g. Alex (RPG Lead)"
                  className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Role
                </label>
                <select
                  value={createRole}
                  onChange={(e) => setCreateRole(e.target.value as ScoutAccount['role'])}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
                >
                  <option value="scout">Scout</option>
                  <option value="senior_scout">Senior Scout</option>
                  <option value="analyst">Market Analyst</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Assignment Notes
                </label>
                <textarea
                  rows={2}
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  placeholder="Optional notes or assigned genre focus"
                  className="w-full p-2.5 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)] resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:bg-[var(--mt-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-4 py-2 rounded-xl bg-[var(--mt-purple)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {createSubmitting ? 'Provisioning...' : 'Provision Scout Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT SCOUT MODAL */}
      {editingScout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--mt-border)]">
              <div className="flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-[var(--mt-purple)]" />
                <h3 className="font-display font-semibold text-base text-[var(--mt-text)]">
                  Edit Scout Credentials &amp; Role
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingScout(null)}
                className="text-[var(--mt-muted)] hover:text-[var(--mt-text)] text-sm font-semibold"
              >
                ✕
              </button>
            </div>

            {editError && (
              <div className="mt-4 p-3 rounded-xl border border-[var(--mt-red)]/30 bg-[var(--mt-red)]/10 text-xs text-[var(--mt-red)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Username
                </label>
                <input
                  type="text"
                  required
                  disabled={editingScout.isMaster || editingScout.username.toLowerCase() === 'youroyyy'}
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)] disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Security Password (Editable)
                </label>
                <input
                  type="text"
                  required
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)] font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
                />
              </div>

              {!editingScout.isMaster && editingScout.username.toLowerCase() !== 'youroyyy' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                      Role
                    </label>
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as ScoutAccount['role'])}
                      className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
                    >
                      <option value="scout">Scout</option>
                      <option value="senior_scout">Senior Scout</option>
                      <option value="analyst">Market Analyst</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                      Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as 'active' | 'suspended')}
                      className="w-full h-9 px-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)]"
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--mt-text)] mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-xs text-[var(--mt-text)] focus:outline-none focus:border-[var(--mt-purple)] resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingScout(null)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--mt-border)] text-xs font-medium text-[var(--mt-text)] hover:bg-[var(--mt-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="px-4 py-2 rounded-xl bg-[var(--mt-purple)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {editSubmitting ? 'Saving...' : 'Save Credentials'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
