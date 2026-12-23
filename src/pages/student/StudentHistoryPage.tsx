import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import {
  getStudentOverview,
  type StudentHistoryItem,
  type StudentOverviewData,
} from '../../services/reportService';

export function StudentHistoryPage() {
  const { user, dataVersion } = useAuth();
  const [data, setData] = useState<StudentOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      setData(await getStudentOverview(user));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load session history.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) return <LoadingState message="Loading session history..." />;
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={load} />;

  const columns: ColumnDef<StudentHistoryItem>[] = [
    {
      key: 'date',
      header: 'Date & time',
      sortValue: (r) => `${r.date} ${r.startTime}`,
      csvValue: (r) => `${r.date} ${r.startTime}`,
      render: (r) => (
        <div>
          <div className="font-medium tabular-nums">{r.date}</div>
          <div className="text-xs tabular-nums text-ink-muted">{r.startTime}</div>
        </div>
      ),
    },
    {
      key: 'subject',
      header: 'Subject',
      sortValue: (r) => r.subjectCode,
      csvValue: (r) => `${r.subjectCode} - ${r.subjectName}`,
      render: (r) => (
        <div>
          <span className="text-xs font-semibold text-primary-ink">{r.subjectCode}</span>{' '}
          {r.subjectName}
        </div>
      ),
    },
    {
      key: 'teacher',
      header: 'Teacher',
      sortValue: (r) => r.teacherName,
      csvValue: (r) => r.teacherName,
      render: (r) => r.teacherName,
    },
    {
      key: 'minutes',
      header: 'Minutes in class',
      sortValue: (r) => r.minutesInClass,
      csvValue: (r) => r.minutesInClass,
      render: (r) => <span className="font-medium tabular-nums">{r.minutesInClass} min</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.status,
      csvValue: (r) => r.status,
      render: (r) => (
        <Badge
          tone={
            r.status === 'present'
              ? 'success'
              : r.status === 'absent'
                ? 'danger'
                : 'warning'
          }
        >
          <span className="capitalize">{r.status}</span>
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Session history"
        description={`Minutes in class per session (minimum for present: ${data.minPresentMinutes} min)`}
      />

      <DataTable
        rows={data.history}
        columns={columns}
        rowKey={(r) => r.recordId}
        searchPlaceholder="Search by date, subject, or teacher..."
        searchText={(r) => `${r.date} ${r.subjectCode} ${r.subjectName} ${r.teacherName}`}
        filters={[
          {
            id: 'subject',
            label: 'Subjects',
            options: data.subjects.map((s) => ({ label: s.subjectCode, value: s.subjectCode })),
            predicate: (r, val) => r.subjectCode === val,
          },
          {
            id: 'status',
            label: 'Status',
            options: [
              { label: 'Present', value: 'present' },
              { label: 'Absent', value: 'absent' },
              { label: 'Unrecognised', value: 'unrecognised' },
            ],
            predicate: (r, val) => r.status === val,
          },
        ]}
        exportFilename={`${data.student.usn}-attendance.csv`}
      />
    </div>
  );
}
