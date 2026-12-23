import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Clock, Filter } from 'lucide-react';
import { useState } from 'react';
import type { RollCallStudentItem } from '../../services/reportService';
import { Badge } from './Badge';

export function RollCallGrid({
  title = 'Roll call',
  sessionLabel,
  items,
  minPct = 75,
  onSelectStudent,
}: {
  title?: string;
  sessionLabel?: string;
  items: RollCallStudentItem[];
  minPct?: number;
  onSelectStudent?: (item: RollCallStudentItem) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [onlyBelow, setOnlyBelow] = useState(false);
  const [hovered, setHovered] = useState<RollCallStudentItem | null>(null);

  const presentCount = items.filter((i) => i.latestStatus === 'present').length;
  const lateCount = items.filter((i) => i.latestStatus === 'warning').length;
  const absentCount = items.filter((i) => i.latestStatus === 'absent').length;

  const totalWaveBudget = 0.85; // Finishes under 1s
  const stepDelay = items.length > 1 ? Math.min(0.014, totalWaveBudget / items.length) : 0;

  return (
    <section
      aria-label={title}
      className="rounded-panel border border-border bg-surface p-5"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {sessionLabel
              ? `Latest session: ${sessionLabel} · ${items.length} students in scope`
              : `${items.length} students in scope`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Badge tone="success">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {presentCount} present
            </Badge>
            <Badge tone="warning">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {lateCount} late
            </Badge>
            <Badge tone="danger">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {absentCount} absent
            </Badge>
          </div>

          <button
            type="button"
            onClick={() => setOnlyBelow((v) => !v)}
            aria-pressed={onlyBelow}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              onlyBelow
                ? 'border-absent/45 bg-absent-soft text-absent-ink'
                : 'border-border-strong bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            {onlyBelow ? `Showing below ${minPct}%` : `Highlight below ${minPct}%`}
          </button>
        </div>
      </div>

      {/* The Electric Ultraviolet roll call register */}
      <div className="flex flex-wrap gap-1.5" role="list">
        {items.map((item, idx) => {
          const isBelow = item.attendancePct < minPct;
          const dimmed = onlyBelow && !isBelow;
          const colorClass =
            item.latestStatus === 'present'
              ? 'bg-present'
              : item.latestStatus === 'warning'
                ? 'bg-warning'
                : 'bg-absent';

          return (
            <motion.button
              key={item.studentId}
              role="listitem"
              type="button"
              onClick={() => onSelectStudent?.(item)}
              onMouseEnter={() => setHovered(item)}
              onMouseLeave={() =>
                setHovered((cur) => (cur?.studentId === item.studentId ? null : cur))
              }
              onFocus={() => setHovered(item)}
              onBlur={() =>
                setHovered((cur) => (cur?.studentId === item.studentId ? null : cur))
              }
              initial={reduceMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.45 }}
              animate={{
                opacity: dimmed ? 0.16 : 1,
                scale: dimmed ? 0.92 : 1,
              }}
              whileHover={{ scale: 1.28, zIndex: 10 }}
              whileTap={{ scale: 0.95 }}
              transition={{
                duration: 0.18,
                delay: reduceMotion ? 0 : idx * stepDelay,
              }}
              aria-label={`${item.name} (${item.usn}) — ${item.latestStatusLabel} in latest session, ${item.attendancePct}% overall`}
              className={`h-4 w-4 rounded-[4px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary sm:h-[18px] sm:w-[18px] ${colorClass} ${
                onlyBelow && isBelow
                  ? 'ring-2 ring-absent/55 ring-offset-1 ring-offset-surface'
                  : ''
              }`}
            />
          );
        })}
      </div>

      {/* Live readout for hovered or focused square */}
      <div className="mt-4 flex min-h-[2.4rem] flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-surface-2 px-3 py-1.5 text-xs">
        {hovered ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-[3px] ${
                  hovered.latestStatus === 'present'
                    ? 'bg-present'
                    : hovered.latestStatus === 'warning'
                      ? 'bg-warning'
                      : 'bg-absent'
                }`}
                aria-hidden="true"
              />
              <span className="font-semibold text-ink">{hovered.name}</span>
              <span className="tabular-nums text-ink-muted">{hovered.usn}</span>
              <span className="text-ink-muted">·</span>
              <span className="text-ink-muted">
                {hovered.departmentCode} {hovered.sectionName}
              </span>
              <Badge
                tone={
                  hovered.latestStatus === 'present'
                    ? 'success'
                    : hovered.latestStatus === 'warning'
                      ? 'warning'
                      : 'danger'
                }
              >
                {hovered.latestStatusLabel}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold tabular-nums text-ink">
                {hovered.attendancePct}% overall
              </span>
              <span className="text-ink-muted tabular-nums">
                ({hovered.presentSessions}/{hovered.totalSessions})
              </span>
            </div>
          </>
        ) : (
          <span className="text-ink-muted">
            Hover or tab across squares to inspect each student’s latest status and overall percentage. Click a square to open details.
          </span>
        )}
      </div>
    </section>
  );
}
