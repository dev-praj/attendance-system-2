export function formatShortDate(mmddOrIso: string): string {
  const parts = mmddOrIso.includes('-') ? mmddOrIso.split('-') : [];
  if (parts.length === 2) {
    const monthIdx = Number(parts[0]) - 1;
    const day = Number(parts[1]);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (monthIdx >= 0 && monthIdx < 12 && !Number.isNaN(day)) {
      return `${months[monthIdx]} ${day}`;
    }
  }
  return mmddOrIso;
}

export function ChartTooltip({
  active,
  payload,
  label,
  unit = '%',
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
    payload?: { present?: number; total?: number };
  }>;
  label?: string;
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0];
  const raw = entry.payload;

  return (
    <div className="rounded-control border border-border-strong bg-surface px-3 py-2 text-xs shadow-popover">
      <div className="font-display font-semibold text-ink">{label}</div>
      {payload.map((p, idx) => (
        <div key={idx} className="mt-1 flex items-center gap-2 text-ink">
          <span
            className="h-2 w-2 rounded-[2px]"
            style={{ backgroundColor: p.color ?? '#7B2FFF' }}
            aria-hidden="true"
          />
          <span className="text-ink-muted">{p.name ?? 'Attendance'}:</span>
          <span className="font-semibold tabular-nums">
            {p.value}
            {unit}
          </span>
        </div>
      ))}
      {raw?.present !== undefined && raw?.total !== undefined ? (
        <div className="mt-0.5 pl-4 tabular-nums text-ink-muted">
          {raw.present} of {raw.total} present
        </div>
      ) : null}
    </div>
  );
}
