import { motion } from 'framer-motion';

export interface TabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
  layoutId = 'shared-tabs',
  className = '',
}: {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-1 rounded-control border border-border bg-surface-2 p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative rounded-[8px] px-3 py-1.5 text-sm font-medium transition-colors ${
              active ? 'text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-[8px] border border-border bg-surface"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
              {opt.label}
              {opt.count !== undefined ? (
                <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-xs tabular-nums text-ink-muted">
                  {opt.count}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
