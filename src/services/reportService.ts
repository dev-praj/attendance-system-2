import {
  assertDepartmentScope,
  PermissionError,
  requireCapability,
} from '../auth/permissions';
import { assertNoError, requireSupabase } from '../lib/supabase';
import type { User } from '../types/models';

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
  const client = requireSupabase();

  const [deptsRes, stusRes, tchsRes, sesRes, recsRes, setRes] = await Promise.all([
    client.from('departments').select('id, code, name').order('code'),
    client.from('students').select('id, department_id, face_registered'),
    client.from('teachers').select('id, department_id'),
    client.from('sessions').select('id, department_id, date'),
    client.from('attendance_records').select('session_id, student_id, status'),
    client.from('system_settings').select('min_attendance_pct').eq('id', 1).single(),
  ]);
  assertNoError(deptsRes.error, 'Failed to load departments.');
  assertNoError(stusRes.error, 'Failed to load students.');
  assertNoError(tchsRes.error, 'Failed to load teachers.');
  assertNoError(sesRes.error, 'Failed to load sessions.');
  assertNoError(recsRes.error, 'Failed to load attendance records.');

  const departments = deptsRes.data ?? [];
  const students = stusRes.data ?? [];
  const teachers = tchsRes.data ?? [];
  const sessions = sesRes.data ?? [];
  const records = recsRes.data ?? [];
  const minPct = setRes.data?.min_attendance_pct ?? 75;

  const sessionDeptMap = new Map(sessions.map((s) => [s.id, s.department_id]));
  const sessionDateMap = new Map(sessions.map((s) => [s.id, s.date]));

  const stuStats = new Map<string, { present: number; total: number }>();
  for (const r of records) {
    const cur = stuStats.get(r.student_id) ?? { present: 0, total: 0 };
    cur.total += 1;
    if (r.status === 'present') cur.present += 1;
    stuStats.set(r.student_id, cur);
  }

  const departmentStats: DepartmentStat[] = departments.map((dept) => {
    const deptStudents = students.filter((s) => s.department_id === dept.id);
    const deptTeachers = teachers.filter((t) => t.department_id === dept.id);
    const deptSessions = sessions.filter((s) => s.department_id === dept.id);

    let present = 0;
    let total = 0;
    for (const r of records) {
      if (sessionDeptMap.get(r.session_id) === dept.id) {
        total += 1;
        if (r.status === 'present') present += 1;
      }
    }

    const belowThresholdCount = deptStudents.filter((s) => {
      const st = stuStats.get(s.id);
      if (!st || st.total === 0) return false;
      return (st.present / st.total) * 100 < minPct;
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
  for (const r of records) {
    const date = sessionDateMap.get(r.session_id);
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

  const faceRegisteredCount = students.filter((s) => s.face_registered).length;
  const belowThresholdStudents = departmentStats.reduce((sum, d) => sum + d.belowThresholdCount, 0);

  return {
    totalStudents: students.length,
    totalTeachers: teachers.length,
    totalSessions: sessions.length,
    overallAttendancePct: records.length > 0 ? Math.round((totalPresent / records.length) * 1000) / 10 : 0,
    faceRegisteredPct: students.length > 0 ? Math.round((faceRegisteredCount / students.length) * 1000) / 10 : 0,
    belowThresholdStudents,
    minAttendancePct: minPct,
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
  const client = requireSupabase();

  const { data: depts, error: dErr } = await client
    .from('departments')
    .select('id, code, name')
    .order('code');
  assertNoError(dErr, 'Failed to load departments.');

  const deptId =
    actor.role === 'admin' ? actor.departmentId! : requestedDeptId || depts?.[0]?.id;
  if (!deptId) {
    throw new Error('No departments found yet. Add a department first.');
  }
  assertDepartmentScope(actor, deptId);

  const dept = (depts ?? []).find((d) => d.id === deptId);
  if (!dept) throw new Error('Department not found.');

  const [stusRes, tchsRes, secsRes, subsRes, asgsRes, sesRes, recsRes, setRes] =
    await Promise.all([
      client.from('students').select('id, usn, name, section_id').eq('department_id', deptId),
      client.from('teachers').select('id, name').eq('department_id', deptId),
      client.from('sections').select('id, name').eq('department_id', deptId),
      client.from('subjects').select('id, code, name').eq('department_id', deptId),
      client
        .from('teaching_assignments')
        .select('id, teacher_id, subject_id, section_id')
        .eq('department_id', deptId),
      client.from('sessions').select('id, assignment_id, date').eq('department_id', deptId),
      client.from('attendance_records').select('session_id, student_id, status, minutes_in_class'),
      client.from('system_settings').select('min_attendance_pct').eq('id', 1).single(),
    ]);

  assertNoError(stusRes.error, 'Failed to load students.');
  assertNoError(sesRes.error, 'Failed to load sessions.');
  assertNoError(recsRes.error, 'Failed to load attendance records.');

  const deptStudents = stusRes.data ?? [];
  const deptTeachers = tchsRes.data ?? [];
  const deptSessions = sesRes.data ?? [];
  const deptAssignments = asgsRes.data ?? [];
  const minPct = setRes.data?.min_attendance_pct ?? 75;

  const sessionMap = new Map(deptSessions.map((s) => [s.id, s]));
  const secMap = new Map((secsRes.data ?? []).map((s) => [s.id, s.name]));
  const subMap = new Map((subsRes.data ?? []).map((s) => [s.id, s]));
  const tchMap = new Map(deptTeachers.map((t) => [t.id, t.name]));

  const deptRecords = (recsRes.data ?? []).filter((r) => sessionMap.has(r.session_id));
  let totalPresent = 0;
  const dateAgg = new Map<string, { present: number; total: number }>();
  const stuAgg = new Map<string, { present: number; total: number; minutes: number }>();
  const asgAgg = new Map<string, { present: number; total: number; sessions: Set<string> }>();

  for (const r of deptRecords) {
    const ses = sessionMap.get(r.session_id)!;
    if (r.status === 'present') totalPresent += 1;

    const dAgg = dateAgg.get(ses.date) ?? { present: 0, total: 0 };
    dAgg.total += 1;
    if (r.status === 'present') dAgg.present += 1;
    dateAgg.set(ses.date, dAgg);

    const sAgg = stuAgg.get(r.student_id) ?? { present: 0, total: 0, minutes: 0 };
    sAgg.total += 1;
    sAgg.minutes += r.minutes_in_class;
    if (r.status === 'present') sAgg.present += 1;
    stuAgg.set(r.student_id, sAgg);

    const aAgg = asgAgg.get(ses.assignment_id) ?? { present: 0, total: 0, sessions: new Set() };
    aAgg.total += 1;
    aAgg.sessions.add(ses.id);
    if (r.status === 'present') aAgg.present += 1;
    asgAgg.set(ses.assignment_id, aAgg);
  }

  const subjectRows: SubjectReportRow[] = deptAssignments.map((asg) => {
    const agg = asgAgg.get(asg.id);
    const sub = subMap.get(asg.subject_id);
    return {
      subjectId: asg.subject_id,
      subjectCode: sub?.code ?? '-',
      subjectName: sub?.name ?? '-',
      sectionName: secMap.get(asg.section_id) ?? '-',
      teacherName: tchMap.get(asg.teacher_id) ?? '-',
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
        sectionName: stu.section_id ? secMap.get(stu.section_id) ?? '-' : 'Unassigned',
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
    minAttendancePct: minPct,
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
  const client = requireSupabase();

  const [asgsRes, sesRes, stusRes, recsRes, subsRes, secsRes, deptsRes, setRes] =
    await Promise.all([
      client
        .from('teaching_assignments')
        .select('id, subject_id, section_id')
        .eq('teacher_id', actor.teacherId ?? ''),
      client
        .from('sessions')
        .select('id, assignment_id')
        .eq('teacher_id', actor.teacherId ?? ''),
      client.from('students').select('id, usn, name, department_id, section_id'),
      client.from('attendance_records').select('session_id, student_id, status, minutes_in_class'),
      client.from('subjects').select('id, code, name'),
      client.from('sections').select('id, name'),
      client.from('departments').select('id, code'),
      client.from('system_settings').select('min_attendance_pct').eq('id', 1).single(),
    ]);

  assertNoError(asgsRes.error, 'Failed to load teaching assignments.');
  assertNoError(sesRes.error, 'Failed to load sessions.');
  assertNoError(stusRes.error, 'Failed to load students.');
  assertNoError(recsRes.error, 'Failed to load attendance records.');

  const minPct = setRes.data?.min_attendance_pct ?? 75;
  const subMap = new Map((subsRes.data ?? []).map((s) => [s.id, s]));
  const secMap = new Map((secsRes.data ?? []).map((s) => [s.id, s.name]));
  const deptMap = new Map((deptsRes.data ?? []).map((d) => [d.id, d.code]));
  const students = stusRes.data ?? [];
  const sessions = sesRes.data ?? [];
  const records = recsRes.data ?? [];

  const rows: StudentAttendanceRow[] = [];
  for (const asg of asgsRes.data ?? []) {
    const secStudents = students.filter((s) => s.section_id === asg.section_id);
    const asgSessionIds = new Set(
      sessions.filter((s) => s.assignment_id === asg.id).map((s) => s.id),
    );
    const sub = subMap.get(asg.subject_id);
    const secName = secMap.get(asg.section_id) ?? '-';

    for (const stu of secStudents) {
      const stuRecs = records.filter(
        (r) => r.student_id === stu.id && asgSessionIds.has(r.session_id),
      );
      if (stuRecs.length === 0) continue;
      const present = stuRecs.filter((r) => r.status === 'present').length;
      const pct = Math.round((present / stuRecs.length) * 1000) / 10;
      if (pct < minPct) {
        const avgMinutes = Math.round(
          stuRecs.reduce((sum, r) => sum + r.minutes_in_class, 0) / stuRecs.length,
        );
        rows.push({
          studentId: stu.id,
          usn: stu.usn,
          name: stu.name,
          departmentCode: deptMap.get(stu.department_id) ?? '-',
          sectionName: secName,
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
  return { minAttendancePct: minPct, rows };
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
  const client = requireSupabase();

  const { data: stu, error: stuErr } = await client
    .from('students')
    .select(
      'id, usn, name, email, department_id, section_id, semester, face_registered, face_samples_count',
    )
    .eq('id', actor.studentId ?? '')
    .single();
  assertNoError(stuErr, 'Student profile not found.');
  if (!stu) throw new Error('Student profile not found.');

  const [deptRes, secRes, subsRes, tchsRes, sesRes, recsRes, setRes] = await Promise.all([
    client.from('departments').select('id, code, name').eq('id', stu.department_id).maybeSingle(),
    stu.section_id
      ? client.from('sections').select('id, name').eq('id', stu.section_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    client.from('subjects').select('id, code, name'),
    client.from('teachers').select('id, name'),
    client.from('sessions').select('id, subject_id, teacher_id, date, start_time'),
    client
      .from('attendance_records')
      .select('id, session_id, status, minutes_in_class')
      .eq('student_id', stu.id),
    client
      .from('system_settings')
      .select('min_attendance_pct, min_present_minutes')
      .eq('id', 1)
      .single(),
  ]);

  assertNoError(recsRes.error, 'Failed to load attendance history.');
  const minPct = setRes.data?.min_attendance_pct ?? 75;
  const minMinutes = setRes.data?.min_present_minutes ?? 40;

  const subMap = new Map((subsRes.data ?? []).map((s) => [s.id, s]));
  const tchMap = new Map((tchsRes.data ?? []).map((t) => [t.id, t.name]));
  const sesMap = new Map((sesRes.data ?? []).map((s) => [s.id, s]));

  const history: StudentHistoryItem[] = [];
  const bySubject = new Map<string, { attended: number; total: number; teacherId: string }>();

  let totalAttended = 0;
  for (const r of recsRes.data ?? []) {
    const ses = sesMap.get(r.session_id);
    if (!ses) continue;
    const sub = subMap.get(ses.subject_id);
    if (r.status === 'present') totalAttended += 1;

    const cur = bySubject.get(ses.subject_id) ?? { attended: 0, total: 0, teacherId: ses.teacher_id };
    cur.total += 1;
    if (r.status === 'present') cur.attended += 1;
    bySubject.set(ses.subject_id, cur);

    history.push({
      recordId: r.id,
      sessionId: ses.id,
      date: ses.date,
      startTime: ses.start_time,
      subjectCode: sub?.code ?? '-',
      subjectName: sub?.name ?? '-',
      teacherName: tchMap.get(ses.teacher_id) ?? '-',
      status: r.status as 'present' | 'absent' | 'unrecognised',
      minutesInClass: r.minutes_in_class,
    });
  }

  history.sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`));

  const subjects: StudentSubjectSummary[] = [...bySubject.entries()].map(([subjectId, stat]) => {
    const sub = subMap.get(subjectId);
    const percentage = stat.total > 0 ? Math.round((stat.attended / stat.total) * 1000) / 10 : 0;
    return {
      subjectId,
      subjectCode: sub?.code ?? '-',
      subjectName: sub?.name ?? '-',
      teacherName: tchMap.get(stat.teacherId) ?? '-',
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
      departmentCode: deptRes.data?.code ?? '-',
      departmentName: deptRes.data?.name ?? '-',
      sectionName: secRes.data?.name ?? 'Unassigned',
      semester: stu.semester,
      faceRegistered: stu.face_registered,
      faceSamplesCount: stu.face_samples_count,
    },
    minAttendancePct: minPct,
    minPresentMinutes: minMinutes,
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
  const client = requireSupabase();
  const [deptsRes, secsRes, subsRes, stusRes, sesRes, recsRes, setRes] = await Promise.all([
    client.from('departments').select('id, code'),
    client.from('sections').select('id, name'),
    client.from('subjects').select('id, code'),
    client
      .from('students')
      .select('id, usn, name, department_id, section_id, face_registered')
      .order('usn'),
    client.from('sessions').select('id, subject_id, section_id, department_id, teacher_id, date, start_time'),
    client.from('attendance_records').select('session_id, student_id, status, minutes_in_class'),
    client.from('system_settings').select('min_attendance_pct').eq('id', 1).single(),
  ]);

  assertNoError(stusRes.error, 'Failed to load students.');
  assertNoError(sesRes.error, 'Failed to load sessions.');
  assertNoError(recsRes.error, 'Failed to load attendance records.');

  const minPct = setRes.data?.min_attendance_pct ?? 75;
  const deptMap = new Map((deptsRes.data ?? []).map((d) => [d.id, d.code]));
  const secMap = new Map((secsRes.data ?? []).map((s) => [s.id, s.name]));
  const subMap = new Map((subsRes.data ?? []).map((s) => [s.id, s.code]));

  const scopedStudents = stusRes.data ?? [];
  const scopedSessions = sesRes.data ?? [];
  const scopedSessionIds = new Set(scopedSessions.map((s) => s.id));
  const sessionMap = new Map(scopedSessions.map((s) => [s.id, s]));

  const sortedSessions = [...scopedSessions].sort((a, b) =>
    `${b.date}T${b.start_time}`.localeCompare(`${a.date}T${a.start_time}`),
  );
  const latestGlobalSession = sortedSessions[0];
  const latestSessionLabel = latestGlobalSession
    ? `${latestGlobalSession.date} · ${subMap.get(latestGlobalSession.subject_id) ?? ''} (${secMap.get(latestGlobalSession.section_id) ?? ''})`.trim()
    : 'No sessions recorded';

  const stuStats = new Map<string, { present: number; total: number }>();
  const latestRecordByStudent = new Map<
    string,
    { sortKey: string; status: string; minutes: number }
  >();

  for (const r of recsRes.data ?? []) {
    if (!scopedSessionIds.has(r.session_id)) continue;
    const ses = sessionMap.get(r.session_id);
    if (!ses) continue;

    const cur = stuStats.get(r.student_id) ?? { present: 0, total: 0 };
    cur.total += 1;
    if (r.status === 'present') cur.present += 1;
    stuStats.set(r.student_id, cur);

    const sortKey = `${ses.date}T${ses.start_time}`;
    const existingLatest = latestRecordByStudent.get(r.student_id);
    if (!existingLatest || sortKey > existingLatest.sortKey) {
      latestRecordByStudent.set(r.student_id, {
        sortKey,
        status: r.status,
        minutes: r.minutes_in_class,
      });
    }
  }

  const items: RollCallStudentItem[] = scopedStudents.map((s) => {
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
      departmentCode: deptMap.get(s.department_id) ?? '-',
      sectionName: s.section_id ? secMap.get(s.section_id) ?? '-' : 'Unassigned',
      presentSessions: stat.present,
      totalSessions: stat.total,
      attendancePct: pct,
      status,
      latestStatus,
      latestStatusLabel,
      latestMinutes: latest?.minutes ?? 0,
      faceRegistered: s.face_registered,
    };
  });

  if (actor.role !== 'super_admin' && actor.role !== 'admin' && actor.role !== 'teacher' && actor.role !== 'student') {
    throw new PermissionError();
  }

  return { minAttendancePct: minPct, latestSessionLabel, items };
}
