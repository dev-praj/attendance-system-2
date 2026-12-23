import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { getTeacherLowAttendance, type StudentAttendanceRow } from '../../services/reportService';

export function LowAttendancePage() {
  const { user, dataVersion } = useAuth();
  const [rows, setRows] = useState<StudentAttendanceRow[]>([]);
  const [minPct, setMinPct] = useState(75);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getTeacherLowAttendance(user);
      setRows(res.rows);
      setMinPct(res.minAttendancePct);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load low-attendance list.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const columns: ColumnDef<StudentAttendanceRow>[] = [
    {
      key: 'usn',
      header: 'USN',
      sortValue: (r) => r.usn,
      csvValue: (r) => r.usn,
      render: (r) => <span className="text-xs font-semibold tabular-nums">{r.usn}</span>,
    },
    {
      key: 'name',
      header: 'Student',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-medium text-ink">{r.name}</span>,
    },
    {
      key: 'subject',
      header: 'Subject',
      sortValue: (r) => r.subjectCode ?? '',
      csvValue: (r) => `${r.subjectCode} - ${r.subjectName}`,
      render: (r) => (
        <span>
          <span className="text-xs font-semibold text-primary-ink">{r.subjectCode}</span>{' '}
          {r.subjectName}
        </span>
      ),
    },
    {
      key: 'section',
      header: 'Section',
      sortValue: (r) => r.sectionName,
      csvValue: (r) => r.sectionName,
      render: (r) => <Badge tone="neutral">{r.sectionName}</Badge>,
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
      key: 'pct',
      header: 'Attendance',
      sortValue: (r) => r.attendancePct,
      csvValue: (r) => r.attendancePct,
      render: (r) => <Badge tone="danger">{r.attendancePct}%</Badge>,
    },
  ];

  const subjects = Array.from(new Set(rows.map((r) => r.subjectCode).filter(Boolean))) as string[];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Low-attendance list"
        description={`Students below the ${minPct}% threshold in your assigned classes`}
      />

      {loading ? (
        <LoadingState message="Loading low-attendance records..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(r) => `${r.studentId}-${r.subjectCode}-${r.sectionName}`}
          searchPlaceholder="Search by USN, name, or subject..."
          searchText={(r) => `${r.usn} ${r.name} ${r.subjectCode ?? ''} ${r.subjectName ?? ''}`}
          filters={[
            {
              id: 'subject',
              label: 'Subjects',
              options: subjects.map((code) => ({ label: code, value: code })),
              predicate: (r, val) => r.subjectCode === val,
            },
          ]}
          emptyTitle="No low-attendance alerts"
          emptyDescription={`All students in your assigned classes meet the ${minPct}% threshold.`}
          exportFilename="low-attendance-students.csv"
        />
      )}
    </div>
  );
}
