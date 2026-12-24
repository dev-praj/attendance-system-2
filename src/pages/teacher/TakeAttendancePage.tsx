import { motion, useReducedMotion } from 'framer-motion';
import { Camera, CheckCircle2, Lock, Play, Radio, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  startAttendanceSession,
  submitAttendanceWithRecords,
  updateOpenAttendanceRecord,
} from '../../services/attendanceService';
import { type BrainRecognizedFace, recognizeFrameWithBrain } from '../../services/brain';
import { getSettings } from '../../services/settingsService';
import type { AttendanceStatus, Section, Subject, TeachingAssignment } from '../../types/models';

const MAX_GAP_MS = 5 * 60 * 1000; // 5 minutes
const MIN_MATCHES_TO_MARK = 1; // The face track is already confirmed by 3 of its last 5 frames.
const POLL_INTERVAL_MS = 500; // at most 2 requests/sec

interface FaceTrackState {
  hits: number;
  lastSeenMs: number | null;
  totalMinutes: number;
}

interface DetectionTrack {
  box: BrainRecognizedFace['box'];
  history: Array<string | null>;
  confirmed: string | null;
}

export function TakeAttendancePage() {
  const { assignmentId: paramAssignmentId } = useParams<{ assignmentId?: string }>();
  const navigate = useNavigate();
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const reduceMotion = useReducedMotion();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inFlightRef = useRef(false);
  const activePollRef = useRef(false);
  const tracksRef = useRef<Map<string, FaceTrackState>>(new Map());
  const detectionTracksRef = useRef<DetectionTrack[]>([]);
  const detailRef = useRef<SessionDetail | null>(null);
  const minPresentRef = useRef(40);

  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(paramAssignmentId ?? '');

  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [minPresentMinutes, setMinPresentMinutes] = useState(40);
  const [liveStreamOn, setLiveStreamOn] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [brainError, setBrainError] = useState<string | null>(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [debugScores, setDebugScores] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    detailRef.current = detail;
  }, [detail]);

  useEffect(() => {
    minPresentRef.current = minPresentMinutes;
  }, [minPresentMinutes]);

  const clearOverlay = useCallback(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  const stopCamera = useCallback(() => {
    activePollRef.current = false;
    setLiveStreamOn(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    clearOverlay();
    setCameraActive(false);
  }, [clearOverlay]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const drawFaces = useCallback((faces: BrainRecognizedFace[], frameW: number, frameH: number) => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const displayW = video.clientWidth || frameW;
    const displayH = video.clientHeight || frameH;
    if (canvas.width !== displayW || canvas.height !== displayH) {
      canvas.width = displayW;
      canvas.height = displayH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, displayW, displayH);

    const scaleX = displayW / frameW;
    const scaleY = displayH / frameH;
    const classUsns = new Set(
      (detailRef.current?.records ?? []).map((r) => r.student.usn.toUpperCase()),
    );

    ctx.font = '600 12px Figtree, sans-serif';
    ctx.textBaseline = 'bottom';

    for (const face of faces) {
      const [x, y, w, h] = face.box;
      const dx = x * scaleX;
      const dy = y * scaleY;
      const dw = w * scaleX;
      const dh = h * scaleY;
      const usnUpper = face.usn.toUpperCase();
      const inClass = face.usn !== 'Not registered' && classUsns.has(usnUpper);
      const color = inClass ? '#B8FF3C' : '#FFC53D';

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, dw, dh);

      const label = inClass ? face.usn : face.usn === 'Not registered' ? 'Not registered' : `${face.usn} (Other)`;
      const textW = ctx.measureText(label).width;
      const labelH = 18;
      const labelY = Math.max(labelH, dy);

      ctx.fillStyle = 'rgba(11, 11, 13, 0.85)';
      ctx.fillRect(dx, labelY - labelH, textW + 10, labelH);
      ctx.fillStyle = color;
      ctx.fillText(label, dx + 5, labelY - 3);
      if (debugScores) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`best ${face.score.toFixed(3)} · next ${face.second_score.toFixed(3)}`, dx + 5, labelY + 13);
      }
    }
  }, [debugScores]);

  const confirmTrackedFaces = useCallback((faces: BrainRecognizedFace[]) => {
    const prior = detectionTracksRef.current;
    const used = new Set<number>();
    const nextTracks: DetectionTrack[] = [];
    const confirmedFaces = faces.map((face) => {
      const [x, y, w, h] = face.box;
      const iou = (box: BrainRecognizedFace['box']) => {
        const [bx, by, bw, bh] = box;
        const ix = Math.max(0, Math.min(x + w, bx + bw) - Math.max(x, bx));
        const iy = Math.max(0, Math.min(y + h, by + bh) - Math.max(y, by));
        const inter = ix * iy;
        return inter / Math.max(1, w * h + bw * bh - inter);
      };
      let bestIndex = -1;
      let bestIou = 0.15;
      prior.forEach((track, index) => {
        const overlap = iou(track.box);
        if (!used.has(index) && overlap > bestIou) { bestIou = overlap; bestIndex = index; }
      });
      const old = bestIndex >= 0 ? prior[bestIndex] : null;
      if (bestIndex >= 0) used.add(bestIndex);
      const candidate = face.usn === 'Not registered' ? null : face.usn;
      const history = [...(old?.history ?? []), candidate].slice(-5);
      const counts = new Map<string, number>();
      history.forEach((value) => { if (value) counts.set(value, (counts.get(value) ?? 0) + 1); });
      const matched = [...counts].find(([, count]) => count >= 3)?.[0] ?? null;
      const track = { box: face.box, history, confirmed: matched };
      nextTracks.push(track);
      return { ...face, usn: matched ?? 'Not registered' };
    });
    detectionTracksRef.current = nextTracks;
    return confirmedFaces;
  }, []);

  const startCamera = useCallback(async (): Promise<boolean> => {
    setCameraError(null);
    if (streamRef.current) {
      setCameraActive(true);
      return true;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API (getUserMedia) is unavailable in this browser or context.');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, aspectRatio: { ideal: 16 / 9 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
      return true;
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Please allow camera access and retry.`
          : 'Camera permission denied. Please retry.',
      );
      return false;
    }
  }, []);

  const applyRecognizedFaces = useCallback((faces: BrainRecognizedFace[]) => {
    const current = detailRef.current;
    if (!current || current.session.status !== 'open') return;

    const nowMs = Date.now();
    const recordByUsn = new Map(
      current.records.map((item) => [item.student.usn.toUpperCase(), item]),
    );
    const updates = new Map<string, { status: AttendanceStatus; minutesInClass: number }>();

    for (const face of faces) {
      if (!face.usn || face.usn === 'Not registered') continue;
      const usnKey = face.usn.toUpperCase();
      const target = recordByUsn.get(usnKey);
      // Ignore students outside the selected class
      if (!target) continue;
      // Never overwrite a manual mark with a face result
      if (target.record.source === 'manual') continue;

      const prev = tracksRef.current.get(usnKey) ?? {
        hits: 0,
        lastSeenMs: null,
        totalMinutes: target.record.minutesInClass,
      };
      const nextHits = prev.hits + 1;
      let nextMinutes = prev.totalMinutes;

      if (prev.lastSeenMs !== null) {
        const gapMs = nowMs - prev.lastSeenMs;
        if (gapMs > 0 && gapMs <= MAX_GAP_MS) {
          nextMinutes += gapMs / 60000;
        }
      }

      tracksRef.current.set(usnKey, {
        hits: nextHits,
        lastSeenMs: nowMs,
        totalMinutes: nextMinutes,
      });

      // Mark someone only after 2 matches
      if (nextHits >= MIN_MATCHES_TO_MARK) {
        const roundedMinutes = Math.round(nextMinutes);
        const nextStatus: AttendanceStatus =
          roundedMinutes >= minPresentRef.current ? 'present' : 'absent';
        if (
          target.record.status !== nextStatus ||
          target.record.minutesInClass !== roundedMinutes
        ) {
          updates.set(target.record.id, {
            status: nextStatus,
            minutesInClass: roundedMinutes,
          });
        }
      }
    }

    if (updates.size > 0) {
      setDetail((prev) => {
        if (!prev || prev.session.status !== 'open') return prev;
        return {
          ...prev,
          records: prev.records.map((item) => {
            if (item.record.source === 'manual') return item;
            const patch = updates.get(item.record.id);
            if (!patch) return item;
            return {
              ...item,
              record: {
                ...item.record,
                status: patch.status,
                minutesInClass: patch.minutesInClass,
                source: 'auto',
              },
            };
          }),
        };
      });
    }
  }, []);

  // Poll /recognize at most 2/sec and never overlapping
  useEffect(() => {
    if (!liveStreamOn || !cameraActive || !detail || detail.session.status !== 'open' || reviewMode) {
      activePollRef.current = false;
      return;
    }

    activePollRef.current = true;
    let timerId: number | undefined;

    const scheduleNext = (delayMs: number) => {
      if (!activePollRef.current) return;
      timerId = window.setTimeout(() => {
        void runTick();
      }, delayMs);
    };

    const runTick = async () => {
      if (!activePollRef.current) return;
      if (inFlightRef.current) {
        scheduleNext(POLL_INTERVAL_MS);
        return;
      }

      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        scheduleNext(POLL_INTERVAL_MS);
        return;
      }

      const frameW = 1280;
      const frameH = 720;

      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement('canvas');
      }
      const captureCanvas = captureCanvasRef.current;
      captureCanvas.width = frameW;
      captureCanvas.height = frameH;
      const ctx = captureCanvas.getContext('2d');
      if (!ctx) {
        scheduleNext(POLL_INTERVAL_MS);
        return;
      }
      const sourceAspect = video.videoWidth / video.videoHeight;
      const targetAspect = frameW / frameH;
      const cropW = sourceAspect > targetAspect ? video.videoHeight * targetAspect : video.videoWidth;
      const cropH = sourceAspect > targetAspect ? video.videoHeight : video.videoWidth / targetAspect;
      ctx.drawImage(video, (video.videoWidth - cropW) / 2, (video.videoHeight - cropH) / 2, cropW, cropH, 0, 0, frameW, frameH);

      inFlightRef.current = true;
      const startedAt = Date.now();
      try {
        const blob = await new Promise<Blob | null>((resolve) => {
          captureCanvas.toBlob(resolve, 'image/jpeg', 0.8);
        });
        if (!blob || !activePollRef.current) return;

        const result = await recognizeFrameWithBrain(blob);
        if (!activePollRef.current) return;

        setBrainError(null);
        const confirmed = confirmTrackedFaces(result.faces);
        drawFaces(confirmed, frameW, frameH);
        applyRecognizedFaces(confirmed);
      } catch (err) {
        if (!activePollRef.current) return;
        setBrainError(
          err instanceof Error
            ? err.message
            : 'Face recognition service (brain) is unavailable.',
        );
      } finally {
        inFlightRef.current = false;
        const elapsed = Date.now() - startedAt;
        scheduleNext(Math.max(0, POLL_INTERVAL_MS - elapsed));
      }
    };

    scheduleNext(POLL_INTERVAL_MS);

    return () => {
      activePollRef.current = false;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [liveStreamOn, cameraActive, detail?.session.id, detail?.session.status, reviewMode, drawFaces, applyRecognizedFaces, confirmTrackedFaces]);

  const loadClasses = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [asgs, subs, secs, settings] = await Promise.all([
        listAssignments(user),
        listSubjects(user),
        listSections(user),
        getSettings().catch(() => ({ minAttendancePct: 75, minPresentMinutes: 40 })),
      ]);
      setAssignments(asgs);
      setSubjects(subs);
      setSections(secs);
      setMinPresentMinutes(settings.minPresentMinutes);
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

  const handleStart = async () => {
    if (!user || !selectedAssignmentId) return;
    setBusy(true);
    setError(null);
    setBrainError(null);
    setReviewMode(false);
    try {
      const started = await startAttendanceSession(user, selectedAssignmentId);
      const initialTracks = new Map<string, FaceTrackState>();
      for (const item of started.records) {
        initialTracks.set(item.student.usn.toUpperCase(), {
          hits: 0,
          lastSeenMs: null,
          totalMinutes: item.record.minutesInClass,
        });
      }
      tracksRef.current = initialTracks;
      setDetail(started);

      const camOk = await startCamera();
      setLiveStreamOn(camOk);
      pushToast(
        camOk ? 'Live attendance session started.' : 'Session started (camera unavailable).',
        camOk ? 'info' : 'error',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start session.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleLiveFeed = async () => {
    if (liveStreamOn) {
      setLiveStreamOn(false);
      clearOverlay();
      return;
    }
    const camOk = await startCamera();
    if (camOk) {
      setBrainError(null);
      setLiveStreamOn(true);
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
    setError(null);
    try {
      await submitAttendanceWithRecords(
        user,
        detail.session.id,
        detail.records.map(({ record, student }) => ({
          id: record.id,
          studentId: student.id,
          status: record.status,
          minutesInClass: record.minutesInClass,
          source: record.source,
        })),
      );
      stopCamera();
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
        description="Start a live recognition session, toggle status chips with instant register feedback, review, and submit"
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
                      ? `Live recognition (min ${minPresentMinutes}m)`
                      : `Session open (min ${minPresentMinutes}m)`}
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
                        onClick={() => void handleToggleLiveFeed()}
                      >
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        {liveStreamOn ? 'Pause live feed' : 'Resume live feed'}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setLiveStreamOn(false);
                          clearOverlay();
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

            {detail.session.status === 'open' && !reviewMode ? (
              <div className="space-y-2 border-t border-border pt-3">
                <div className="relative aspect-video max-w-md overflow-hidden rounded-control border border-border-strong bg-[#0B0B0D]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                  <canvas
                    ref={overlayCanvasRef}
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  />
                  {!cameraActive ? (
                    <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-white/70">
                      {cameraError || 'Camera preview inactive'}
                    </div>
                  ) : null}
                </div>
                {cameraError ? (
                  <p className="text-xs text-warning-ink">{cameraError}</p>
                ) : null}
                <label className="flex items-center gap-2 text-xs text-ink-muted">
                  <input type="checkbox" checked={debugScores} onChange={(event) => setDebugScores(event.target.checked)} />
                  Show best and second-best scores
                </label>
                {brainError ? (
                  <p className="text-xs text-absent-ink">{brainError}</p>
                ) : null}
              </div>
            ) : null}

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
                                        ? Math.max(record.minutesInClass, minPresentMinutes)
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
