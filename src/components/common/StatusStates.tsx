import { AlertTriangle, Inbox, RefreshCw, ShieldAlert } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { ROLE_HOME } from '../../auth/permissions';
import { Button } from './Button';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-control bg-surface-2 ${className}`}
      aria-hidden="true"
    />
  );
}

export function LoadingState({ message = 'Loading records...' }: { message?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className="space-y-4 rounded-panel border border-border bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3.5 w-64" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="grid grid-cols-12 gap-1.5 pt-2">
        {Array.from({ length: 24 }).map((_, i) => (
          <Skeleton key={i} className="aspect-square w-full rounded-[4px]" />
        ))}
      </div>
      <div className="space-y-2.5 pt-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-4/5" />
      </div>
    </div>
  );
}

export function EmptyState({
  title = 'No records found',
  description = 'Try adjusting your search or filter criteria.',
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-panel border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-control border border-border bg-surface-2 text-ink-muted">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-ink-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-panel border border-absent/35 bg-absent-soft px-6 py-10 text-center"
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-control bg-surface text-absent-ink">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-semibold text-ink">Unable to load data</h3>
      <p className="mt-1 max-w-md text-sm text-ink-muted">{message}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function NoAccessState({
  message = 'You do not have permission to view this page.',
}: {
  message?: string;
}) {
  const { user } = useAuth();
  const home = user ? ROLE_HOME[user.role] : '/login';

  return (
    <div className="mx-auto mt-12 flex max-w-md flex-col items-center rounded-modal border border-border bg-surface px-7 py-10 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-panel bg-absent-soft text-absent-ink">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="font-display text-lg font-semibold text-ink">Access restricted</h2>
      <p className="mt-1.5 text-sm text-ink-muted">{message}</p>
      <Link
        to={home}
        className="mt-5 inline-flex h-9 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
      >
        Return to your home page
      </Link>
    </div>
  );
}
