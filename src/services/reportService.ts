import {
  assertDepartmentScope,
  PermissionError,
  requireCapability,
} from '../auth/permissions';
import type { User } from '../types/models';
import { readDb } from './storage';

export interface DepartmentStat {
  departmentId: string;
  code: string;
  name: string;
  studentCount: number;
  teacherCount: number;
  sessionCount: number;
  attendancePct: number;
  belowThresholdCount: number;
}

export interface DailyTrendPoint {
  date: string;
  attendancePct: number;
  present: number;
  total: number;
}

export interface SuperAdminOverview {
  totalStudents: number;
  totalTeachers: number;
  totalSessions: number;
  overallAttendancePct: number;
  faceRegisteredPct: number;
  belowThresholdStudents: number;
  minAttendancePct: number;
  departmentStats: DepartmentStat[];
  dailyTrend: DailyTrendPoint[];
}

export async function getSuperAdminOverview(actor: User): Promise<SuperAdminOverview> {
  if (actor.role !== 'super_admin') throw new PermissionError();
  const db = await readDb();

  const sessionDeptMap = new Map(db.sessions.map((s) => [s.id, s.departmentId]));
  const sessionDateMap = new Map(db.sessions.map((s) => [s.id, s.date]));

  // Per-student attendance %
  const stuStats = new Map<string, { present: number; total: number }>();
  for (const r of db.records) {
    const cur = stuStats.get(r.studentId) ?? { present: 0, total: 0 };
    cur.total += 1;
    if (r.status === 'present') cur.present += 1;
    stuStats.set(r.studentId, cur);
  }

  const departmentStats: DepartmentStat[] = db.departments.map((dept) => {
    const deptStudents = db.students.filter((s) => s.departmentId === dept.id);
    const deptTeachers = db.teachers.filter((t) => t.departmentId === dept.id);
    const deptSessions = db.sessions.filter((s) => s.departmentId === dept.id);

    let present = 0;
    let total = 0;
    for (const r of db.records) {
      if (sessionDeptMap.get(r.sessionId) === dept.id) {
        total += 1;
        if (r.status === 'present') present += 1;
      }
    }

    const belowThresholdCount = deptStudents.filter((s) => {
      const st = stuStats.get(s.id);
      if (!st || st.total === 0) return false;
      return (st.present / st.total) * 100 < db.settings.minAttendancePct;
    }).length;

    return {
      departmentId: dept.id,
      code: dept.code,
      name: dept.name,
      studentCount: deptStudents.length,
      teacherCount: deptTeachers.length,
      sessionCount: deptSessions.length,
      attendancePct: total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
      belowThresholdCount,
    };
  });

  const dateAgg = new Map<string, { present: number; total: number }>();
  let totalPresent = 0;
  for (const r of db.records) {
    const date = sessionDateMap.get(r.sessionId);
    if (!date) continue;
    const agg = dateAgg.get(date) ?? { present: 0, total: 0 };
    agg.total += 1;
    if (r.status === 'present') {
      agg.present += 1;
      totalPresent += 1;
    }
    dateAgg.set(date, agg);
  }

  const dailyTrend: DailyTrendPoint[] = [...dateAgg.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, agg]) => ({
      date: date.slice(5),
      attendancePct: agg.total > 0 ? Math.round((agg.present / agg.total) * 1000) / 10 : 0,
      present: agg.present,
      total: agg.total,
    }));

  const faceRegisteredCount = db.students.filter((s) => s.faceRegistered).length;
  const belowThresholdStudents = departmentStats.reduce((sum, d) => sum + d.belowThresholdCount, 0);

  return {
    totalStudents: db.students.length,
    totalTeachers: db.teachers.length,
    totalSessions: db.sessions.length,
    overallAttendancePct:
      db.records.length > 0 ? Math.round((totalPresent / db.records.length) * 1000) / 10 : 0,
    faceRegisteredPct:
      db.students.length > 0 ? Math.round((faceRegisteredCount / db.students.length) * 1000) / 10 : 0,
    belowThresholdStudents,
    minAttendancePct: db.settings.minAttendancePct,
    departmentStats,
    dailyTrend,
  };
}

