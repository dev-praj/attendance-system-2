import React from 'react';

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-muted border-border',
  accent: 'bg-primary-soft text-primary-ink border-primary/30',
  success: 'bg-present-soft text-present-ink border-present/35',
  warning: 'bg-warning-soft text-warning-ink border-warning/40',
  danger: 'bg-absent-soft text-absent-ink border-absent/35',
};

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
