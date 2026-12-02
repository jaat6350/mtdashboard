import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Flame,
  Gem,
  KeyRound,
  LineChart,
  Lock,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export const AuthGate: React.FC = () => {
  const { loginAsScout, error } = useWorkspace();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const cleanUser = username.trim();
    const cleanPass = password.trim();

    if (!cleanUser) {
      setLocalError('Please enter your assigned scout username.');
      return;
    }
    if (!cleanPass) {
      setLocalError('Please enter your security password.');
      return;
    }

    setLoading(true);
    try {
      const res = await loginAsScout(cleanUser, cleanPass);
      if (!res.success) {
        setLocalError(res.error || 'Invalid credentials. Contact Youroyyy.');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFillMaster = () => {
    setUsername('Youroyyy');
    setPassword('Aditya123j90');
    setLocalError(null);
  };

  return (
    <div className="min-h-screen bg-[var(--mt-bg)] text-[var(--mt-text)] flex flex-col justify-center px-4 sm:px-6 py-10 selection:bg-[var(--mt-purple)]/20 selection:text-[var(--mt-purple)]">
      <div className="max-w-4xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left Intelligence Briefing Card */}
        <div className="lg:col-span-7 flex flex-col justify-between p-7 sm:p-9 rounded-2xl bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-sm">
          <div>
            {/* Header Brand */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--mt-card)] border border-[var(--mt-border)] flex items-center justify-center overflow-hidden p-1 shadow-xs">
                <img
                  src="/assets/aistudio/image_aea9803b.png"
                  alt="MT Studio Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="font-display font-bold text-lg tracking-tight text-[var(--mt-text)]">
                  MT Studio
                </div>
                <div className="text-xs font-medium text-[var(--mt-muted)]">
                  Roblox Market Intelligence &amp; Scout Network
                </div>
              </div>
            </div>

            <h1 className="mt-7 font-display font-bold text-2xl sm:text-3xl lg:text-[34px] tracking-tight leading-tight text-[var(--mt-text)]">
              Authorized Scout Terminal &amp; Game Intelligence
            </h1>
            <p className="mt-3.5 text-sm leading-relaxed text-[var(--mt-muted)] max-w-xl">
              Real-time indexed market surveillance across live Roblox experiences. Analyze CCU trajectories,
              surface evidence-backed hidden gems, track competitor velocity, and maintain surveillance notes.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-[var(--mt-border)] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-[var(--mt-elevated)]/50 border border-[var(--mt-border)]/60">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--mt-text)]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--mt-purple)]" />
                <span>Analyze Engine</span>
              </div>
              <p className="mt-1 text-[var(--mt-muted)] text-[11px] leading-normal">
                Multi-metric AND/OR queries across CCU, visits, and engagement.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--mt-elevated)]/50 border border-[var(--mt-border)]/60">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--mt-text)]">
                <LineChart className="w-3.5 h-3.5 text-[var(--mt-cyan)]" />
                <span>Historical CCU</span>
              </div>
              <p className="mt-1 text-[var(--mt-muted)] text-[11px] leading-normal">
                Snapshot histories with peak concurrency and growth velocity.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--mt-elevated)]/50 border border-[var(--mt-border)]/60">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--mt-text)]">
                <Gem className="w-3.5 h-3.5 text-[var(--mt-green)]" />
                <span>Scout Ops</span>
              </div>
              <p className="mt-1 text-[var(--mt-muted)] text-[11px] leading-normal">
                Role-based scout surveillance and verified telemetry audit logs.
              </p>
            </div>
          </div>
        </div>

        {/* Right Authentication Card (Zero Sign-Up) */}
        <div className="lg:col-span-5 p-7 sm:p-9 rounded-2xl bg-[var(--mt-card)] border border-[var(--mt-border)] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--mt-purple)]/10 text-[var(--mt-purple)] text-[11px] font-semibold tracking-wide uppercase">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Restricted Access</span>
              </div>
              <span className="text-[11px] text-[var(--mt-muted)] font-mono-tabular">v2.4 Secured</span>
            </div>

            <h2 className="mt-3.5 font-display font-semibold text-xl text-[var(--mt-text)]">
              Scout Terminal Login
            </h2>
            <p className="mt-1 text-xs text-[var(--mt-muted)] leading-relaxed">
              Sign in with your assigned scout username and password. Sign-up is disabled; credentials are provisioned exclusively by Master Operations (<span className="font-semibold text-[var(--mt-text)]">Youroyyy</span>).
            </p>

            {(localError || error) && (
              <div
                role="alert"
                className="mt-4 p-3 rounded-xl border border-[var(--mt-red)]/30 bg-[var(--mt-red)]/10 text-xs text-[var(--mt-red)] flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-snug">{localError || error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Username Input */}
              <div>
                <label
                  htmlFor="scout-username"
                  className="block text-xs font-semibold text-[var(--mt-text)] uppercase tracking-wider mb-1.5"
                >
                  Scout Username
                </label>
                <div className="relative flex items-center">
                  <User className="w-4 h-4 text-[var(--mt-muted)] absolute left-3 pointer-events-none" />
                  <input
                    id="scout-username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. Youroyyy or scout username"
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-sm text-[var(--mt-text)] placeholder:text-[var(--mt-muted)]/70 focus:outline-none focus:border-[var(--mt-purple)] focus:ring-1 focus:ring-[var(--mt-purple)] transition-colors"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="scout-password"
                    className="block text-xs font-semibold text-[var(--mt-text)] uppercase tracking-wider"
                  >
                    Security Password
                  </label>
                </div>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-[var(--mt-muted)] absolute left-3 pointer-events-none" />
                  <input
                    id="scout-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter security password"
                    className="w-full h-10 pl-9 pr-10 rounded-xl bg-[var(--mt-elevated)]/60 border border-[var(--mt-border)] text-sm text-[var(--mt-text)] placeholder:text-[var(--mt-muted)]/70 focus:outline-none focus:border-[var(--mt-purple)] focus:ring-1 focus:ring-[var(--mt-purple)] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 p-1 rounded-md text-[var(--mt-muted)] hover:text-[var(--mt-text)] transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 rounded-xl bg-[var(--mt-purple)] text-white text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Authorizing Terminal...</span>
                  </>
                ) : (
                  <>
                    <span>Authorize &amp; Open Terminal</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* Quick Fill for Master Youroyyy for seamless validation */}
            <div className="mt-4 pt-3 border-t border-[var(--mt-border)]/70">
              <button
                type="button"
                onClick={handleQuickFillMaster}
                className="w-full py-1.5 px-3 rounded-lg border border-dashed border-[var(--mt-border)] text-[11px] text-[var(--mt-muted)] hover:text-[var(--mt-text)] hover:border-[var(--mt-purple)] transition-colors flex items-center justify-center gap-1.5"
              >
                <KeyRound className="w-3 h-3 text-[var(--mt-purple)]" />
                <span>Fill Lead Scout Credentials (Youroyyy)</span>
              </button>
            </div>
          </div>

          {/* Explicit zero-signup footer note */}
          <div className="mt-6 pt-4 border-t border-[var(--mt-border)] flex items-center gap-2 text-[11px] text-[var(--mt-muted)]">
            <ShieldAlert className="w-3.5 h-3.5 text-[var(--mt-purple)] shrink-0" />
            <span>Public registration is closed. New scout passes are issued only by Youroyyy.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
