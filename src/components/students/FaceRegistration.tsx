import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, ShieldCheck, Trash2, VideoOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type BrainRegisterResponse, checkRegistrationFrame, registerFaceWithBrain } from '../../services/brain';
import { clearStudentFace, getStudentById } from '../../services/userService';
import type { Student, User } from '../../types/models';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';

const POSES = [
  { id: 'front', title: 'Look straight ahead', arrow: '↑' },
  { id: 'left', title: 'Turn slightly left', arrow: '←' },
  { id: 'right', title: 'Turn slightly right', arrow: '→' },
  { id: 'up', title: 'Tilt your chin up', arrow: '↗' },
  { id: 'down', title: 'Tilt your chin down', arrow: '↘' },
] as const;
const PER_POSE = 3;
const TOTAL_SAMPLES = POSES.length * PER_POSE;
const FRAME_INTERVAL_MS = 200;
const MAX_CANVAS_EDGE = 1280;

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function cropFrame(video: HTMLVideoElement): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = MAX_CANVAS_EDGE;
  canvas.height = 720;
  const sourceRatio = video.videoWidth / video.videoHeight;
  const targetRatio = canvas.width / canvas.height;
  const cropW = sourceRatio > targetRatio ? video.videoHeight * targetRatio : video.videoWidth;
  const cropH = sourceRatio > targetRatio ? video.videoHeight : video.videoWidth / targetRatio;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(video, (video.videoWidth - cropW) / 2, (video.videoHeight - cropH) / 2, cropW, cropH, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
}

function overlap(a: number[] | undefined, b: number[] | undefined): number {
  if (!a || !b) return 0;
  const [ax, ay, aw, ah] = a;
  const [bx, by, bw, bh] = b;
  const iw = Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx));
  const ih = Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
  return (iw * ih) / Math.max(1, aw * ah + bw * bh - iw * ih);
}

