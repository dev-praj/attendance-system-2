import {
  AlertTriangle,
  Building2,
  ClipboardCheck,
  GraduationCap,
  ScanFace,
  UserCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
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
import { ChartTooltip, formatShortDate } from '../../components/common/ChartTooltip';
import { PageHeader, StatCard } from '../../components/common/PageHeader';
import { RollCallGrid } from '../../components/common/RollCallGrid';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { StudentDetailModal } from '../../components/students/StudentDetailModal';
import { listSections } from '../../services/academicService';
import { listDepartments } from '../../services/departmentService';
import {
  getSuperAdminOverview,
  listRollCallStudents,
  type RollCallStudentItem,
  type SuperAdminOverview,
} from '../../services/reportService';
import { listStudents } from '../../services/userService';
import type { Department, Section, Student } from '../../types/models';

export function SuperAdminDashboard() {
  const { user, dataVersion } = useAuth();
  const [data, setData] = useState<SuperAdminOverview | null>(null);
  const [rollCall, setRollCall] = useState<RollCallStudentItem[]>([]);
  const [latestSessionLabel, setLatestSessionLabel] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [overview, rc, stus, depts, secs] = await Promise.all([
        getSuperAdminOverview(user),
        listRollCallStudents(user),
        listStudents(user),
        listDepartments(user),
        listSections(user),
      ]);
      setData(overview);
      setRollCall(rc.items);
      setLatestSessionLabel(rc.latestSessionLabel);
      setStudents(stus);
      setDepartments(depts);
      setSections(secs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) return <LoadingState message="Loading institution overview..." />;
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={load} />;

  const trendData = data.dailyTrend.map((d) => ({
    ...d,
    label: formatShortDate(d.date),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institution dashboard"
        description="4-week attendance overview across all departments and sections"
      />

      {/* 3 large signature stat cards + compact supporting metrics */}
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          variant="hero"
          label="Overall attendance"
          value={`${data.overallAttendancePct}%`}
          countTo={data.overallAttendancePct}
          countDecimals={1}
          countSuffix="%"
          hint={`Minimum target: ${data.minAttendancePct}%`}
          icon={Building2}
        />
        <StatCard
          variant="below"
          label={`Below ${data.minAttendancePct}%`}
          value={data.belowThresholdStudents}
          countTo={data.belowThresholdStudents}
          hint="Students needing attention"
          icon={AlertTriangle}
        />
        <StatCard
          variant="faces"
          label="Faces registered"
          value={`${data.faceRegisteredPct}%`}
          countTo={data.faceRegisteredPct}
          countDecimals={1}
          countSuffix="%"
          hint="Ready for live recognition"
          icon={ScanFace}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Students" value={data.totalStudents} countTo={data.totalStudents} icon={GraduationCap} />
        <StatCard label="Teachers" value={data.totalTeachers} countTo={data.totalTeachers} icon={UserCheck} />
        <StatCard label="Sessions conducted" value={data.totalSessions} countTo={data.totalSessions} icon={ClipboardCheck} />
      </div>

      {/* Signature Roll Call grid for latest session */}
      <RollCallGrid
        title="Institution roll call"
        sessionLabel={latestSessionLabel}
        items={rollCall}
        minPct={data.minAttendancePct}
        onSelectStudent={(item) => {
          setSelectedStudent(students.find((s) => s.id === item.studentId) ?? null);
        }}
      />

      {/* Charts: Violet & Pink series */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-panel border border-border bg-surface p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-ink">
              Attendance by department
            </h2>
            <p className="text-xs text-ink-muted">
              Dashed line marks the {data.minAttendancePct}% target
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.departmentStats} margin={{ top: 18, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="code"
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
                    value: `${data.minAttendancePct}% target`,
                    position: 'insideTopRight',
                    fill: 'var(--absent-text)',
                    fontSize: 11,
                  }}
                />
                <Bar dataKey="attendancePct" name="Attendance" fill="#7B2FFF" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  <LabelList
                    dataKey="attendancePct"
                    position="top"
                    formatter={(v: number) => `${v}%`}
                    style={{ fill: 'var(--ink)', fontSize: 12, fontWeight: 600 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-panel border border-border bg-surface p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-ink">
              4-week daily attendance trend
            </h2>
            <p className="text-xs text-ink-muted">Daily average across all conducted sessions</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="uvTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E0187A" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#7B2FFF" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
                  axisLine={{ stroke: 'var(--border)' }}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis
                  domain={[40, 100]}
                  ticks={[40, 55, 70, 85, 100]}
                  tick={{ fontSize: 12, fill: 'var(--ink-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
                />
                <Tooltip content={<ChartTooltip />} />
                <ReferenceLine y={data.minAttendancePct} stroke="#7B2FFF" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="attendancePct"
                  name="Attendance"
                  stroke="#E0187A"
                  strokeWidth={2.5}
                  fill="url(#uvTrendFill)"
                  activeDot={{ r: 5, fill: '#E0187A', stroke: 'var(--surface)', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Department summary table */}
      <section className="overflow-hidden rounded-panel border border-border bg-surface">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-display text-base font-semibold text-ink">Department summary</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-surface-2 text-xs font-semibold text-ink-muted">
              <tr>
                <th className="px-5 py-3 text-left">Department</th>
                <th className="px-5 py-3 text-left">Students</th>
                <th className="px-5 py-3 text-left">Teachers</th>
                <th className="px-5 py-3 text-left">Sessions</th>
                <th className="px-5 py-3 text-left">Attendance</th>
                <th className="px-5 py-3 text-left">Below {data.minAttendancePct}%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.departmentStats.map((d) => (
                <tr key={d.departmentId} className="transition-colors hover:bg-surface-2/60">
                  <td className="px-5 py-3 font-medium text-ink">
                    {d.code} — {d.name}
                  </td>
                  <td className="px-5 py-3 tabular-nums text-ink-muted">{d.studentCount}</td>
                  <td className="px-5 py-3 tabular-nums text-ink-muted">{d.teacherCount}</td>
                  <td className="px-5 py-3 tabular-nums text-ink-muted">{d.sessionCount}</td>
                  <td className="px-5 py-3">
                    <Badge tone={d.attendancePct >= data.minAttendancePct ? 'success' : 'warning'}>
                      {d.attendancePct}%
                    </Badge>
                  </td>
                  <td className="px-5 py-3 tabular-nums">
                    {d.belowThresholdCount > 0 ? (
                      <Badge tone="danger">{d.belowThresholdCount}</Badge>
                    ) : (
                      <span className="text-ink-muted">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {user ? (
        <StudentDetailModal
          actor={user}
          student={selectedStudent}
          departments={departments}
          sections={sections}
          onClose={() => setSelectedStudent(null)}
          onUpdated={(updated) => {
            setSelectedStudent(updated);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
