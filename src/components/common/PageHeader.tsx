import React from 'react';
import { CountUpNumber } from './CountUpNumber';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 text-sm text-ink-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export type StatCardTone = 'default' | 'accent' | 'warning' | 'danger' | 'success';
export type StatCardVariant = 'compact' | 'hero' | 'below' | 'faces' | 'featured';

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  size = 'compact',
  variant,
  countTo,
  countDecimals = 0,
  countSuffix = '',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: StatCardTone;
  size?: 'featured' | 'compact';
  variant?: StatCardVariant;
  countTo?: number;
  countDecimals?: number;
  countSuffix?: string;
}) {
  const resolvedVariant: StatCardVariant = variant ?? (size === 'featured' ? 'featured' : 'compact');

  const renderedValue =
    countTo !== undefined ? (
      <CountUpNumber
        value={countTo}
        decimals={countDecimals}
        suffix={countSuffix}
      />
    ) : (
      value
    );

  if (resolvedVariant === 'hero') {
    return (
      <div className="uv-hero-card rounded-panel p-5 shadow-float">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-sm font-medium text-white/90">{label}</span>
            <div className="mt-2 font-display text-4xl font-bold tracking-tight tabular-nums text-white sm:text-[2.75rem]">
              {renderedValue}
            </div>
            {hint ? <div className="mt-1.5 text-xs text-white/85">{hint}</div> : null}
          </div>
          {Icon ? (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-white/15 text-white">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (resolvedVariant === 'below') {
    return (
      <div className="uv-below-card rounded-panel p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-sm font-semibold text-[#2A0410]/85">{label}</span>
            <div className="mt-2 font-display text-4xl font-bold tracking-tight tabular-nums text-[#2A0410] sm:text-[2.6rem]">
              {renderedValue}
            </div>
            {hint ? <div className="mt-1.5 text-xs font-medium text-[#2A0410]/80">{hint}</div> : null}
          </div>
          {Icon ? (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-[#2A0410]/10 text-[#2A0410]">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (resolvedVariant === 'faces') {
    return (
      <div className="uv-faces-card rounded-panel p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-sm font-semibold text-[#152600]/85">{label}</span>
            <div className="mt-2 font-display text-4xl font-bold tracking-tight tabular-nums text-[#152600] sm:text-[2.6rem]">
              {renderedValue}
            </div>
            {hint ? <div className="mt-1.5 text-xs font-medium text-[#152600]/80">{hint}</div> : null}
          </div>
          {Icon ? (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-[#152600]/10 text-[#152600]">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  const valueColor =
    tone === 'danger'
      ? 'text-absent-ink'
      : tone === 'warning'
        ? 'text-warning-ink'
        : tone === 'success'
          ? 'text-present-ink'
          : 'text-ink';

  if (resolvedVariant === 'featured') {
    const toneBar =
      tone === 'danger'
        ? 'bg-absent'
        : tone === 'warning'
          ? 'bg-warning'
          : tone === 'success'
            ? 'bg-present'
            : 'bg-primary';
    return (
      <div className="relative overflow-hidden rounded-panel border border-border bg-surface p-5">
        <span className={`absolute inset-y-0 left-0 w-1 ${toneBar}`} aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-sm font-medium text-ink-muted">{label}</span>
            <div className={`mt-2 font-display text-4xl font-bold tracking-tight tabular-nums ${valueColor}`}>
              {renderedValue}
            </div>
            {hint ? <div className="mt-1.5 text-xs text-ink-muted">{hint}</div> : null}
          </div>
          {Icon ? (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-border bg-surface-2 text-ink-muted">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-panel border border-border bg-surface px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        {Icon ? <Icon className="h-4 w-4 text-ink-muted" aria-hidden="true" /> : null}
      </div>
      <div className={`mt-1.5 font-display text-2xl font-bold tracking-tight tabular-nums ${valueColor}`}>
        {renderedValue}
      </div>
      {hint ? <div className="mt-0.5 text-xs text-ink-muted">{hint}</div> : null}
    </div>
  );
}
