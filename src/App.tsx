import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AuthGate } from './components/AuthGate';
import { SidebarNav } from './components/SidebarNav';
import { TopBar } from './components/TopBar';
import { OverviewView } from './views/OverviewView';
import { DiscoverView } from './views/DiscoverView';
import { AnalyzeView } from './views/AnalyzeView';
import { HiddenGemsView } from './views/HiddenGemsView';
import { TrendingView } from './views/TrendingView';
import { GameDatabaseView } from './views/GameDatabaseView';
import { GameDetailView } from './views/GameDetailView';
import { CompareView } from './views/CompareView';
import { WatchlistView } from './views/WatchlistView';
import { CollectionsView } from './views/CollectionsView';
import { RecentlyViewedView, SettingsView } from './views/RecentlyViewedAndSettings';
import { ScoutManagementView } from './views/ScoutManagementView';

const WorkspaceShell: React.FC = () => {
  const {
    authLoading,
    dataLoading,
    user,
    activeSection,
    statusBanner,
    error,
    clearStatusBanner,
  } = useWorkspace();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!statusBanner) return;
    const t = setTimeout(clearStatusBanner, 4000);
    return () => clearTimeout(t);
  }, [statusBanner, clearStatusBanner]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[var(--mt-bg)] text-[var(--mt-muted)] flex items-center justify-center text-sm">
        Initializing MT Studio workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  return (
    <div className="min-h-screen bg-[var(--mt-bg)] text-[var(--mt-text)] flex">
      <SidebarNav
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar onOpenMobileNav={() => setMobileNavOpen(true)} />

        {statusBanner && (
          <div className="mx-4 lg:mx-6 mt-4 px-4 py-2.5 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-purple)]/50 text-xs flex items-center justify-between gap-3">
            <span>{statusBanner}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={clearStatusBanner}
              className="text-[var(--mt-muted)] hover:text-[var(--mt-text)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mx-4 lg:mx-6 mt-4 px-4 py-2.5 rounded-lg bg-[var(--mt-red)]/10 border border-[var(--mt-red)]/40 text-xs text-[var(--mt-red)]"
          >
            {error}
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {dataLoading ? (
            <div className="space-y-4">
              <div className="h-8 w-64 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)]" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]"
                  />
                ))}
              </div>
              <div className="h-72 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]" />
            </div>
          ) : (
            <>
              {activeSection === 'overview' && <OverviewView />}
              {activeSection === 'discover' && <DiscoverView />}
              {activeSection === 'analyze' && <AnalyzeView />}
              {activeSection === 'hidden-gems' && <HiddenGemsView />}
              {activeSection === 'trending' && <TrendingView />}
              {activeSection === 'database' && <GameDatabaseView />}
              {activeSection === 'game-detail' && <GameDetailView />}
              {activeSection === 'compare' && <CompareView />}
              {activeSection === 'watchlist' && <WatchlistView />}
              {activeSection === 'collections' && <CollectionsView />}
              {activeSection === 'recently-viewed' && <RecentlyViewedView />}
              {activeSection === 'settings' && <SettingsView />}
              {activeSection === 'scouts' && <ScoutManagementView />}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <WorkspaceProvider>
      <WorkspaceShell />
    </WorkspaceProvider>
  );
}