export interface StudentAttendanceRow {
  studentId: string;
  usn: string;
  name: string;
  departmentCode: string;
  sectionName: string;
  subjectCode?: string;
  subjectName?: string;
  presentSessions: number;
  totalSessions: number;
  attendancePct: number;
  avgMinutes: number;
}

export interface SubjectReportRow {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  sectionName: string;
  teacherName: string;
  sessionCount: number;
  attendancePct: number;
}

export interface DepartmentReportData {
  departmentId: string;
  departmentName: string;
  studentCount: number;
  teacherCount: number;
  sessionCount: number;
  overallAttendancePct: number;
  minAttendancePct: number;
  subjectRows: SubjectReportRow[];
  studentRows: StudentAttendanceRow[];
  dailyTrend: DailyTrendPoint[];
}

export async function getDepartmentReport(
  actor: User,
  requestedDeptId?: string,
): Promise<DepartmentReportData> {
  requireCapability(actor, 'view_reports');
  const db = await readDb();

  const deptId =
    actor.role === 'admin'
      ? actor.departmentId!
      : requestedDeptId || db.departments[0]?.id;
  if (!deptId) throw new Error('No department available.');
  assertDepartmentScope(actor, deptId);

  const dept = db.departments.find((d) => d.id === deptId);
  if (!dept) throw new Error('Department not found.');

  const deptStudents = db.students.filter((s) => s.departmentId === deptId);
  const deptTeachers = db.teachers.filter((t) => t.departmentId === deptId);
  const deptSessions = db.sessions.filter((s) => s.departmentId === deptId);
  const deptAssignments = db.assignments.filter((a) => a.departmentId === deptId);

  const sessionMap = new Map(deptSessions.map((s) => [s.id, s]));
  const secMap = new Map(db.sections.map((s) => [s.id, s]));
  const subMap = new Map(db.subjects.map((s) => [s.id, s]));
  const tchMap = new Map(db.teachers.map((t) => [t.id, t]));

  const deptRecords = db.records.filter((r) => sessionMap.has(r.sessionId));
  let totalPresent = 0;
  const dateAgg = new Map<string, { present: number; total: number }>();
  const stuAgg = new Map<string, { present: number; total: number; minutes: number }>();
  const asgAgg = new Map<string, { present: number; total: number; sessions: Set<string> }>();

  for (const r of deptRecords) {
    const ses = sessionMap.get(r.sessionId)!;
    if (r.status === 'present') totalPresent += 1;

    const dAgg = dateAgg.get(ses.date) ?? { present: 0, total: 0 };
    dAgg.total += 1;
    if (r.status === 'present') dAgg.present += 1;
    dateAgg.set(ses.date, dAgg);

    const sAgg = stuAgg.get(r.studentId) ?? { present: 0, total: 0, minutes: 0 };
    sAgg.total += 1;
    sAgg.minutes += r.minutesInClass;
    if (r.status === 'present') sAgg.present += 1;
    stuAgg.set(r.studentId, sAgg);

    const aAgg = asgAgg.get(ses.assignmentId) ?? { present: 0, total: 0, sessions: new Set() };
    aAgg.total += 1;
    aAgg.sessions.add(ses.id);
    if (r.status === 'present') aAgg.present += 1;
    asgAgg.set(ses.assignmentId, aAgg);
  }

  const subjectRows: SubjectReportRow[] = deptAssignments.map((asg) => {
    const agg = asgAgg.get(asg.id);
    return {
      subjectId: asg.subjectId,
      subjectCode: subMap.get(asg.subjectId)?.code ?? '-',
      subjectName: subMap.get(asg.subjectId)?.name ?? '-',
      sectionName: secMap.get(asg.sectionId)?.name ?? '-',
      teacherName: tchMap.get(asg.teacherId)?.name ?? '-',
      sessionCount: agg?.sessions.size ?? 0,
      attendancePct: agg && agg.total > 0 ? Math.round((agg.present / agg.total) * 1000) / 10 : 0,
    };
  });

  const studentRows: StudentAttendanceRow[] = deptStudents
    .map((stu) => {
      const agg = stuAgg.get(stu.id) ?? { present: 0, total: 0, minutes: 0 };
      return {
        studentId: stu.id,
        usn: stu.usn,
        name: stu.name,
        departmentCode: dept.code,
        sectionName: stu.sectionId ? secMap.get(stu.sectionId)?.name ?? '-' : 'Unassigned',
        presentSessions: agg.present,
        totalSessions: agg.total,
        attendancePct: agg.total > 0 ? Math.round((agg.present / agg.total) * 1000) / 10 : 0,
        avgMinutes: agg.total > 0 ? Math.round(agg.minutes / agg.total) : 0,
      };
    })
    .sort((a, b) => a.attendancePct - b.attendancePct);

  const dailyTrend: DailyTrendPoint[] = [...dateAgg.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, agg]) => ({
      date: date.slice(5),
      attendancePct: agg.total > 0 ? Math.round((agg.present / agg.total) * 1000) / 10 : 0,
      present: agg.present,
      total: agg.total,
    }));

  return {
    departmentId: dept.id,
    departmentName: dept.name,
    studentCount: deptStudents.length,
    teacherCount: deptTeachers.length,
    sessionCount: deptSessions.length,
    overallAttendancePct:
      deptRecords.length > 0 ? Math.round((totalPresent / deptRecords.length) * 1000) / 10 : 0,
    minAttendancePct: db.settings.minAttendancePct,
    subjectRows,
    studentRows,
    dailyTrend,
  };
}

