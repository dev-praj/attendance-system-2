import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Mail, Moon, Sun } from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/common/Button';
import { lookupRoleByEmail } from '../services/authService';
import type { Role } from '../types/models';

const ROLE_LOGIN_ROUTE: Record<Role, string> = {
  student: '/login/student',
  teacher: '/login/teacher',
  admin: '/login/admin',
  super_admin: '/login/super-admin',
};

export function LoginPage() {
  const { theme, toggleTheme, supabaseReady } = useAuth();
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setChecking(true);
    try {
      const role = await lookupRoleByEmail(cleaned);
      if (!role) {
        setError('This email address is not registered in the portal.');
        return;
      }
      navigate(`${ROLE_LOGIN_ROUTE[role]}?email=${encodeURIComponent(cleaned)}`, {
        state: { email: cleaned },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify your email address. Please try again.',
      );
    } finally {
      setChecking(false);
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
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Sign in
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Enter your registered email address to continue.
          </p>

          {!supabaseReady ? (
            <div className="mt-4 rounded-control border border-warning/40 bg-warning-soft px-3.5 py-2.5 text-xs text-warning-ink">
              Database connection pending. Add{' '}
              <code className="font-semibold">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-semibold">VITE_SUPABASE_ANON_KEY</code> to your Vercel
              environment variables.
            </div>
          ) : null}

          <form onSubmit={handleContinue} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="email-input" className="ui-label">
                Email address
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="email-input"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="name@college.edu"
                  className="ui-input pl-9"
                />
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
              loading={checking}
              className="w-full"
            >
              Continue
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
