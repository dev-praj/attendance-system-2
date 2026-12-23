import { AlertTriangle, Calendar, Camera, CheckCircle2, Clock, ScanFace } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { PageHeader, StatCard } from '../../components/common/PageHeader';
import { RollCallGrid } from '../../components/common/RollCallGrid';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/StatusStates';
import { StudentDetailModal } from '../../components/students/StudentDetailModal';
import { listAssignments, listSections, listSubjects } from '../../services/academicService';
import { listSessions, type SessionSummary } from '../../services/attendanceService';
import { listDepartments } from '../../services/departmentService';
import { listRollCallStudents, type RollCallStudentItem } from '../../services/reportService';
import { listStudents } from '../../services/userService';
import type { Department, Section, Student, Subject, TeachingAssignment } from '../../types/models';

export function TeacherClassesPage() {
  const { user, dataVersion } = useAuth();
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [rollCall, setRollCall] = useState<RollCallStudentItem[]>([]);
  const [latestSessionLabel, setLatestSessionLabel] = useState('');
  const [minPct, setMinPct] = useState(75);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [asgs, subs, secs, depts, stus, ses, rc] = await Promise.all([
        listAssignments(user),
        listSubjects(user),
        listSections(user),
        listDepartments(user),
        listStudents(user),
        listSessions(user),
        listRollCallStudents(user),
      ]);
      setAssignments(asgs);
      setSubjects(subs);
      setSections(secs);
      setDepartments(depts);
      setStudents(stus);
      setSessions(ses);
      setRollCall(rc.items);
      setLatestSessionLabel(rc.latestSessionLabel);
      setMinPct(rc.minAttendancePct);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load your classes.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) return <LoadingState message="Loading today's classes..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const secMap = new Map(sections.map((s) => [s.id, s]));
  const today = new Date().toISOString().slice(0, 10);
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];

  const todaysClasses = assignments.filter((a) => a.scheduleDays.includes(weekday));
  const otherClasses = assignments.filter((a) => !a.scheduleDays.includes(weekday));
  const belowCount = rollCall.filter((i) => i.attendancePct < minPct).length;
  const avgPct =
    rollCall.length > 0
      ? Math.round((rollCall.reduce((s, r) => s + r.attendancePct, 0) / rollCall.length) * 10) / 10
      : 0;
  const facesPct =
    students.length > 0
      ? Math.round((students.filter((s) => s.faceRegistered).length / students.length) * 1000) / 10
      : 0;

  const renderCard = (a: TeachingAssignment, isToday: boolean) => {
    const sub = subMap.get(a.subjectId);
    const sec = secMap.get(a.sectionId);
    const todaySession = sessions.find(
      (s) => s.session.assignmentId === a.id && s.session.date === today,
    );

    return (
      <div
        key={a.id}
        className="flex flex-col justify-between rounded-panel border border-border bg-surface p-4"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-primary-ink">
                {sub?.code ?? '-'}
              </span>
              <h3 className="font-display mt-0.5 text-base font-semibold text-ink">
                {sub?.name ?? 'Subject'}
              </h3>
            </div>
            <Badge tone={isToday ? 'accent' : 'neutral'}>Section {sec?.name ?? '-'}</Badge>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {a.scheduleTime}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {a.scheduleDays.join(', ')}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          {todaySession ? (
            todaySession.session.status === 'submitted' ? (
              <Badge tone="success">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Submitted ({todaySession.presentCount}/{todaySession.totalCount})
              </Badge>
            ) : (
              <Badge tone="warning">Open session</Badge>
            )
          ) : (
            <span className="text-xs text-ink-muted">Not started today</span>
          )}

          <Link
            to={`/teacher/take-attendance/${a.id}`}
            className="uv-btn-primary inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium shadow-btn transition hover:brightness-105"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            {todaySession?.session.status === 'open' ? 'Resume' : 'Take attendance'}
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Today's classes"
        description={`Assigned schedule for ${today} (${weekday})`}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          variant="hero"
          label="Class attendance"
          value={`${avgPct}%`}
          countTo={avgPct}
          countDecimals={1}
          countSuffix="%"
          hint={`Across ${rollCall.length} students in your sections`}
        />
        <StatCard
          variant="below"
          label={`Below ${minPct}%`}
          value={belowCount}
          countTo={belowCount}
          hint="Students needing follow-up"
          icon={AlertTriangle}
        />
        <StatCard
          variant="faces"
          label="Faces registered"
          value={`${facesPct}%`}
          countTo={facesPct}
          countDecimals={1}
          countSuffix="%"
          hint={`${students.filter((s) => s.faceRegistered).length} of ${students.length} enrolled`}
          icon={ScanFace}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Scheduled today" value={todaysClasses.length} countTo={todaysClasses.length} />
        <StatCard label="Assigned classes" value={assignments.length} countTo={assignments.length} />
      </div>

      {rollCall.length > 0 ? (
        <RollCallGrid
          title="My students roll call"
          sessionLabel={latestSessionLabel}
          items={rollCall}
          minPct={minPct}
          onSelectStudent={(item) => {
            setSelectedStudent(students.find((s) => s.id === item.studentId) ?? null);
          }}
        />
      ) : null}

      {assignments.length === 0 ? (
        <EmptyState
          title="No assigned classes"
          description="Your department admin has not assigned any subjects or sections yet."
        />
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="font-display text-base font-semibold text-ink">
              Scheduled today ({todaysClasses.length})
            </h2>
            {todaysClasses.length === 0 ? (
              <EmptyState
                title="No classes scheduled today"
                description="You can still launch an extra session from your other assigned classes below."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {todaysClasses.map((a) => renderCard(a, true))}
              </div>
            )}
          </section>

          {otherClasses.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-display text-base font-semibold text-ink">
                Other assigned classes ({otherClasses.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {otherClasses.map((a) => renderCard(a, false))}
              </div>
            </section>
          ) : null}
        </>
      )}

      {user ? (
        <StudentDetailModal
          actor={user}
          student={selectedStudent}
          departments={departments}
          sections={sections}
          onClose={() => setSelectedStudent(null)}
          onUpdated={() => void load()}
        />
      ) : null}
    </div>
  );
}
