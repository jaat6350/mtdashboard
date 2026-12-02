import React, { useMemo } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  Database,
  Flame,
  FolderKanban,
  Gem,
  GitCompare,
  History,
  LayoutDashboard,
  Settings,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { NavSection } from '../types/mt';

interface SidebarNavProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'analyze', label: 'Analyze', icon: SlidersHorizontal },
  { id: 'hidden-gems', label: 'Hidden Gems', icon: Gem },
  { id: 'trending', label: 'Trending', icon: Flame },
  { id: 'database', label: 'Game Database', icon: Database },
  { id: 'compare', label: 'Compare', icon: GitCompare },
  { id: 'watchlist', label: 'Watchlist', icon: Bookmark },
  { id: 'collections', label: 'Collections', icon: FolderKanban },
  { id: 'recently-viewed', label: 'Recently Viewed', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { activeSection, navigateTo, watchlist, compareGameIds, isLeadScout, scouts } =
    useWorkspace();

  const navItems = useMemo(() => {
    if (isLeadScout) {
      const list = [...NAV_ITEMS];
      // Insert Scout Operations before settings
      list.splice(list.length - 1, 0, {
        id: 'scouts',
        label: 'Scout Operations',
        icon: Shield,
      });
      return list;
    }
    return NAV_ITEMS;
  }, [isLeadScout]);

  const handleNav = (id: NavSection) => {
    navigateTo(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[var(--mt-sidebar)] border-r border-[var(--mt-border)]">
      {/* Brand header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--mt-border)] shrink-0">
        {!collapsed ? (
          <button
            type="button"
            onClick={() => handleNav('overview')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mt-purple)] rounded-md"
          >
            <span className="w-7 h-7 rounded-md bg-[var(--mt-card)] border border-[var(--mt-border)] flex items-center justify-center shrink-0 overflow-hidden p-0.5 shadow-xs">
              <img src="/assets/aistudio/image_aea9803b.png" alt="MT Studio Logo" className="w-full h-full object-contain" />
            </span>
            <span className="font-display font-bold text-base tracking-tight text-[var(--mt-text)] whitespace-nowrap">
              MT Studio
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleNav('overview')}
            aria-label="MT Studio Overview"
            className="w-8 h-8 mx-auto rounded-md bg-[var(--mt-card)] border border-[var(--mt-border)] flex items-center justify-center overflow-hidden p-1 shadow-xs"
          >
            <img src="/assets/aistudio/image_aea9803b.png" alt="MT Studio Logo" className="w-full h-full object-contain" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex items-center justify-center w-7 h-7 rounded-md text-[var(--mt-muted)] hover:text-[var(--mt-text)] hover:bg-[var(--mt-elevated)] transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden flex items-center justify-center w-8 h-8 rounded-md text-[var(--mt-muted)] hover:text-[var(--mt-text)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Nav links */}
      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeSection === item.id ||
            (activeSection === 'game-detail' && item.id === 'discover');
          const count =
            item.id === 'watchlist'
              ? watchlist.length
              : item.id === 'compare' && compareGameIds.length > 0
              ? compareGameIds.length
              : item.id === 'scouts'
              ? scouts.length
              : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              title={collapsed ? item.label : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[var(--mt-elevated)] text-[var(--mt-text)] border border-[var(--mt-border)]'
                  : 'text-[var(--mt-muted)] hover:text-[var(--mt-text)] hover:bg-[var(--mt-elevated)]/60 border border-transparent'
              } ${collapsed ? 'justify-center px-2' : 'justify-between'}`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[var(--mt-purple)]' : 'text-[var(--mt-muted)]'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!collapsed && count !== null && count > 0 && (
                <span className="text-xs font-mono-tabular text-[var(--mt-muted)]">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Workspace provenance summary */}
      {!collapsed && (
        <div className="px-4 py-3 border-t border-[var(--mt-border)] text-xs text-[var(--mt-muted)]">
          <div className="font-medium text-[var(--mt-text)]">Mappy Tappy Studio</div>
          <div className="mt-0.5">Roblox Intelligence Workspace</div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[240px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[260px] max-w-[85vw] h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
};