export async function getTeacherLowAttendance(actor: User): Promise<{
  minAttendancePct: number;
  rows: StudentAttendanceRow[];
}> {
  if (actor.role !== 'teacher') throw new PermissionError();
  const db = await readDb();

  const myAssignments = db.assignments.filter((a) => a.teacherId === actor.teacherId);
  const mySessionMap = new Map(
    db.sessions.filter((s) => s.teacherId === actor.teacherId).map((s) => [s.id, s]),
  );
  const subMap = new Map(db.subjects.map((s) => [s.id, s]));
  const secMap = new Map(db.sections.map((s) => [s.id, s]));
  const deptMap = new Map(db.departments.map((d) => [d.id, d]));

  const rows: StudentAttendanceRow[] = [];
  for (const asg of myAssignments) {
    const secStudents = db.students.filter((s) => s.sectionId === asg.sectionId);
    const asgSessionIds = new Set(
      [...mySessionMap.values()].filter((s) => s.assignmentId === asg.id).map((s) => s.id),
    );
    const sub = subMap.get(asg.subjectId);
    const sec = secMap.get(asg.sectionId);

    for (const stu of secStudents) {
      const stuRecs = db.records.filter(
        (r) => r.studentId === stu.id && asgSessionIds.has(r.sessionId),
      );
      if (stuRecs.length === 0) continue;
      const present = stuRecs.filter((r) => r.status === 'present').length;
      const pct = Math.round((present / stuRecs.length) * 1000) / 10;
      if (pct < db.settings.minAttendancePct) {
        const avgMinutes = Math.round(
          stuRecs.reduce((sum, r) => sum + r.minutesInClass, 0) / stuRecs.length,
        );
        rows.push({
          studentId: stu.id,
          usn: stu.usn,
          name: stu.name,
          departmentCode: deptMap.get(stu.departmentId)?.code ?? '-',
          sectionName: sec?.name ?? '-',
          subjectCode: sub?.code ?? '-',
          subjectName: sub?.name ?? '-',
          presentSessions: present,
          totalSessions: stuRecs.length,
          attendancePct: pct,
          avgMinutes,
        });
      }
    }
  }

  rows.sort((a, b) => a.attendancePct - b.attendancePct);
  return { minAttendancePct: db.settings.minAttendancePct, rows };
}

export interface StudentSubjectSummary {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  attended: number;
  total: number;
  percentage: number;
  belowMinimum: boolean;
}

export interface StudentHistoryItem {
  recordId: string;
  sessionId: string;
  date: string;
  startTime: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  status: 'present' | 'absent' | 'unrecognised';
  minutesInClass: number;
}

export interface StudentOverviewData {
  student: {
    id: string;
    usn: string;
    name: string;
    email: string;
    departmentCode: string;
    departmentName: string;
    sectionName: string;
    semester: number;
    faceRegistered: boolean;
    faceSamplesCount: number;
  };
  minAttendancePct: number;
  minPresentMinutes: number;
  overallPct: number;
  totalAttended: number;
  totalClasses: number;
  isBelowMinimum: boolean;
  subjects: StudentSubjectSummary[];
  history: StudentHistoryItem[];
}

