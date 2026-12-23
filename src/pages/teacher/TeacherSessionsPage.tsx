import { Eye, Lock } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { SessionDetailModal } from '../../components/attendance/SessionDetailModal';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { listSessions, type SessionSummary } from '../../services/attendanceService';

export function TeacherSessionsPage() {
  const { user, dataVersion } = useAuth();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      setSessions(await listSessions(user));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sessions.');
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
      key: 'section',
      header: 'Section',
      sortValue: (r) => r.sectionName,
      csvValue: (r) => r.sectionName,
      render: (r) => <Badge tone="neutral">Section {r.sectionName}</Badge>,
    },
    {
      key: 'present',
      header: 'Present / total',
      sortValue: (r) => r.presentCount,
      csvValue: (r) => `${r.presentCount}/${r.totalCount}`,
      render: (r) => (
        <span className="tabular-nums">
          <span className="font-semibold text-present-ink">{r.presentCount}</span> / {r.totalCount}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.session.status,
      csvValue: (r) => r.session.status,
      render: (r) => (
        <Badge tone={r.session.status === 'submitted' ? 'accent' : 'warning'}>
          {r.session.status === 'submitted' ? (
            <>
              <Lock className="h-3 w-3" aria-hidden="true" />
              Submitted
            </>
          ) : (
            'Open'
          )}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'View',
      className: 'text-right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedSessionId(r.session.id)}>
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Session history"
        description="Your past and open attendance sessions (submitted sessions are locked)"
      />

      {loading ? (
        <LoadingState message="Loading sessions..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={sessions}
          columns={columns}
          rowKey={(r) => r.session.id}
          searchPlaceholder="Search by date, subject, or section..."
          searchText={(r) => `${r.session.date} ${r.subjectCode} ${r.subjectName} ${r.sectionName}`}
          exportFilename="my-sessions.csv"
        />
      )}

      {user ? (
        <SessionDetailModal
          actor={user}
          sessionId={selectedSessionId}
          onClose={() => setSelectedSessionId(null)}
        />
      ) : null}
    </div>
  );
}