export function FaceRegistration({
  actor,
  student,
  canEdit,
  onUpdated,
}: {
  actor: User;
  student: Student;
  canEdit: boolean;
  onUpdated: (updated: Student) => void;
}) {
  const { pushToast } = useToast();
  const reduceMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runRef = useRef(0);
  const blobsRef = useRef<Blob[]>([]);
  const samplesRef = useRef<number[]>(Array(POSES.length).fill(0));
  const poseIndexRef = useRef(0);
  const previousBoxRef = useRef<number[] | undefined>();
  const steadyRef = useRef(0);
  const poseStartedRef = useRef(0);
  const savingRef = useRef(false);

  const [consent, setConsent] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [counts, setCounts] = useState<number[]>(Array(POSES.length).fill(0));
  const [poseIndex, setPoseIndex] = useState(0);
  const [hint, setHint] = useState('Tick consent, then start the guided scan.');
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [success, setSuccess] = useState(false);
  const [result, setResult] = useState<BrainRegisterResponse | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const stopCamera = useCallback(() => {
    runRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setScanning(false);
  }, []);

  useEffect(() => () => {
    runRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const saveScan = useCallback(async () => {
    if (blobsRef.current.length !== TOTAL_SAMPLES || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const saved = await registerFaceWithBrain(student.usn, blobsRef.current);
      const updated = await getStudentById(actor, student.id);
      setResult(saved);
      setSuccess(true);
      setScanning(false);
      stopCamera();
      setConsent(false);
      pushToast(`Saved ${saved.saved_embeddings} face samples for ${student.name}.`);
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the face scan. The previous registration is still in place.');
      stopCamera();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [actor, onUpdated, pushToast, stopCamera, student.id, student.name, student.usn]);

  const startScan = useCallback(async () => {
    if (!consent) {
      setError('Confirm student consent before starting the scan.');
      return;
    }
    setError(null);
    setSuccess(false);
    setResult(null);
    blobsRef.current = [];
    samplesRef.current = Array(POSES.length).fill(0);
    setCounts(Array(POSES.length).fill(0));
    setPoseIndex(0);
    poseIndexRef.current = 0;
    setHelp(false);
    steadyRef.current = 0;
    poseStartedRef.current = Date.now();
    const requestedRun = ++runRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, aspectRatio: { ideal: 16 / 9 } },
        audio: false,
      });
      if (runRef.current !== requestedRun) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const runId = requestedRun;
      setCameraActive(true);
      const video = videoRef.current;
      if (!video) throw new Error('Camera preview is unavailable.');
      video.srcObject = stream;
      await video.play();
      setScanning(true);
      setHint(POSES[0].title);

      while (runRef.current === runId) {
        const started = performance.now();
        if (!video.videoWidth || video.readyState < 2) {
          setHint('Starting camera…');
        } else {
          const frame = await cropFrame(video);
          if (!frame) throw new Error('Could not read a webcam frame.');
          const check = await checkRegistrationFrame(frame);
          if (runRef.current !== runId) break;
          const index = samplesRef.current.findIndex((count) => count < PER_POSE);
          if (index < 0) {
            await saveScan();
            break;
          }
          if (index !== poseIndexRef.current) {
            poseIndexRef.current = index;
            setPoseIndex(index);
            poseStartedRef.current = Date.now();
            setHelp(false);
            steadyRef.current = 0;
          }
          const target = POSES[index];
          if (Date.now() - poseStartedRef.current > check.limits.pose_timeout_seconds * 1000) setHelp(true);

          let feedback: string = target.title;
          if (check.face_count === 0) feedback = 'No face detected';
          else if (check.face_count > 1) feedback = 'Only one person';
          else if (check.width < check.limits.min_face_width) feedback = 'Move closer';
          else if (check.brightness < check.limits.min_brightness) feedback = 'More light';
          else if (check.brightness > check.limits.max_brightness) feedback = 'Less light';
          else if (check.sharpness < check.limits.min_sharpness) feedback = 'Hold still';
          else if (check.pose !== target.id) feedback = target.title;
          else if (!check.quality_ok) feedback = 'Hold still';

          const isValidPose = check.face_count === 1 && check.quality_ok && check.pose === target.id;
          steadyRef.current = isValidPose && overlap(previousBoxRef.current, check.box ?? undefined) >= check.limits.steady_iou
            ? steadyRef.current + 1
            : isValidPose ? 1 : 0;
          previousBoxRef.current = check.box ?? undefined;
          if (isValidPose && steadyRef.current >= check.limits.stable_frames) {
            const sample = await cropFrame(video);
            if (!sample) throw new Error('Could not capture a webcam frame.');
            blobsRef.current.push(sample);
            samplesRef.current[index] += 1;
            setCounts([...samplesRef.current]);
            steadyRef.current = 0;
            setHint(`Captured ${samplesRef.current[index]} of ${PER_POSE} · ${target.title}`);
            if (samplesRef.current[index] >= PER_POSE) {
              const nextIndex = samplesRef.current.findIndex((count) => count < PER_POSE);
              if (nextIndex < 0) {
                await saveScan();
                break;
              }
              setPoseIndex(nextIndex);
              poseIndexRef.current = nextIndex;
              poseStartedRef.current = Date.now();
              setHelp(false);
              setHint(POSES[nextIndex].title);
            }
          } else {
            setHint(feedback);
          }
        }
        await delay(Math.max(0, FRAME_INTERVAL_MS - (performance.now() - started)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the guided scan.');
      stopCamera();
    }
  }, [consent, saveScan, stopCamera]);

  const handleClear = async () => {
    setSaving(true);
    try {
      const updated = await clearStudentFace(actor, student.id);
      setConfirmClear(false);
      setSuccess(false);
      pushToast(`Face status reset for ${student.name}.`, 'info');
      onUpdated(updated);
    } finally {
      setSaving(false);
    }
  };

  const capturedCount = counts.reduce((sum, count) => sum + count, 0);
  const progress = capturedCount / TOTAL_SAMPLES;

  return (
    <div className="rounded-panel border border-border bg-surface-2/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-ink">Face registration</h3>
          <p className="text-xs text-ink-muted">Guided scan · 3 samples per pose · Images are never stored.</p>
        </div>
        <Badge tone={student.faceRegistered ? 'success' : 'warning'}>
          {student.faceRegistered ? <><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Registered ({student.faceSamplesCount} samples)</> : 'Not registered'}
        </Badge>
      </div>

      {!canEdit ? (
        <p className="mt-3 text-xs text-ink-muted">Your role has read-only access to face registration status.</p>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="relative aspect-video overflow-hidden rounded-control border border-border-strong bg-[#0B0B0D]">
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover [transform:scaleX(-1)]" />
              {!cameraActive ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-xs text-white/65"><VideoOff className="h-7 w-7" aria-hidden="true" />Camera preview inactive</div> : null}
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <ellipse cx="50" cy="52" rx="22" ry="37" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.2" strokeDasharray="2 1.5" />
                <motion.circle cx="50" cy="52" r="43" fill="none" stroke="#B8FF3C" strokeWidth="2.2" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - progress} transform="rotate(-90 50 52)" initial={false} animate={{ strokeDashoffset: 1 - progress }} transition={{ duration: reduceMotion ? 0 : 0.35 }} />
              </svg>
              {cameraActive ? <div className="absolute left-3 top-3 rounded-full bg-[#0B0B0D]/85 px-2.5 py-1 text-[11px] font-medium text-white">{hint}</div> : null}
              {help && scanning ? <div className="absolute bottom-3 left-3 right-3 rounded-control bg-[#0B0B0D]/85 px-3 py-2 text-[11px] text-white">Take your time. Move just a little, then hold still inside the oval.</div> : null}
            </div>

            <div className="flex flex-col justify-between gap-3">
              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-medium text-ink"><span>Pose scan</span><span className="tabular-nums text-ink-muted">{capturedCount} / {TOTAL_SAMPLES}</span></div>
                <div className="space-y-1.5">
                  {POSES.map((pose, index) => {
                    const done = counts[index] >= PER_POSE;
                    const active = index === poseIndex && scanning;
                    return <div key={pose.id} className={`flex items-center gap-3 rounded-control border px-3 py-2 text-xs transition-colors ${done ? 'border-present/40 bg-present-soft text-present-ink' : active ? 'border-primary/50 bg-primary-soft text-primary-ink' : 'border-border bg-surface text-ink-muted'}`}>
                      <span className="w-5 text-center text-base" aria-hidden="true">{pose.arrow}</span><span className="flex-1 font-medium">{pose.title}</span><span className="tabular-nums">{counts[index]}/{PER_POSE}</span>
                    </div>;
                  })}
                </div>
                <p className="mt-2 min-h-5 text-xs font-medium text-ink-muted" aria-live="polite">{cameraActive ? hint : 'The scan captures automatically when the pose is clear and steady.'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!scanning && !success ? <Button variant="primary" size="sm" onClick={blobsRef.current.length === TOTAL_SAMPLES ? saveScan : startScan} disabled={saving || (blobsRef.current.length !== TOTAL_SAMPLES && !consent)} loading={saving}><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />{blobsRef.current.length === TOTAL_SAMPLES ? 'Save scan' : error ? 'Retry scan' : 'Start scan'}</Button> : null}
                {scanning ? <Button variant="secondary" size="sm" onClick={() => { stopCamera(); setHint('Scan cancelled.'); }}>Cancel</Button> : null}
              </div>
            </div>
          </div>

          {error ? <div className="rounded-control border border-warning/35 bg-warning-soft px-3 py-2 text-xs text-warning-ink">{error}</div> : null}
          {success ? <motion.div initial={reduceMotion ? false : { scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-2 rounded-control border border-present/35 bg-present-soft px-3 py-2 text-xs font-medium text-present-ink"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Registration complete · {result?.saved_embeddings ?? TOTAL_SAMPLES} samples saved.</motion.div> : null}

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-muted">
            <input type="checkbox" checked={consent} disabled={scanning || saving} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-border-strong accent-primary" />
            <span>I confirm the student has given explicit consent to register facial recognition metadata for classroom attendance.</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {student.faceRegistered ? <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)} className="text-absent-ink hover:bg-absent-soft hover:text-absent-ink"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Reset face status</Button> : <span />}
            {success ? <span className="text-xs text-ink-muted">Scan finished automatically.</span> : null}
          </div>
        </div>
      )}

      <ConfirmDialog open={confirmClear} title="Reset face registration?" message={`Mark ${student.name} (${student.usn}) as not registered?`} confirmLabel="Reset status" destructive busy={saving} onConfirm={handleClear} onCancel={() => setConfirmClear(false)} />
    </div>
  );
}