export async function getStudentOverview(actor: User): Promise<StudentOverviewData> {
  requireCapability(actor, 'view_own_attendance');
  const db = await readDb();
  const stu = db.students.find((s) => s.id === actor.studentId);
  if (!stu) throw new Error('Student profile not found.');

  const dept = db.departments.find((d) => d.id === stu.departmentId);
  const sec = stu.sectionId ? db.sections.find((s) => s.id === stu.sectionId) : undefined;
  const subMap = new Map(db.subjects.map((s) => [s.id, s]));
  const tchMap = new Map(db.teachers.map((t) => [t.id, t]));
  const sesMap = new Map(db.sessions.map((s) => [s.id, s]));

  const myRecords = db.records.filter((r) => r.studentId === stu.id);
  const history: StudentHistoryItem[] = [];
  const bySubject = new Map<string, { attended: number; total: number; teacherId: string }>();

  let totalAttended = 0;
  for (const r of myRecords) {
    const ses = sesMap.get(r.sessionId);
    if (!ses) continue;
    const sub = subMap.get(ses.subjectId);
    const tch = tchMap.get(ses.teacherId);
    if (r.status === 'present') totalAttended += 1;

    const cur = bySubject.get(ses.subjectId) ?? { attended: 0, total: 0, teacherId: ses.teacherId };
    cur.total += 1;
    if (r.status === 'present') cur.attended += 1;
    bySubject.set(ses.subjectId, cur);

    history.push({
      recordId: r.id,
      sessionId: ses.id,
      date: ses.date,
      startTime: ses.startTime,
      subjectCode: sub?.code ?? '-',
      subjectName: sub?.name ?? '-',
      teacherName: tch?.name ?? '-',
      status: r.status,
      minutesInClass: r.minutesInClass,
    });
  }

  history.sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`));

  const minPct = db.settings.minAttendancePct;
  const subjects: StudentSubjectSummary[] = [...bySubject.entries()].map(([subjectId, stat]) => {
    const sub = subMap.get(subjectId);
    const tch = tchMap.get(stat.teacherId);
    const percentage = stat.total > 0 ? Math.round((stat.attended / stat.total) * 1000) / 10 : 0;
    return {
      subjectId,
      subjectCode: sub?.code ?? '-',
      subjectName: sub?.name ?? '-',
      teacherName: tch?.name ?? '-',
      attended: stat.attended,
      total: stat.total,
      percentage,
      belowMinimum: percentage < minPct,
    };
  });

  const overallPct =
    history.length > 0 ? Math.round((totalAttended / history.length) * 1000) / 10 : 0;

  return {
    student: {
      id: stu.id,
      usn: stu.usn,
      name: stu.name,
      email: stu.email,
      departmentCode: dept?.code ?? '-',
      departmentName: dept?.name ?? '-',
      sectionName: sec?.name ?? 'Unassigned',
      semester: stu.semester,
      faceRegistered: stu.faceRegistered,
      faceSamplesCount: stu.faceSamplesCount,
    },
    minAttendancePct: minPct,
    minPresentMinutes: db.settings.minPresentMinutes,
    overallPct,
    totalAttended,
    totalClasses: history.length,
    isBelowMinimum: overallPct < minPct || subjects.some((s) => s.belowMinimum),
    subjects,
    history,
  };
}

export interface RollCallStudentItem {
  studentId: string;
  usn: string;
  name: string;
  departmentCode: string;
  sectionName: string;
  presentSessions: number;
  totalSessions: number;
  attendancePct: number;
  status: 'present' | 'warning' | 'absent';
  latestStatus: 'present' | 'warning' | 'absent';
  latestStatusLabel: string;
  latestMinutes: number;
  faceRegistered: boolean;
}

export async function listRollCallStudents(actor: User): Promise<{
  minAttendancePct: number;
  latestSessionLabel: string;
  items: RollCallStudentItem[];
}> {
  const db = await readDb();
  const minPct = db.settings.minAttendancePct;
  const deptMap = new Map(db.departments.map((d) => [d.id, d.code]));
  const secMap = new Map(db.sections.map((s) => [s.id, s.name]));
  const subMap = new Map(db.subjects.map((s) => [s.id, s.code]));

  let scopedStudents = db.students;
  let scopedSessions = db.sessions;

  if (actor.role === 'admin') {
    scopedStudents = db.students.filter((s) => s.departmentId === actor.departmentId);
    scopedSessions = db.sessions.filter((s) => s.departmentId === actor.departmentId);
  } else if (actor.role === 'teacher') {
    const myAsgs = db.assignments.filter((a) => a.teacherId === actor.teacherId);
    const mySecIds = new Set(myAsgs.map((a) => a.sectionId));
    scopedStudents = db.students.filter((s) => s.sectionId && mySecIds.has(s.sectionId));
    scopedSessions = db.sessions.filter((s) => s.teacherId === actor.teacherId);
  } else if (actor.role === 'student') {
    scopedStudents = db.students.filter((s) => s.id === actor.studentId);
    const stu = scopedStudents[0];
    scopedSessions = stu?.sectionId
      ? db.sessions.filter((s) => s.sectionId === stu.sectionId)
      : [];
  } else if (actor.role !== 'super_admin') {
    throw new PermissionError();
  }

  const scopedSessionIds = new Set(scopedSessions.map((s) => s.id));
  const sessionMap = new Map(scopedSessions.map((s) => [s.id, s]));

  // Find latest session date in scope so roll call reflects real latest session status
  const sortedSessions = [...scopedSessions].sort((a, b) =>
    `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`),
  );
  const latestGlobalSession = sortedSessions[0];
  const latestSessionLabel = latestGlobalSession
    ? `${latestGlobalSession.date} · ${subMap.get(latestGlobalSession.subjectId) ?? ''} (${secMap.get(latestGlobalSession.sectionId) ?? ''})`.trim()
    : 'No sessions recorded';

  const stuStats = new Map<string, { present: number; total: number }>();
  const latestRecordByStudent = new Map<
    string,
    { sortKey: string; status: 'present' | 'absent' | 'unrecognised'; minutes: number; sessionLabel: string }
  >();

  for (const r of db.records) {
    if (!scopedSessionIds.has(r.sessionId)) continue;
    const ses = sessionMap.get(r.sessionId);
    if (!ses) continue;

    const cur = stuStats.get(r.studentId) ?? { present: 0, total: 0 };
    cur.total += 1;
    if (r.status === 'present') cur.present += 1;
    stuStats.set(r.studentId, cur);

    const sortKey = `${ses.date}T${ses.startTime}`;
    const existingLatest = latestRecordByStudent.get(r.studentId);
    if (!existingLatest || sortKey > existingLatest.sortKey) {
      latestRecordByStudent.set(r.studentId, {
        sortKey,
        status: r.status,
        minutes: r.minutesInClass,
        sessionLabel: `${ses.date} ${subMap.get(ses.subjectId) ?? ''}`.trim(),
      });
    }
  }

  const items: RollCallStudentItem[] = [...scopedStudents]
    .sort((a, b) => a.usn.localeCompare(b.usn))
    .map((s) => {
      const stat = stuStats.get(s.id) ?? { present: 0, total: 0 };
      const pct = stat.total > 0 ? Math.round((stat.present / stat.total) * 1000) / 10 : 0;
      const status: 'present' | 'warning' | 'absent' =
        pct < minPct ? 'absent' : pct < minPct + 8 ? 'warning' : 'present';

      const latest = latestRecordByStudent.get(s.id);
      const latestStatus: 'present' | 'warning' | 'absent' = !latest
        ? 'warning'
        : latest.status === 'present'
          ? 'present'
          : latest.status === 'unrecognised'
            ? 'warning'
            : 'absent';
      const latestStatusLabel = !latest
        ? 'No record'
        : latest.status === 'present'
          ? 'Present'
          : latest.status === 'unrecognised'
            ? 'Late / unrecognised'
            : 'Absent';

      return {
        studentId: s.id,
        usn: s.usn,
        name: s.name,
        departmentCode: deptMap.get(s.departmentId) ?? '-',
        sectionName: s.sectionId ? secMap.get(s.sectionId) ?? '-' : 'Unassigned',
        presentSessions: stat.present,
        totalSessions: stat.total,
        attendancePct: pct,
        status,
        latestStatus,
        latestStatusLabel,
        latestMinutes: latest?.minutes ?? 0,
        faceRegistered: s.faceRegistered,
      };
    });

  return { minAttendancePct: minPct, latestSessionLabel, items };
}
