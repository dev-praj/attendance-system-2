import { Eye } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { SessionDetailModal } from '../../components/attendance/SessionDetailModal';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { listSessions, type SessionSummary } from '../../services/attendanceService';
import { listDepartments } from '../../services/departmentService';
import type { Department } from '../../types/models';

export function AttendancePage({ scopedDepartmentId }: { scopedDepartmentId?: string }) {
  const { user, dataVersion } = useAuth();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [ses, depts] = await Promise.all([listSessions(user), listDepartments(user)]);
      setSessions(ses);
      setDepartments(depts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attendance sessions.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const columns: ColumnDef<SessionSummary>[] = [
    {
      key: 'date',
      header: 'Date & time',
      sortValue: (r) => `${r.session.date} ${r.session.startTime}`,
      csvValue: (r) => `${r.session.date} ${r.session.startTime}`,
      render: (r) => (
        <div>
          <div className="font-medium tabular-nums">{r.session.date}</div>
          <div className="text-xs tabular-nums text-ink-muted">{r.session.startTime}</div>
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
      key: 'deptSec',
      header: 'Class',
      sortValue: (r) => `${r.departmentCode} ${r.sectionName}`,
      csvValue: (r) => `${r.departmentCode} ${r.sectionName}`,
      render: (r) => (
        <Badge tone="neutral">
          {r.departmentCode} · {r.sectionName}
        </Badge>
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
      key: 'counts',
      header: 'Present / total',
      sortValue: (r) => (r.totalCount > 0 ? r.presentCount / r.totalCount : 0),
      csvValue: (r) => `${r.presentCount}/${r.totalCount}`,
      render: (r) => (
        <div className="text-xs tabular-nums">
          <span className="font-semibold text-present-ink">{r.presentCount}</span> / {r.totalCount}
          {r.unrecognisedCount > 0 ? (
            <span className="ml-2 text-warning-ink">({r.unrecognisedCount} unrec.)</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.session.status,
      csvValue: (r) => r.session.status,
      render: (r) => (
        <Badge tone={r.session.status === 'submitted' ? 'accent' : 'warning'}>
          <span className="capitalize">{r.session.status}</span>
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Review',
      className: 'text-right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedSessionId(r.session.id)}>
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Inspect / edit
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Attendance sessions"
        description={
          scopedDepartmentId
            ? 'Review department sessions and amend submitted records with audit reason'
            : 'Review all sessions across departments and amend submitted records with audit reason'
        }
      />

      {loading ? (
        <LoadingState message="Loading attendance sessions..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={sessions}
          columns={columns}
          rowKey={(r) => r.session.id}
          searchPlaceholder="Search by subject, teacher, section, or date..."
          searchText={(r) =>
            `${r.session.date} ${r.subjectCode} ${r.subjectName} ${r.teacherName} ${r.departmentCode} ${r.sectionName}`
          }
          filters={[
            ...(scopedDepartmentId
              ? []
              : [
                  {
                    id: 'dept',
                    label: 'Departments',
                    options: departments.map((d) => ({ label: d.code, value: d.code })),
                    predicate: (r: SessionSummary, val: string) => r.departmentCode === val,
                  },
                ]),
            {
              id: 'status',
              label: 'Status',
              options: [
                { label: 'Submitted', value: 'submitted' },
                { label: 'Open', value: 'open' },
              ],
              predicate: (r, val) => r.session.status === val,
            },
          ]}
          exportFilename="attendance-sessions.csv"
        />
      )}

      {user ? (
        <SessionDetailModal
          actor={user}
          sessionId={selectedSessionId}
          onClose={() => setSelectedSessionId(null)}
          onChanged={() => void load()}
        />
      ) : null}
    </div>
  );
}
