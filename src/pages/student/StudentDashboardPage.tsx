import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, BookOpen, CheckCircle2, Clock, ScanFace } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { ChartTooltip } from '../../components/common/ChartTooltip';
import { PageHeader, StatCard } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { getStudentOverview, type StudentOverviewData } from '../../services/reportService';

export function StudentDashboardPage() {
  const { user, dataVersion } = useAuth();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [data, setData] = useState<StudentOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onlyMissed, setOnlyMissed] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      setData(await getStudentOverview(user));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load your attendance.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) return <LoadingState message="Loading your attendance overview..." />;
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={load} />;

  const lowSubjects = data.subjects.filter((s) => s.belowMinimum);
  const latest = data.history[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${data.student.name}`}
        description={`USN ${data.student.usn} · ${data.student.departmentCode} section ${data.student.sectionName} (read-only)`}
      />

      {data.isBelowMinimum ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-panel border border-absent/35 bg-absent-soft p-4"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-absent-ink" aria-hidden="true" />
          <div className="text-sm">
            <div className="font-display font-semibold text-ink">
              Attendance warning (minimum required: {data.minAttendancePct}%)
            </div>
            <p className="mt-0.5 text-ink-muted">
              {data.overallPct < data.minAttendancePct
                ? `Your overall attendance (${data.overallPct}%) is below ${data.minAttendancePct}%. `
                : null}
              {lowSubjects.length > 0
                ? `Below minimum in: ${lowSubjects.map((s) => `${s.subjectCode} (${s.percentage}%)`).join(', ')}.`
                : null}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          variant="hero"
          label="Overall attendance"
          value={`${data.overallPct}%`}
          countTo={data.overallPct}
          countDecimals={1}
          countSuffix="%"
          hint={`Minimum required: ${data.minAttendancePct}%`}
          icon={CheckCircle2}
        />
        <StatCard
          variant="below"
          label={`Subjects below ${data.minAttendancePct}%`}
          value={lowSubjects.length}
          countTo={lowSubjects.length}
          hint={lowSubjects.length > 0 ? 'Needs immediate attention' : 'All subjects on track'}
          icon={AlertTriangle}
        />
        <StatCard
          variant="faces"
          label="Face registration"
          value={data.student.faceRegistered ? 'Registered' : 'Pending'}
          hint={
            data.student.faceRegistered
              ? `${data.student.faceSamplesCount} samples enrolled`
              : 'Visit department office'
          }
          icon={ScanFace}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Classes attended" value={`${data.totalAttended} / ${data.totalClasses}`} icon={Clock} />
        <StatCard label="Enrolled subjects" value={data.subjects.length} countTo={data.subjects.length} icon={BookOpen} />
      </div>

      {/* Personal roll call register */}
      <section className="rounded-panel border border-border bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">My session roll call</h2>
            <p className="text-xs text-ink-muted">
              {latest
                ? `Latest session: ${latest.date} · ${latest.subjectCode} (${latest.status}) · ${data.history.length} total`
                : `${data.history.length} recent sessions`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOnlyMissed((v) => !v)}
            aria-pressed={onlyMissed}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              onlyMissed
                ? 'border-absent/45 bg-absent-soft text-absent-ink'
                : 'border-border-strong bg-surface text-ink-muted hover:bg-surface-2'
            }`}
          >
            {onlyMissed ? 'Showing missed classes' : 'Highlight missed classes'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[...data.history].reverse().map((item, idx) => {
            const isMissed = item.status !== 'present';
            const dimmed = onlyMissed && !isMissed;
            const colorClass =
              item.status === 'present'
                ? 'bg-present'
                : item.status === 'unrecognised'
                  ? 'bg-warning'
                  : 'bg-absent';

            return (
              <motion.button
                key={item.recordId}
                type="button"
                onClick={() => navigate('/student/history')}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.45 }}
                animate={{ opacity: dimmed ? 0.16 : 1, scale: dimmed ? 0.92 : 1 }}
                whileHover={{ scale: 1.28 }}
                transition={{
                  duration: 0.16,
                  delay: reduceMotion ? 0 : idx * Math.min(0.015, 0.7 / Math.max(1, data.history.length)),
                }}
                title={`${item.date} · ${item.subjectCode} (${item.status}, ${item.minutesInClass}m)`}
                aria-label={`${item.date} ${item.subjectCode} ${item.status}`}
                className={`h-4 w-4 rounded-[4px] ${colorClass}`}
              />
            );
          })}
        </div>
      </section>

      <section className="rounded-panel border border-border bg-surface p-5">
        <h2 className="font-display text-base font-semibold text-ink">Subject-wise attendance</h2>
        <p className="mb-4 text-xs text-ink-muted">
          Target line at {data.minAttendancePct}% minimum eligibility
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.subjects} margin={{ top: 18, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="subjectCode"
                tick={{ fontSize: 12, fill: 'var(--ink-muted)' }}
                axisLine={{ stroke: 'var(--border)' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tick={{ fontSize: 12, fill: 'var(--ink-muted)' }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--surface-2)' }} />
              <ReferenceLine
                y={data.minAttendancePct}
                stroke="#E0187A"
                strokeDasharray="4 4"
                label={{
                  value: `${data.minAttendancePct}% min`,
                  position: 'insideTopRight',
                  fill: 'var(--absent-text)',
                  fontSize: 11,
                }}
              />
              <Bar dataKey="percentage" name="Attendance" fill="#7B2FFF" radius={[8, 8, 0, 0]} maxBarSize={56}>
                <LabelList
                  dataKey="percentage"
                  position="top"
                  formatter={(v: number) => `${v}%`}
                  style={{ fill: 'var(--ink)', fontSize: 12, fontWeight: 600 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        {data.subjects.map((sub) => (
          <div
            key={sub.subjectId}
            className="rounded-panel border border-border bg-surface p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-ink-muted">{sub.subjectCode}</span>
                <h3 className="font-display text-sm font-semibold text-ink">{sub.subjectName}</h3>
              </div>
              <Badge tone={sub.belowMinimum ? 'danger' : 'success'}>{sub.percentage}%</Badge>
            </div>
            <p className="mt-2 text-xs text-ink-muted">
              {sub.teacherName} · {sub.attended} of {sub.total} classes attended
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className={`h-full rounded-full ${sub.belowMinimum ? 'bg-absent' : 'bg-present'}`}
                style={{ width: `${Math.min(100, sub.percentage)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
