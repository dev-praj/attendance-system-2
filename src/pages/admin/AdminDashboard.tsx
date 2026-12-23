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
  type DepartmentReportData,
  getDepartmentReport,
  listRollCallStudents,
  type RollCallStudentItem,
} from '../../services/reportService';
import { listStudents } from '../../services/userService';
import type { Department, Section, Student } from '../../types/models';

export function AdminDashboard() {
  const { user, dataVersion } = useAuth();
  const [data, setData] = useState<DepartmentReportData | null>(null);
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
      const [rep, rc, stus, depts, secs] = await Promise.all([
        getDepartmentReport(user),
        listRollCallStudents(user),
        listStudents(user),
        listDepartments(user),
        listSections(user),
      ]);
      setData(rep);
      setRollCall(rc.items);
      setLatestSessionLabel(rc.latestSessionLabel);
      setStudents(stus);
      setDepartments(depts);
      setSections(secs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load department dashboard.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) return <LoadingState message="Loading department dashboard..." />;
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={load} />;

  const lowCount = data.studentRows.filter((s) => s.attendancePct < data.minAttendancePct).length;
  const facesPct =
    students.length > 0
      ? Math.round((students.filter((s) => s.faceRegistered).length / students.length) * 1000) / 10
      : 0;
  const trendData = data.dailyTrend.map((d) => ({ ...d, label: formatShortDate(d.date) }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${data.departmentName}`}
        description="Department attendance overview for the last 4 weeks"
      />

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          variant="hero"
          label="Department attendance"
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
          value={lowCount}
          countTo={lowCount}
          hint="Students needing follow-up"
          icon={AlertTriangle}
        />
        <StatCard
          variant="faces"
          label="Faces registered"
          value={`${facesPct}%`}
          countTo={facesPct}
          countDecimals={1}
          countSuffix="%"
          hint={`${students.filter((s) => s.faceRegistered).length} of ${students.length} enrolled`}
          icon={ScanFace}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Students" value={data.studentCount} countTo={data.studentCount} icon={GraduationCap} />
        <StatCard label="Faculty" value={data.teacherCount} countTo={data.teacherCount} icon={UserCheck} />
        <StatCard label="Sessions" value={data.sessionCount} countTo={data.sessionCount} icon={ClipboardCheck} />
      </div>

      <RollCallGrid
        title="Department roll call"
        sessionLabel={latestSessionLabel}
        items={rollCall}
        minPct={data.minAttendancePct}
        onSelectStudent={(item) => {
          setSelectedStudent(students.find((s) => s.id === item.studentId) ?? null);
        }}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-panel border border-border bg-surface p-5">
          <h2 className="font-display text-base font-semibold text-ink">
            Subject-wise attendance
          </h2>
          <p className="mb-4 text-xs text-ink-muted">
            Dashed line marks the {data.minAttendancePct}% target
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.subjectRows} margin={{ top: 18, right: 12, left: -12, bottom: 0 }}>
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
                <ReferenceLine y={data.minAttendancePct} stroke="#E0187A" strokeDasharray="4 4" />
                <Bar dataKey="attendancePct" name="Attendance" fill="#7B2FFF" radius={[8, 8, 0, 0]} maxBarSize={52}>
                  <LabelList
                    dataKey="attendancePct"
                    position="top"
                    formatter={(v: number) => `${v}%`}
                    style={{ fill: 'var(--ink)', fontSize: 11, fontWeight: 600 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-panel border border-border bg-surface p-5">
          <h2 className="font-display text-base font-semibold text-ink">Daily attendance trend</h2>
          <p className="mb-4 text-xs text-ink-muted">Last 4 weeks across department sections</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="uvAdminTrendFill" x1="0" y1="0" x2="0" y2="1">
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
                  fill="url(#uvAdminTrendFill)"
                  activeDot={{ r: 5, fill: '#E0187A', stroke: 'var(--surface)', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="overflow-hidden rounded-panel border border-border bg-surface">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-display text-base font-semibold text-ink">Classes overview</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-surface-2 text-xs font-semibold text-ink-muted">
              <tr>
                <th className="px-5 py-3 text-left">Subject</th>
                <th className="px-5 py-3 text-left">Section</th>
                <th className="px-5 py-3 text-left">Teacher</th>
                <th className="px-5 py-3 text-left">Sessions</th>
                <th className="px-5 py-3 text-left">Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.subjectRows.map((row, idx) => (
                <tr key={`${row.subjectId}-${row.sectionName}-${idx}`} className="transition-colors hover:bg-surface-2/60">
                  <td className="px-5 py-3 font-medium text-ink">
                    <span className="font-semibold text-primary-ink">{row.subjectCode}</span> — {row.subjectName}
                  </td>
                  <td className="px-5 py-3 text-ink-muted">{row.sectionName}</td>
                  <td className="px-5 py-3 text-ink-muted">{row.teacherName}</td>
                  <td className="px-5 py-3 tabular-nums text-ink-muted">{row.sessionCount}</td>
                  <td className="px-5 py-3">
                    <Badge tone={row.attendancePct >= data.minAttendancePct ? 'success' : 'warning'}>
                      {row.attendancePct}%
                    </Badge>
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
