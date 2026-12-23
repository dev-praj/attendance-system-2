import { useCallback, useEffect, useState } from 'react';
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
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { PageHeader, StatCard } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { listDepartments } from '../../services/departmentService';
import {
  type DepartmentReportData,
  getDepartmentReport,
  type StudentAttendanceRow,
} from '../../services/reportService';
import type { Department } from '../../types/models';

export function ReportsPage({ scopedDepartmentId }: { scopedDepartmentId?: string }) {
  const { user, dataVersion } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState(scopedDepartmentId ?? '');
  const [report, setReport] = useState<DepartmentReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const depts = await listDepartments(user);
      setDepartments(depts);
      const target = scopedDepartmentId ?? (selectedDeptId || depts[0]?.id);
      if (target && !selectedDeptId) setSelectedDeptId(target);
      if (target) {
        setReport(await getDepartmentReport(user, target));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, [user, scopedDepartmentId, selectedDeptId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const studentCols: ColumnDef<StudentAttendanceRow>[] = [
    {
      key: 'usn',
      header: 'USN',
      sortValue: (r) => r.usn,
      csvValue: (r) => r.usn,
      render: (r) => <span className="text-xs font-semibold tabular-nums">{r.usn}</span>,
    },
    {
      key: 'name',
      header: 'Student name',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-medium text-ink">{r.name}</span>,
    },
    {
      key: 'section',
      header: 'Section',
      sortValue: (r) => r.sectionName,
      csvValue: (r) => r.sectionName,
      render: (r) => r.sectionName,
    },
    {
      key: 'attended',
      header: 'Attended / total',
      sortValue: (r) => r.presentSessions,
      csvValue: (r) => `${r.presentSessions}/${r.totalSessions}`,
      render: (r) => (
        <span className="tabular-nums">
          {r.presentSessions} / {r.totalSessions}
        </span>
      ),
    },
    {
      key: 'avgMin',
      header: 'Avg minutes',
      sortValue: (r) => r.avgMinutes,
      csvValue: (r) => r.avgMinutes,
      render: (r) => <span className="tabular-nums">{r.avgMinutes} min</span>,
    },
    {
      key: 'pct',
      header: 'Attendance',
      sortValue: (r) => r.attendancePct,
      csvValue: (r) => r.attendancePct,
      render: (r) => (
        <Badge tone={report && r.attendancePct < report.minAttendancePct ? 'danger' : 'success'}>
          {r.attendancePct}%
        </Badge>
      ),
    },
  ];

  const belowCount =
    report?.studentRows.filter((s) => s.attendancePct < report.minAttendancePct).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance reports"
        description="Subject-wise and student-wise attendance breakdown"
        actions={
          !scopedDepartmentId && departments.length > 0 ? (
            <select
              aria-label="Filter report by department"
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="ui-select"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      {loading ? (
        <LoadingState message="Building attendance report..." />
      ) : error || !report ? (
        <ErrorState message={error ?? 'No report data'} onRetry={load} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-6">
              <StatCard
                variant="hero"
                label="Average attendance"
                value={`${report.overallAttendancePct}%`}
                countTo={report.overallAttendancePct}
                countDecimals={1}
                countSuffix="%"
                hint={report.departmentName}
              />
              <StatCard
                variant="below"
                label={`Below ${report.minAttendancePct}%`}
                value={belowCount}
                countTo={belowCount}
                hint="Students below threshold"
              />
            </div>
            <div className="grid grid-cols-2 gap-4 lg:col-span-6">
              <StatCard label="Students" value={report.studentCount} countTo={report.studentCount} />
              <StatCard label="Sessions" value={report.sessionCount} countTo={report.sessionCount} />
            </div>
          </div>

          <section className="rounded-panel border border-border bg-surface p-5">
            <h2 className="font-display text-base font-semibold text-ink">
              Subject attendance
            </h2>
            <p className="mb-4 text-xs text-ink-muted">
              Target line at {report.minAttendancePct}% minimum attendance
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.subjectRows} margin={{ top: 18, right: 12, left: -12, bottom: 0 }}>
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
                    y={report.minAttendancePct}
                    stroke="#E0187A"
                    strokeDasharray="4 4"
                  />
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

          <section className="space-y-2.5">
            <h2 className="font-display text-base font-semibold text-ink">
              Student attendance breakdown (threshold: {report.minAttendancePct}%)
            </h2>
            <DataTable
              rows={report.studentRows}
              columns={studentCols}
              rowKey={(r) => r.studentId}
              searchPlaceholder="Search student by USN or name..."
              searchText={(r) => `${r.usn} ${r.name} ${r.sectionName}`}
              filters={[
                {
                  id: 'threshold',
                  label: 'Standing',
                  options: [
                    { label: `Below ${report.minAttendancePct}%`, value: 'low' },
                    { label: `>= ${report.minAttendancePct}%`, value: 'ok' },
                  ],
                  predicate: (r, val) =>
                    val === 'low'
                      ? r.attendancePct < report.minAttendancePct
                      : r.attendancePct >= report.minAttendancePct,
                },
              ]}
              exportFilename={`report-${report.departmentId}.csv`}
            />
          </section>
        </>
      )}
    </div>
  );
}
