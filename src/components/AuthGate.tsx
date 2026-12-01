import React from 'react';
import { Database, Gem, LineChart, SlidersHorizontal } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export const AuthGate: React.FC = () => {
  const { signInWithGoogle, enterPreviewMode, error } = useWorkspace();

  return (
    <div className="min-h-screen bg-[var(--mt-bg)] text-[var(--mt-text)] flex flex-col justify-center px-6 py-12">
      <div className="max-w-4xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left intelligence briefing */}
        <div className="lg:col-span-7 flex flex-col justify-between p-8 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)]">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[var(--mt-card)] border border-[var(--mt-border)] flex items-center justify-center overflow-hidden p-1 shadow-xs">
                <img src="/assets/aistudio/image_aea9803b.png" alt="MT Studio Logo" className="w-full h-full object-contain" />
              </div>
              <div>
                <div className="font-display font-bold text-lg tracking-tight">MT Studio</div>
                <div className="text-xs text-[var(--mt-muted)]">Mappy Tappy Studio</div>
              </div>
            </div>

            <h1 className="mt-8 font-display font-bold text-3xl lg:text-4xl tracking-tight leading-tight">
              Roblox Game Intelligence &amp; Scouting Platform
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[var(--mt-muted)] max-w-xl">
              Discover emerging Roblox experiences, build multi-condition analytical queries without
              code, track historical concurrent player trajectories, and surface high-potential
              hidden gems backed by recorded snapshot evidence.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-[var(--mt-border)] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="flex items-center gap-1.5 font-medium text-[var(--mt-text)]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--mt-purple)]" />
                <span>Analyze Engine</span>
              </div>
              <p className="mt-1 text-[var(--mt-muted)]">
                Nested AND/OR metric queries across CCU, growth, and engagement.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1.5 font-medium text-[var(--mt-text)]">
                <LineChart className="w-3.5 h-3.5 text-[var(--mt-cyan)]" />
                <span>Historical Tracker</span>
              </div>
              <p className="mt-1 text-[var(--mt-muted)]">
                Time-series snapshots with peak, volatility, and gap transparency.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1.5 font-medium text-[var(--mt-text)]">
                <Gem className="w-3.5 h-3.5 text-[var(--mt-green)]" />
                <span>Hidden Gems</span>
              </div>
              <p className="mt-1 text-[var(--mt-muted)]">
                Configurable scoring with evidence-backed explanations.
              </p>
            </div>
          </div>
        </div>

        {/* Right authentication card */}
        <div className="lg:col-span-5 p-8 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] flex flex-col justify-between">
          <div>
            <h2 className="font-display font-semibold text-xl">Workspace Access</h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--mt-muted)]">
              Sign in with Google to connect your private MT Studio Cloud SQL workspace, save custom
              analyses, organize collections, and run live Roblox Public API indexing.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 p-3 rounded-lg border border-[var(--mt-red)]/40 bg-[var(--mt-red)]/10 text-xs text-[var(--mt-red)]"
              >
                {error}
              </div>
            )}

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={signInWithGoogle}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--mt-purple)] text-white text-sm font-medium hover:opacity-95 transition-opacity flex items-center justify-center gap-2"
              >
                <span>Sign in with Google</span>
              </button>

              <button
                type="button"
                onClick={enterPreviewMode}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--mt-elevated)] border border-[var(--mt-border)] text-[var(--mt-text)] text-sm font-medium hover:border-[var(--mt-purple)] transition-colors flex items-center justify-center gap-2"
              >
                <Database className="w-4 h-4 text-[var(--mt-cyan)]" />
                <span>Open Preview Workspace</span>
              </button>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-[var(--mt-border)] text-xs text-[var(--mt-muted)]">
            Dedicated strictly to Roblox game discovery, research, and performance intelligence.
          </div>
        </div>
      </div>
    </div>
  );
};
