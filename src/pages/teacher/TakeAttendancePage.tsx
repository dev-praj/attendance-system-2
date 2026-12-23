import { motion, useReducedMotion } from 'framer-motion';
import { Camera, CheckCircle2, Lock, Play, Radio, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { PageHeader } from '../../components/common/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StatusStates';
import { useToast } from '../../components/common/Toast';
import { listAssignments, listSections, listSubjects } from '../../services/academicService';
import {
  type SessionDetail,
  simulateLiveRecognitionTick,
  startAttendanceSession,
  submitAttendanceSession,
  updateOpenAttendanceRecord,
} from '../../services/attendanceService';
import type { AttendanceStatus, Section, Subject, TeachingAssignment } from '../../types/models';

export function TakeAttendancePage() {
  const { assignmentId: paramAssignmentId } = useParams<{ assignmentId?: string }>();
  const navigate = useNavigate();
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const reduceMotion = useReducedMotion();

  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(paramAssignmentId ?? '');

  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [simMinutes, setSimMinutes] = useState(15);
  const [liveStreamOn, setLiveStreamOn] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadClasses = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [asgs, subs, secs] = await Promise.all([
        listAssignments(user),
        listSubjects(user),
        listSections(user),
      ]);
      setAssignments(asgs);
      setSubjects(subs);
      setSections(secs);
      const initial = paramAssignmentId || selectedAssignmentId || asgs[0]?.id || '';
      setSelectedAssignmentId(initial);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load classes.');
    } finally {
      setLoading(false);
    }
  }, [user, paramAssignmentId, selectedAssignmentId]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses, dataVersion]);

  useEffect(() => {
    if (!liveStreamOn || !user || !detail || detail.session.status !== 'open') return;
    const timer = window.setInterval(() => {
      setSimMinutes((prev) => {
        const next = Math.min(50, prev + 10);
        void simulateLiveRecognitionTick(user, detail.session.id, next).then(setDetail);
        if (next >= 50) setLiveStreamOn(false);
        return next;
      });
    }, 2500);
    return () => window.clearInterval(timer);
  }, [liveStreamOn, user, detail]);

  const handleStart = async () => {
    if (!user || !selectedAssignmentId) return;
    setBusy(true);
    setError(null);
    setReviewMode(false);
    try {
      const started = await startAttendanceSession(user, selectedAssignmentId);
      setSimMinutes(15);
      const ticked = await simulateLiveRecognitionTick(user, started.session.id, 15);
      setDetail(ticked);
      setLiveStreamOn(true);
      pushToast('Live attendance session started.', 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start session.');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateStep = async () => {
    if (!user || !detail) return;
    setBusy(true);
    try {
      const next = Math.min(50, simMinutes + 15);
      setSimMinutes(next);
      setDetail(await simulateLiveRecognitionTick(user, detail.session.id, next));
    } finally {
      setBusy(false);
    }
  };

  const handleManualUpdate = async (
    recordId: string,
    status: AttendanceStatus,
    minutes: number,
  ) => {
    if (!user || !detail) return;
    setError(null);
    try {
      await updateOpenAttendanceRecord(user, detail.session.id, recordId, status, minutes);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              records: prev.records.map((item) =>
                item.record.id === recordId
                  ? {
                      ...item,
                      record: {
                        ...item.record,
                        status,
                        minutesInClass: minutes,
                        source: 'manual',
                      },
                    }
                  : item,
              ),
            }
          : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update entry.');
    }
  };

  const handleSubmit = async () => {
    if (!user || !detail) return;
    setBusy(true);
    try {
      await submitAttendanceSession(user, detail.session.id);
      setLiveStreamOn(false);
      setConfirmSubmit(false);
      setDetail((prev) =>
        prev ? { ...prev, session: { ...prev.session, status: 'submitted' } } : prev,
      );
      pushToast('Attendance submitted and locked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit session.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState message="Loading assigned classes..." />;
  if (error && !detail) return <ErrorState message={error} onRetry={loadClasses} />;

  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const secMap = new Map(sections.map((s) => [s.id, s]));

  if (assignments.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader title="Take attendance" />
        <EmptyState
          title="No assigned classes"
          description="You need at least one teaching assignment to start an attendance session."
        />
      </div>
    );
  }

  const presentCount = detail?.records.filter((r) => r.record.status === 'present').length ?? 0;
  const absentCount = detail?.records.filter((r) => r.record.status === 'absent').length ?? 0;
  const unrecCount = detail?.records.filter((r) => r.record.status === 'unrecognised').length ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Take attendance"
        description="Start a live simulation, toggle status chips with instant register feedback, review, and submit"
      />

      <section className="rounded-panel border border-border bg-surface p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="class-select" className="ui-label">
              Select assigned class
            </label>
            <select
              id="class-select"
              value={selectedAssignmentId}
              disabled={detail?.session.status === 'open'}
              onChange={(e) => setSelectedAssignmentId(e.target.value)}
              className="ui-select w-full"
            >
              {assignments.map((a) => {
                const sub = subMap.get(a.subjectId);
                const sec = secMap.get(a.sectionId);
                return (
                  <option key={a.id} value={a.id}>
                    {sub?.code} — {sub?.name} (Section {sec?.name}) · {a.scheduleTime}
                  </option>
                );
              })}
            </select>
          </div>

          {!detail || detail.session.status === 'submitted' ? (
            <Button
              variant="primary"
              onClick={handleStart}
              loading={busy}
              disabled={!selectedAssignmentId}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Start session
            </Button>
          ) : null}
        </div>
      </section>

      {error ? (
        <div className="rounded-panel border border-absent/35 bg-absent-soft px-4 py-2.5 text-sm text-absent-ink">
          {error}
        </div>
      ) : null}

      {detail ? (
        <div className="space-y-4">
          {/* Live status strip + matching register squares */}
          <div className="space-y-4 rounded-panel border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {detail.session.status === 'open' ? (
                  <Badge tone={liveStreamOn ? 'success' : 'accent'}>
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    {liveStreamOn
                      ? `Live simulation (${simMinutes}/50 min)`
                      : `Session open (${simMinutes}/50 min)`}
                  </Badge>
                ) : (
                  <Badge tone="accent">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Submitted & locked
                  </Badge>
                )}
                <Badge tone="success">Present: {presentCount}</Badge>
                <Badge tone="danger">Absent: {absentCount}</Badge>
                <Badge tone="warning">Unrecognised: {unrecCount}</Badge>
              </div>

              {detail.session.status === 'open' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {!reviewMode ? (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setLiveStreamOn((v) => !v)}
                      >
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        {liveStreamOn ? 'Pause live feed' : 'Resume live feed'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleSimulateStep}
                        disabled={busy || simMinutes >= 50}
                      >
                        Simulate +15m
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setLiveStreamOn(false);
                          setReviewMode(true);
                        }}
                      >
                        Review & submit
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="secondary" size="sm" onClick={() => setReviewMode(false)}>
                        Back to editing
                      </Button>
                      <Button variant="primary" size="sm" onClick={() => setConfirmSubmit(true)}>
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        Submit final attendance
                      </Button>
                    </>
                  )}
                </div>
              ) : (
                <Button variant="primary" size="sm" onClick={() => navigate('/teacher/sessions')}>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  View session history
                </Button>
              )}
            </div>

            {/* Live register squares reacting immediately to every manual mark */}
            <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
              {detail.records.map(({ record, student }) => {
                const squareColor =
                  record.status === 'present'
                    ? 'bg-present'
                    : record.status === 'absent'
                      ? 'bg-absent'
                      : 'bg-warning';
                return (
                  <motion.span
                    key={record.id}
                    layout
                    animate={reduceMotion ? undefined : { scale: [0.8, 1] }}
                    transition={{ duration: 0.16 }}
                    title={`${student.name} (${student.usn}) — ${record.status}`}
                    className={`h-4 w-4 rounded-[4px] transition-colors ${squareColor}`}
                  />
                );
              })}
            </div>
          </div>

          {reviewMode && detail.session.status === 'open' ? (
            <div className="rounded-panel border border-primary/30 bg-primary-soft px-4 py-3 text-xs text-primary-ink">
              <strong>Review mode:</strong> Verify the counts above before submitting. Once
              submitted, this session is locked and only a department admin or super admin can edit
              entries with an audit reason.
            </div>
          ) : null}

          <div className="overflow-hidden rounded-panel border border-border bg-surface">
            <div className="max-h-[65vh] overflow-auto">
              <table className="min-w-full border-separate border-spacing-0 text-sm">
                <thead className="sticky top-0 z-10 bg-surface-2 text-xs font-semibold text-ink-muted">
                  <tr>
                    <th className="border-b border-border px-4 py-3 text-left">USN</th>
                    <th className="border-b border-border px-4 py-3 text-left">Student</th>
                    <th className="border-b border-border px-4 py-3 text-left">Status</th>
                    <th className="border-b border-border px-4 py-3 text-left">Minutes</th>
                    <th className="border-b border-border px-4 py-3 text-left">Source</th>
                    {detail.session.status === 'open' && !reviewMode ? (
                      <th className="border-b border-border px-4 py-3 text-right">Manual mark</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {detail.records.map(({ record, student }) => (
                    <tr key={record.id} className="transition-colors hover:bg-surface-2/60">
                      <td className="border-b border-border/70 px-4 py-2.5 text-xs font-semibold tabular-nums">
                        {student.usn}
                      </td>
                      <td className="border-b border-border/70 px-4 py-2.5 font-medium text-ink">
                        {student.name}
                      </td>
                      <td className="border-b border-border/70 px-4 py-2.5">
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
                      <td className="border-b border-border/70 px-4 py-2.5 text-xs tabular-nums text-ink-muted">
                        {record.minutesInClass} min
                      </td>
                      <td className="border-b border-border/70 px-4 py-2.5 text-xs capitalize text-ink-muted">
                        {record.source}
                      </td>
                      {detail.session.status === 'open' && !reviewMode ? (
                        <td className="border-b border-border/70 px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1 rounded-control border border-border bg-surface-2 p-0.5">
                            {(['present', 'absent'] as const).map((choice) => {
                              const active = record.status === choice;
                              return (
                                <button
                                  key={choice}
                                  type="button"
                                  onClick={() =>
                                    void handleManualUpdate(
                                      record.id,
                                      choice,
                                      choice === 'present'
                                        ? Math.max(record.minutesInClass, 45)
                                        : 0,
                                    )
                                  }
                                  className={`relative rounded-[7px] px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
                                    active
                                      ? choice === 'present'
                                        ? 'text-[#152600]'
                                        : 'text-[#2A0410]'
                                      : 'text-ink-muted hover:text-ink'
                                  }`}
                                >
                                  {active ? (
                                    <motion.span
                                      layoutId={`chip-${record.id}`}
                                      transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                                      className={`absolute inset-0 rounded-[7px] ${
                                        choice === 'present' ? 'bg-[#B8FF3C]' : 'bg-[#FF4D6D]'
                                      }`}
                                    />
                                  ) : null}
                                  <span className="relative z-10">{choice}</span>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmSubmit}
        title="Submit and lock attendance?"
        message={`Submit ${presentCount} present, ${absentCount} absent, and ${unrecCount} unrecognised records? After submitting, this session is locked for teachers.`}
        confirmLabel="Submit & lock"
        destructive={false}
        busy={busy}
        onConfirm={handleSubmit}
        onCancel={() => setConfirmSubmit(false)}
      />
    </div>
  );
}
