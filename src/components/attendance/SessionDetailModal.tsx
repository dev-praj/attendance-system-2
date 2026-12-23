import { Lock, Pencil } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { can } from '../../auth/permissions';
import { getSessionDetail, type SessionDetail } from '../../services/attendanceService';
import type { AttendanceRecord, Student, User } from '../../types/models';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { ErrorState, LoadingState } from '../common/StatusStates';
import { EditAttendanceModal } from './EditAttendanceModal';

export function SessionDetailModal({
  actor,
  sessionId,
  onClose,
  onChanged,
}: {
  actor: User;
  sessionId: string | null;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ record: AttendanceRecord; student: Student } | null>(
    null,
  );

  const load = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getSessionDetail(actor, sessionId);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load session.');
    } finally {
      setLoading(false);
    }
  }, [actor, sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!sessionId) return null;

  const allowEditSubmitted = can(actor, 'edit_submitted_attendance');

  return (
    <>
      <Modal
        open={Boolean(sessionId)}
        onClose={onClose}
        title={
          detail
            ? `${detail.subject?.code ?? ''} — ${detail.subject?.name ?? 'Session'}`
            : 'Session details'
        }
        subtitle={
          detail
            ? `${detail.session.date} at ${detail.session.startTime} · Section ${detail.section?.name ?? '-'} · ${detail.teacher?.name ?? '-'}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {loading ? (
          <LoadingState message="Loading session records..." />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : detail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={detail.session.status === 'submitted' ? 'accent' : 'warning'}>
                  {detail.session.status === 'submitted' ? (
                    <>
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Submitted
                    </>
                  ) : (
                    'Open'
                  )}
                </Badge>
                {!allowEditSubmitted && detail.session.status === 'submitted' ? (
                  <span className="text-xs text-ink-muted">
                    Locked after submission (contact department admin to amend).
                  </span>
                ) : null}
              </div>
              <span className="text-xs font-medium tabular-nums text-ink-muted">
                {detail.records.filter((r) => r.record.status === 'present').length} /{' '}
                {detail.records.length} present
              </span>
            </div>

            <div className="max-h-96 overflow-y-auto rounded-panel border border-border">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="sticky top-0 bg-surface-2 text-xs font-semibold text-ink-muted">
                  <tr>
                    <th className="px-3.5 py-2.5 text-left">USN</th>
                    <th className="px-3.5 py-2.5 text-left">Student</th>
                    <th className="px-3.5 py-2.5 text-left">Status</th>
                    <th className="px-3.5 py-2.5 text-left">Minutes</th>
                    {allowEditSubmitted ? (
                      <th className="px-3.5 py-2.5 text-right">Action</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {detail.records.map(({ record, student }) => (
                    <tr key={record.id} className="hover:bg-surface-2/50">
                      <td className="px-3.5 py-2.5 text-xs font-semibold tabular-nums">
                        {student.usn}
                      </td>
                      <td className="px-3.5 py-2.5">{student.name}</td>
                      <td className="px-3.5 py-2.5">
                        <Badge
                          tone={
                            record.status === 'present'
                              ? 'success'
                              : record.status === 'absent'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          <span className="capitalize">{record.status}</span>
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5 text-xs tabular-nums text-ink-muted">
                        {record.minutesInClass} min
                      </td>
                      {allowEditSubmitted ? (
                        <td className="px-3.5 py-2.5 text-right">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setEditing({ record, student })}
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Edit
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>

      {editing ? (
        <EditAttendanceModal
          actor={actor}
          sessionId={sessionId}
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void load();
            onChanged?.();
          }}
        />
      ) : null}
    </>
  );
}
