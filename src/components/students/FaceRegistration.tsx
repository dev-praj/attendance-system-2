import { motion } from 'framer-motion';
import {
  Camera,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  VideoOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clearStudentFace, registerStudentFace } from '../../services/userService';
import type { Student, User } from '../../types/models';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';

const REQUIRED_SAMPLES = 5;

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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [flashCapture, setFlashCapture] = useState(false);
  // Previews stay in component state only; never persisted to localStorage
  const [samples, setSamples] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    setSavedSuccess(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API (getUserMedia) is unavailable here. You can still test with simulated captures.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). Retry camera access or test with simulated sample capture.`
          : 'Camera permission denied. Please retry.',
      );
    }
  };

  const captureSample = () => {
    if (samples.length >= REQUIRED_SAMPLES) return;
    setSavedSuccess(false);
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 120;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (cameraActive && videoRef.current && videoRef.current.readyState >= 2) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.fillStyle = '#141417';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#7B2FFF';
      ctx.beginPath();
      ctx.arc(80, 48, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FBF7FF';
      ctx.font = '12px sans-serif';
      ctx.fillText(`Sample #${samples.length + 1}`, 46, 98);
    }

    setFlashCapture(true);
    window.setTimeout(() => setFlashCapture(false), 180);
    setSamples((prev) => [...prev, canvas.toDataURL('image/jpeg', 0.7)]);
  };

  const retakeAll = () => {
    setSamples([]);
    setSavedSuccess(false);
    setError(null);
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      const updated = await registerStudentFace(actor, student.id, samples.length, consent);
      stopCamera();
      setSavedSuccess(true);
      setSamples([]);
      setConsent(false);
      pushToast(`Face registered for ${student.name}.`);
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save face status.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      const updated = await clearStudentFace(actor, student.id);
      setConfirmClear(false);
      setSavedSuccess(false);
      pushToast(`Face status reset for ${student.name}.`, 'info');
      onUpdated(updated);
    } finally {
      setSaving(false);
    }
  };

  const allCaptured = samples.length >= REQUIRED_SAMPLES;
  const frameCornerColor = allCaptured
    ? 'border-present'
    : cameraActive
      ? 'border-primary'
      : cameraError
        ? 'border-warning'
        : 'border-white/40';

  return (
    <div className="rounded-panel border border-border bg-surface-2/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-ink">Face registration</h3>
          <p className="text-xs text-ink-muted">
            Capture 5 samples locally. Only enrollment status is saved; images are never stored.
          </p>
        </div>
        <Badge tone={student.faceRegistered ? 'success' : 'warning'}>
          {student.faceRegistered ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Registered ({student.faceSamplesCount} samples)
            </>
          ) : (
            'Not registered'
          )}
        </Badge>
      </div>

      {!canEdit ? (
        <p className="mt-3 text-xs text-ink-muted">
          Your role has read-only access to face registration status.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Scanning frame reflecting real capture state */}
            <div className="relative aspect-video overflow-hidden rounded-control border border-border-strong bg-[#0B0B0D]">
              {cameraActive ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-4 text-center text-white/60">
                  <VideoOff className="mb-2 h-7 w-7" aria-hidden="true" />
                  <span className="text-xs">
                    {allCaptured
                      ? 'All 5 samples captured'
                      : cameraError
                        ? 'Camera offline — simulated capture ready'
                        : 'Camera preview inactive'}
                  </span>
                </div>
              )}

              {/* Corner guide markers reflecting state */}
              <div className="pointer-events-none absolute inset-4">
                <span className={`absolute left-0 top-0 h-5 w-5 rounded-tl border-l-2 border-t-2 transition-colors ${frameCornerColor}`} />
                <span className={`absolute right-0 top-0 h-5 w-5 rounded-tr border-r-2 border-t-2 transition-colors ${frameCornerColor}`} />
                <span className={`absolute bottom-0 left-0 h-5 w-5 rounded-bl border-b-2 border-l-2 transition-colors ${frameCornerColor}`} />
                <span className={`absolute bottom-0 right-0 h-5 w-5 rounded-br border-b-2 border-r-2 transition-colors ${frameCornerColor}`} />
              </div>

              {/* Brief capture flash */}
              {flashCapture ? (
                <motion.div
                  initial={{ opacity: 0.6 }}
                  animate={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="pointer-events-none absolute inset-0 bg-white"
                />
              ) : null}

              {/* State pill inside frame */}
              <div className="absolute left-3 top-3 rounded-full bg-[#0B0B0D]/85 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                {allCaptured
                  ? 'Ready to save'
                  : cameraActive
                    ? `Live · ${samples.length}/${REQUIRED_SAMPLES}`
                    : 'Standby'}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-ink">
                  <span>Captured samples</span>
                  <span className="tabular-nums text-ink-muted">
                    {samples.length} / {REQUIRED_SAMPLES}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {Array.from({ length: REQUIRED_SAMPLES }).map((_, i) => (
                    <motion.div
                      key={i}
                      animate={samples[i] ? { scale: [0.85, 1] } : undefined}
                      transition={{ duration: 0.18 }}
                      className={`flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[6px] border text-[11px] font-medium tabular-nums ${
                        samples[i]
                          ? 'border-present bg-present-soft text-present-ink'
                          : 'border-border-strong bg-surface text-ink-muted'
                      }`}
                    >
                      {samples[i] ? (
                        <img
                          src={samples[i]}
                          alt={`Sample ${i + 1}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        i + 1
                      )}
                    </motion.div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {!cameraActive ? (
                  <Button variant="secondary" size="sm" onClick={startCamera}>
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    {cameraError ? 'Retry camera' : 'Start camera'}
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" onClick={stopCamera}>
                    Stop camera
                  </Button>
                )}

                <Button
                  variant="primary"
                  size="sm"
                  onClick={captureSample}
                  disabled={allCaptured}
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Capture ({samples.length}/{REQUIRED_SAMPLES})
                </Button>

                {samples.length > 0 ? (
                  <Button variant="ghost" size="sm" onClick={retakeAll}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retake
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          {cameraError ? (
            <div className="rounded-control border border-warning/35 bg-warning-soft px-3 py-2 text-xs text-warning-ink">
              {cameraError}
            </div>
          ) : null}

          {savedSuccess ? (
            <div className="flex items-center gap-2 rounded-control border border-present/35 bg-present-soft px-3 py-2 text-xs font-medium text-present-ink">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              Face registration saved successfully.
            </div>
          ) : null}

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border-strong accent-primary"
            />
            <span>
              I confirm the student has given explicit consent to register facial recognition
              metadata for classroom attendance.
            </span>
          </label>

          {error ? (
            <p className="text-xs font-medium text-absent-ink">{error}</p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {student.faceRegistered ? (
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)} className="text-absent-ink hover:bg-absent-soft hover:text-absent-ink">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Reset face status
              </Button>
            ) : (
              <span />
            )}

            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              loading={saving}
              success={savedSuccess}
              disabled={!allCaptured || !consent}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {savedSuccess ? 'Saved' : 'Save registration'}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Reset face registration?"
        message={`Mark ${student.name} (${student.usn}) as not registered?`}
        confirmLabel="Reset status"
        destructive
        busy={saving}
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
