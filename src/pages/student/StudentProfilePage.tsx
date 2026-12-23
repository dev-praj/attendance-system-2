import { CheckCircle2, GraduationCap } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { getStudentOverview, type StudentOverviewData } from '../../services/reportService';

export function StudentProfilePage() {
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
      setError(err instanceof Error ? err.message : 'Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) return <LoadingState message="Loading profile..." />;
  if (error || !data) return <ErrorState message={error ?? 'No profile'} onRetry={load} />;

  const s = data.student;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student profile"
        description="Read-only academic and face enrollment record"
      />

      <div className="max-w-2xl rounded-panel border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-panel bg-primary-soft text-primary-ink">
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">{s.name}</h2>
              <p className="text-xs font-medium tabular-nums text-ink-muted">{s.usn}</p>
            </div>
          </div>

          <Badge tone={s.faceRegistered ? 'success' : 'warning'}>
            {s.faceRegistered ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Face registered ({s.faceSamplesCount} samples)
              </>
            ) : (
              'Face not registered'
            )}
          </Badge>
        </div>

        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-muted">Email</dt>
            <dd className="mt-0.5 font-medium text-ink">{s.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Department</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {s.departmentCode} — {s.departmentName}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Section</dt>
            <dd className="mt-0.5 font-medium text-ink">Section {s.sectionName}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Semester</dt>
            <dd className="mt-0.5 font-medium text-ink tabular-nums">Semester {s.semester}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Required minimum</dt>
            <dd className="mt-0.5 font-medium text-ink tabular-nums">{data.minAttendancePct}% overall</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Present threshold</dt>
            <dd className="mt-0.5 font-medium text-ink tabular-nums">{data.minPresentMinutes} minutes per session</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
