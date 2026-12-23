import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { listSections } from '../../services/academicService';
import { listRollCallStudents, type RollCallStudentItem } from '../../services/reportService';
import { listStudents } from '../../services/userService';
import type { Section, Student } from '../../types/models';

export function TeacherStudentsPage() {
  const { user, dataVersion } = useAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [statsByStudent, setStatsByStudent] = useState<Record<string, RollCallStudentItem>>({});
  const [minAttendancePct, setMinAttendancePct] = useState(75);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [stus, secs, rc] = await Promise.all([
        listStudents(user),
        listSections(user),
        listRollCallStudents(user),
      ]);
      setStudents(stus);
      setSections(secs);
      setMinAttendancePct(rc.minAttendancePct);
      const map: Record<string, RollCallStudentItem> = {};
      for (const item of rc.items) map[item.studentId] = item;
      setStatsByStudent(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const secMap = new Map(sections.map((s) => [s.id, s]));

  const columns: ColumnDef<Student>[] = [
    {
      key: 'usn',
      header: 'USN',
      sortValue: (r) => r.usn,
      csvValue: (r) => r.usn,
      render: (r) => <span className="text-xs font-semibold tabular-nums">{r.usn}</span>,
    },
    {
      key: 'name',
      header: 'Student name',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-medium text-ink">{r.name}</span>,
    },
    {
      key: 'email',
      header: 'Email',
      csvValue: (r) => r.email,
      render: (r) => <span className="text-xs text-ink-muted">{r.email}</span>,
    },
    {
      key: 'section',
      header: 'Section',
      sortValue: (r) => (r.sectionId ? secMap.get(r.sectionId)?.name ?? '' : ''),
      csvValue: (r) => (r.sectionId ? secMap.get(r.sectionId)?.name ?? '' : ''),
      render: (r) => (
        <Badge tone="neutral">
          Section {r.sectionId ? secMap.get(r.sectionId)?.name ?? '-' : '-'}
        </Badge>
      ),
    },
    {
      key: 'attendancePct',
      header: 'Attendance %',
      sortValue: (r) => statsByStudent[r.id]?.attendancePct ?? -1,
      csvValue: (r) => {
        const st = statsByStudent[r.id];
        return st && st.totalSessions > 0 ? `${st.attendancePct}%` : '-';
      },
      render: (r) => {
        const st = statsByStudent[r.id];
        if (!st || st.totalSessions === 0) {
          return <span className="text-xs text-ink-muted">No classes</span>;
        }
        const tone =
          st.attendancePct < minAttendancePct
            ? 'danger'
            : st.attendancePct < minAttendancePct + 8
              ? 'warning'
              : 'success';
        return (
          <div className="flex items-center gap-2">
            <Badge tone={tone}>{st.attendancePct}%</Badge>
            <span className="text-xs tabular-nums text-ink-muted">
              {st.presentSessions}/{st.totalSessions}
            </span>
          </div>
        );
      },
    },
    {
      key: 'face',
      header: 'Face status',
      sortValue: (r) => (r.faceRegistered ? 'Registered' : 'Not registered'),
      csvValue: (r) => (r.faceRegistered ? 'Registered' : 'Not registered'),
      render: (r) => (
        <Badge tone={r.faceRegistered ? 'success' : 'warning'}>
          {r.faceRegistered ? 'Registered' : 'Not registered'}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="My students"
        description="Students enrolled in your assigned sections (read-only)"
      />

      {loading ? (
        <LoadingState message="Loading students..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={students}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search students by USN or name..."
          searchText={(r) => `${r.usn} ${r.name} ${r.email}`}
          filters={[
            {
              id: 'section',
              label: 'Sections',
              options: sections.map((s) => ({ label: `Section ${s.name}`, value: s.id })),
              predicate: (r, val) => r.sectionId === val,
            },
            {
              id: 'standing',
              label: 'Standing',
              options: [
                { label: `Below ${minAttendancePct}%`, value: 'low' },
                { label: `${minAttendancePct}% and above`, value: 'ok' },
              ],
              predicate: (r, val) => {
                const st = statsByStudent[r.id];
                if (!st || st.totalSessions === 0) return false;
                return val === 'low'
                  ? st.attendancePct < minAttendancePct
                  : st.attendancePct >= minAttendancePct;
              },
            },
          ]}
          exportFilename="my-students.csv"
        />
      )}
    </div>
  );
}
