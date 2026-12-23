import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Eye, EyeOff, Lock, Moon, Sun } from 'lucide-react';
import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ROLE_HOME, ROLE_LABEL } from '../auth/permissions';
import { Button } from '../components/common/Button';
import type { Role } from '../types/models';

export function RolePasswordLoginPage({ role }: { role: Role }) {
  const { signIn, theme, toggleTheme } = useAuth();
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const stateEmail = (location.state as { email?: string } | null)?.email;
  const email = (searchParams.get('email') ?? stateEmail ?? '').trim().toLowerCase();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If someone visits a role login page directly without entering email first, send them back
  if (!email) {
    return <Navigate to="/login" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const authenticated = await signIn(email, password, role);
      navigate(ROLE_HOME[authenticated.role], { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed. Check your password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-bg px-4 py-8 text-ink">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className="uv-hero-card grid h-9 w-9 shrink-0 grid-cols-2 gap-0.5 rounded-[10px] p-1.5"
            aria-hidden="true"
          >
            <span className="rounded-[2px] bg-[#B8FF3C]" />
            <span className="rounded-[2px] bg-white" />
            <span className="rounded-[2px] bg-white/85" />
            <span className="rounded-[2px] bg-[#FFC53D]" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-ink">
            CampusAttend
          </span>
        </div>

        <Button variant="secondary" size="sm" onClick={toggleTheme}>
          {theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          )}
          {theme === 'dark' ? 'Light' : 'Dark'}
        </Button>
      </div>

      <main className="flex flex-1 items-center justify-center py-12">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="w-full max-w-md rounded-modal border border-border bg-surface p-7 shadow-float sm:p-8"
        >
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Use a different email
          </Link>

          <h1 className="font-display mt-4 text-2xl font-bold tracking-tight text-ink">
            {ROLE_LABEL[role]} sign in
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Enter your password to continue.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="ui-label">Email address</label>
              <div className="rounded-control border border-border bg-surface-2 px-3 py-2 text-sm font-medium text-ink">
                {email}
              </div>
            </div>

            <div>
              <label htmlFor="password-input" className="ui-label">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter your password"
                  className="ui-input pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 rounded-control p-1 text-ink-muted hover:text-ink"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-control border border-absent/35 bg-absent-soft px-3 py-2 text-xs font-medium text-absent-ink"
              >
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              className="w-full"
            >
              Sign in
            </Button>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
