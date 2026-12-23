import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import {
  getStudentOverview,
  type StudentHistoryItem,
  type StudentOverviewData,
} from '../../services/reportService';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function StudentCalendarPage() {
  const { user, dataVersion } = useAuth();
  const [data, setData] = useState<StudentOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getStudentOverview(user);
      setData(res);
      if (res.history[0] && !selectedDate) {
        setSelectedDate(res.history[0].date);
        const [y, m] = res.history[0].date.split('-').map(Number);
        setYear(y);
        setMonth(m - 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calendar.');
    } finally {
      setLoading(false);
    }
  }, [user, selectedDate]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) return <LoadingState message="Loading attendance calendar..." />;
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={load} />;

  const byDate = new Map<string, StudentHistoryItem[]>();
  for (const item of data.history) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }

  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = firstDay.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const cells: Array<number | null> = [
    ...Array.from({ length: startWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const selectedRecords = selectedDate ? byDate.get(selectedDate) ?? [] : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance calendar"
        description="Select any date to inspect classes and minutes recorded"
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-panel border border-border bg-surface p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">{monthLabel}</h2>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={prevMonth}
                aria-label="Previous month"
                className="h-8 w-8 px-0"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={nextMonth}
                aria-label="Next month"
                className="h-8 w-8 px-0"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-ink-muted">
            {WEEKDAY_HEADERS.map((h) => (
              <div key={h} className="py-1">
                {h}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {cells.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} className="h-14 rounded-control" />;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const items = byDate.get(dateStr) ?? [];
              const presentCount = items.filter((i) => i.status === 'present').length;
              const isSelected = selectedDate === dateStr;

              let statusClass = 'border-border bg-surface-2/40 text-ink';
              if (items.length > 0) {
                if (presentCount === items.length) {
                  statusClass = 'border-present/40 bg-present-soft text-present-ink';
                } else if (presentCount > 0) {
                  statusClass = 'border-warning/45 bg-warning-soft text-warning-ink';
                } else {
                  statusClass = 'border-absent/40 bg-absent-soft text-absent-ink';
                }
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`flex h-14 flex-col items-center justify-center rounded-control border text-xs transition-all hover:brightness-95 ${statusClass} ${
                    isSelected ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface' : ''
                  }`}
                >
                  <span className="font-semibold tabular-nums">{day}</span>
                  {items.length > 0 ? (
                    <span className="mt-0.5 text-[10px] font-medium tabular-nums">
                      {presentCount}/{items.length}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-4 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[4px] bg-present" aria-hidden="true" />
              All present
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[4px] bg-warning" aria-hidden="true" />
              Partial
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[4px] bg-absent" aria-hidden="true" />
              Absent
            </span>
          </div>
        </section>

        <section className="rounded-panel border border-border bg-surface p-5">
          <h2 className="font-display text-base font-semibold text-ink">
            {selectedDate ? `Classes on ${selectedDate}` : 'Select a date'}
          </h2>
          {selectedRecords.length === 0 ? (
            <p className="mt-3 text-sm text-ink-muted">
              No attendance sessions recorded for this date.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {selectedRecords.map((rec) => (
                <div
                  key={rec.recordId}
                  className="rounded-control border border-border bg-surface-2/40 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-primary-ink">{rec.subjectCode}</span>
                    <Badge
                      tone={
                        rec.status === 'present'
                          ? 'success'
                          : rec.status === 'absent'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      <span className="capitalize">{rec.status}</span>
                    </Badge>
                  </div>
                  <div className="mt-1 font-medium text-ink">{rec.subjectName}</div>
                  <div className="mt-1 tabular-nums text-ink-muted">
                    {rec.startTime} · {rec.minutesInClass} min in class
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
