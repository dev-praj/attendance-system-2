import {
  assertAssignmentScope,
  assertDepartmentScope,
  canEditSessionRecord,
  PermissionError,
  requireCapability,
} from '../auth/permissions';
import { assertNoError, requireSupabase } from '../lib/supabase';
import type {
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  Role,
  Section,
  Session,
  Student,
  Subject,
  Teacher,
  TeachingAssignment,
  User,
} from '../types/models';

export interface SessionSummary {
  session: Session;
  subjectName: string;
  subjectCode: string;
  sectionName: string;
  departmentCode: string;
  teacherName: string;
  presentCount: number;
  absentCount: number;
  unrecognisedCount: number;
  totalCount: number;
}

export interface SessionDetail {
  session: Session;
  assignment?: TeachingAssignment;
  subject?: Subject;
  section?: Section;
  teacher?: Teacher;
  records: Array<{ record: AttendanceRecord; student: Student }>;
}

function mapSession(row: {
  id: string;
  assignment_id: string;
  department_id: string;
  section_id: string;
  subject_id: string;
  teacher_id: string;
  date: string;
  start_time: string;
  duration_minutes: number;
  status: string;
  created_by_user_id: string | null;
  submitted_at: string | null;
}): Session {
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    departmentId: row.department_id,
    sectionId: row.section_id,
    subjectId: row.subject_id,
    teacherId: row.teacher_id,
    date: row.date,
    startTime: row.start_time,
    durationMinutes: row.duration_minutes,
    status: row.status as 'open' | 'submitted',
    createdByUserId: row.created_by_user_id ?? '',
    submittedAt: row.submitted_at ?? undefined,
  };
}

function mapRecord(row: {
  id: string;
  session_id: string;
  student_id: string;
  status: string;
  minutes_in_class: number;
  source: string;
  last_edited_by: string | null;
  last_edited_at: string | null;
}): AttendanceRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    studentId: row.student_id,
    status: row.status as AttendanceStatus,
    minutesInClass: row.minutes_in_class,
    source: row.source as 'auto' | 'manual',
    lastEditedBy: row.last_edited_by ?? undefined,
    lastEditedAt: row.last_edited_at ?? undefined,
  };
}

export async function listSessions(actor: User): Promise<SessionSummary[]> {
  const client = requireSupabase();
  let sesQuery = client
    .from('sessions')
    .select(
      'id, assignment_id, department_id, section_id, subject_id, teacher_id, date, start_time, duration_minutes, status, created_by_user_id, submitted_at',
    )
    .order('date', { ascending: false })
    .order('start_time', { ascending: false });

  if (actor.role === 'admin' && actor.departmentId) {
    sesQuery = sesQuery.eq('department_id', actor.departmentId);
  } else if (actor.role === 'teacher' && actor.teacherId) {
    sesQuery = sesQuery.eq('teacher_id', actor.teacherId);
  } else if (actor.role !== 'super_admin' && actor.role !== 'student') {
    throw new PermissionError();
  }

  const [sesRes, subsRes, secsRes, deptsRes, tchsRes, recsRes] = await Promise.all([
    sesQuery,
    client.from('subjects').select('id, code, name'),
    client.from('sections').select('id, name'),
    client.from('departments').select('id, code'),
    client.from('teachers').select('id, name'),
    client.from('attendance_records').select('session_id, status'),
  ]);
  assertNoError(sesRes.error, 'Failed to load sessions.');
  assertNoError(subsRes.error, 'Failed to load subjects.');
  assertNoError(secsRes.error, 'Failed to load sections.');
  assertNoError(deptsRes.error, 'Failed to load departments.');
  assertNoError(tchsRes.error, 'Failed to load teachers.');
  assertNoError(recsRes.error, 'Failed to load attendance records.');

  const subMap = new Map((subsRes.data ?? []).map((s) => [s.id, s]));
  const secMap = new Map((secsRes.data ?? []).map((s) => [s.id, s.name]));
  const deptMap = new Map((deptsRes.data ?? []).map((d) => [d.id, d.code]));
  const tchMap = new Map((tchsRes.data ?? []).map((t) => [t.id, t.name]));

  const recBySession = new Map<string, string[]>();
  for (const r of recsRes.data ?? []) {
    const arr = recBySession.get(r.session_id) ?? [];
    arr.push(r.status);
    recBySession.set(r.session_id, arr);
  }

  return (sesRes.data ?? []).map((row) => {
    const session = mapSession(row);
    const statuses = recBySession.get(session.id) ?? [];
    const sub = subMap.get(session.subjectId);
    return {
      session,
      subjectName: sub?.name ?? 'Unknown',
      subjectCode: sub?.code ?? '-',
      sectionName: secMap.get(session.sectionId) ?? '-',
      departmentCode: deptMap.get(session.departmentId) ?? '-',
      teacherName: tchMap.get(session.teacherId) ?? '-',
      presentCount: statuses.filter((s) => s === 'present').length,
      absentCount: statuses.filter((s) => s === 'absent').length,
      unrecognisedCount: statuses.filter((s) => s === 'unrecognised').length,
      totalCount: statuses.length,
    };
  });
}

export async function getSessionDetail(actor: User, sessionId: string): Promise<SessionDetail> {
  const client = requireSupabase();
  const { data: sesRow, error: sesErr } = await client
    .from('sessions')
    .select(
      'id, assignment_id, department_id, section_id, subject_id, teacher_id, date, start_time, duration_minutes, status, created_by_user_id, submitted_at',
    )
    .eq('id', sessionId)
    .single();
  assertNoError(sesErr, 'Session not found.');
  if (!sesRow) throw new Error('Session not found.');

  const session = mapSession(sesRow);
  if (actor.role === 'admin') {
    assertDepartmentScope(actor, session.departmentId);
  } else if (actor.role === 'teacher' && session.teacherId !== actor.teacherId) {
    throw new PermissionError('Access denied: this session belongs to another teacher.');
  }

  const [asgRes, subRes, secRes, tchRes, recsRes, stusRes] = await Promise.all([
    client
      .from('teaching_assignments')
      .select('id, department_id, teacher_id, subject_id, section_id, schedule_days, schedule_time')
      .eq('id', session.assignmentId)
      .maybeSingle(),
    client
      .from('subjects')
      .select('id, department_id, code, name, credits')
      .eq('id', session.subjectId)
      .maybeSingle(),
    client
      .from('sections')
      .select('id, department_id, name, semester')
      .eq('id', session.sectionId)
      .maybeSingle(),
    client
      .from('teachers')
      .select('id, employee_id, name, email, department_id, designation')
      .eq('id', session.teacherId)
      .maybeSingle(),
    client
      .from('attendance_records')
      .select(
        'id, session_id, student_id, status, minutes_in_class, source, last_edited_by, last_edited_at',
      )
      .eq('session_id', sessionId),
    client
      .from('students')
      .select(
        'id, usn, name, email, department_id, section_id, semester, face_registered, face_samples_count, face_registered_at',
      )
      .eq('section_id', session.sectionId),
  ]);
  assertNoError(recsRes.error, 'Failed to load session records.');
  assertNoError(stusRes.error, 'Failed to load students.');

  const stuMap = new Map<string, Student>();
  for (const s of stusRes.data ?? []) {
    stuMap.set(s.id, {
      id: s.id,
      usn: s.usn,
      name: s.name,
      email: s.email,
      departmentId: s.department_id,
      sectionId: s.section_id,
      semester: s.semester,
      faceRegistered: s.face_registered,
      faceSamplesCount: s.face_samples_count,
      faceRegisteredAt: s.face_registered_at ?? undefined,
    });
  }

  const records = (recsRes.data ?? [])
    .filter((r) => (actor.role === 'student' ? r.student_id === actor.studentId : true))
    .map((r) => ({ record: mapRecord(r), student: stuMap.get(r.student_id)! }))
    .filter((item) => Boolean(item.student))
    .sort((a, b) => a.student.usn.localeCompare(b.student.usn));

  return {
    session,
    assignment: asgRes.data
      ? {
          id: asgRes.data.id,
          departmentId: asgRes.data.department_id,
          teacherId: asgRes.data.teacher_id,
          subjectId: asgRes.data.subject_id,
          sectionId: asgRes.data.section_id,
          scheduleDays: asgRes.data.schedule_days ?? [],
          scheduleTime: asgRes.data.schedule_time,
        }
      : undefined,
    subject: subRes.data
      ? {
          id: subRes.data.id,
          departmentId: subRes.data.department_id,
          code: subRes.data.code,
          name: subRes.data.name,
          credits: subRes.data.credits,
        }
      : undefined,
    section: secRes.data
      ? {
          id: secRes.data.id,
          departmentId: secRes.data.department_id,
          name: secRes.data.name,
          semester: secRes.data.semester,
        }
      : undefined,
    teacher: tchRes.data
      ? {
          id: tchRes.data.id,
          employeeId: tchRes.data.employee_id,
          name: tchRes.data.name,
          email: tchRes.data.email,
          departmentId: tchRes.data.department_id,
          designation: tchRes.data.designation,
        }
      : undefined,
    records,
  };
}

export async function startAttendanceSession(
  actor: User,
  assignmentId: string,
): Promise<SessionDetail> {
  requireCapability(actor, 'mark_attendance');
  const client = requireSupabase();

  const { data: asgRow, error: asgErr } = await client
    .from('teaching_assignments')
    .select('id, department_id, teacher_id, subject_id, section_id, schedule_days, schedule_time')
    .eq('id', assignmentId)
    .single();
  assertNoError(asgErr, 'Teaching assignment not found.');
  if (!asgRow) throw new Error('Teaching assignment not found.');

  const asg: TeachingAssignment = {
    id: asgRow.id,
    departmentId: asgRow.department_id,
    teacherId: asgRow.teacher_id,
    subjectId: asgRow.subject_id,
    sectionId: asgRow.section_id,
    scheduleDays: asgRow.schedule_days ?? [],
    scheduleTime: asgRow.schedule_time,
  };
  assertAssignmentScope(actor, asg);

  const today = new Date().toISOString().slice(0, 10);
  const { data: existingOpen, error: openErr } = await client
    .from('sessions')
    .select('id')
    .eq('assignment_id', asg.id)
    .eq('date', today)
    .eq('status', 'open')
    .maybeSingle();
  assertNoError(openErr, 'Failed to check open sessions.');
  if (existingOpen?.id) {
    return getSessionDetail(actor, existingOpen.id);
  }

  const { data: createdSession, error: createErr } = await client
    .from('sessions')
    .insert({
      assignment_id: asg.id,
      department_id: asg.departmentId,
      section_id: asg.sectionId,
      subject_id: asg.subjectId,
      teacher_id: asg.teacherId,
      date: today,
      start_time: new Date().toTimeString().slice(0, 5),
      duration_minutes: 50,
      status: 'open',
      created_by_user_id: actor.id,
    })
    .select('id')
    .single();
  assertNoError(createErr, 'Failed to create attendance session.');
  if (!createdSession) throw new Error('Session was not returned by the database.');

  const { data: sectionStudents, error: stuErr } = await client
    .from('students')
    .select('id')
    .eq('section_id', asg.sectionId);
  assertNoError(stuErr, 'Failed to load section students.');

  if (sectionStudents && sectionStudents.length > 0) {
    const initialRecords = sectionStudents.map((stu) => ({
      session_id: createdSession.id,
      student_id: stu.id,
      status: 'absent',
      minutes_in_class: 0,
      source: 'auto',
    }));
    const { error: recErr } = await client.from('attendance_records').insert(initialRecords);
    assertNoError(recErr, 'Failed to initialize attendance records.');
  }

  return getSessionDetail(actor, createdSession.id);
}

export async function simulateLiveRecognitionTick(
  actor: User,
  sessionId: string,
  elapsedSimulatedMinutes: number,
): Promise<SessionDetail> {
  requireCapability(actor, 'mark_attendance');
  const client = requireSupabase();
  const detail = await getSessionDetail(actor, sessionId);
  if (detail.session.status !== 'open') {
    throw new Error('Session is already submitted and locked.');
  }
  if (!canEditSessionRecord(actor, detail.session.status, detail.session.departmentId, detail.assignment)) {
    throw new PermissionError();
  }

  const { data: settingsRow, error: setErr } = await client
    .from('system_settings')
    .select('min_present_minutes')
    .eq('id', 1)
    .single();
  assertNoError(setErr, 'Failed to load settings.');
  const minPresent = settingsRow?.min_present_minutes ?? 40;

  const updates: Array<{
    id: string;
    session_id: string;
    student_id: string;
    status: AttendanceStatus;
    minutes_in_class: number;
    source: 'auto' | 'manual';
  }> = [];

  detail.records.forEach(({ record, student }, idx) => {
    if (record.source === 'manual') return;
    let status = record.status;
    let minutes = record.minutesInClass;

    if (!student.faceRegistered) {
      if (idx % 3 === 0) {
        status = 'unrecognised';
        minutes = Math.min(elapsedSimulatedMinutes, Math.max(minutes, 12));
      }
    } else {
      const bucket = (idx + student.usn.charCodeAt(student.usn.length - 1)) % 10;
      if (bucket <= 7) {
        minutes = Math.min(50, elapsedSimulatedMinutes);
        status = minutes >= minPresent || elapsedSimulatedMinutes < minPresent ? 'present' : 'absent';
      } else if (bucket === 8) {
        minutes = Math.min(24, elapsedSimulatedMinutes);
        status = minutes >= minPresent ? 'present' : 'absent';
      } else {
        minutes = 0;
        status = 'absent';
      }
    }

    updates.push({
      id: record.id,
      session_id: sessionId,
      student_id: student.id,
      status,
      minutes_in_class: minutes,
      source: 'auto',
    });
  });

  if (updates.length > 0) {
    const { error: upErr } = await client
      .from('attendance_records')
      .upsert(updates, { onConflict: 'id' });
    assertNoError(upErr, 'Failed to update live attendance records.');
  }

  return getSessionDetail(actor, sessionId);
}

export async function updateOpenAttendanceRecord(
  actor: User,
  sessionId: string,
  recordId: string,
  status: AttendanceStatus,
  minutesInClass: number,
): Promise<void> {
  requireCapability(actor, 'mark_attendance');
  const client = requireSupabase();

  const detail = await getSessionDetail(actor, sessionId);
  if (detail.session.status !== 'open') {
    throw new PermissionError('Session is submitted and locked. Only an Admin can edit it with a reason.');
  }
  if (!canEditSessionRecord(actor, detail.session.status, detail.session.departmentId, detail.assignment)) {
    throw new PermissionError();
  }

  const { error } = await client
    .from('attendance_records')
    .update({
      status,
      minutes_in_class: Math.max(0, Math.min(180, Math.round(minutesInClass))),
      source: 'manual',
      last_edited_by: actor.name,
      last_edited_at: new Date().toISOString(),
    })
    .eq('id', recordId)
    .eq('session_id', sessionId);
  assertNoError(error, 'Failed to update attendance entry.');
}

export async function submitAttendanceSession(actor: User, sessionId: string): Promise<void> {
  requireCapability(actor, 'mark_attendance');
  const client = requireSupabase();

  const detail = await getSessionDetail(actor, sessionId);
  if (detail.session.status === 'submitted') return;
  if (!canEditSessionRecord(actor, 'open', detail.session.departmentId, detail.assignment)) {
    throw new PermissionError();
  }

  const { error } = await client
    .from('sessions')
    .update({ status: 'submitted', submitted_at: new Date().toISOString() })
    .eq('id', sessionId);
  assertNoError(error, 'Failed to submit attendance session.');
}

export async function submitAttendanceWithRecords(
  actor: User,
  sessionId: string,
  entries: Array<{
    id: string;
    studentId: string;
    status: AttendanceStatus;
    minutesInClass: number;
    source: 'auto' | 'manual';
  }>,
): Promise<void> {
  requireCapability(actor, 'mark_attendance');
  const client = requireSupabase();

  const detail = await getSessionDetail(actor, sessionId);
  if (detail.session.status === 'submitted') return;
  if (!canEditSessionRecord(actor, 'open', detail.session.departmentId, detail.assignment)) {
    throw new PermissionError();
  }

  const existingById = new Map(detail.records.map((r) => [r.record.id, r.record]));
  const nowIso = new Date().toISOString();

  const payload = entries.map((entry) => {
    const existing = existingById.get(entry.id);
    // Never overwrite a manual mark with an auto face-recognition result
    if (existing?.source === 'manual' && entry.source === 'auto') {
      return {
        id: existing.id,
        session_id: sessionId,
        student_id: existing.studentId,
        status: existing.status,
        minutes_in_class: Math.max(0, Math.min(180, Math.round(existing.minutesInClass))),
        source: 'manual' as const,
        last_edited_by: existing.lastEditedBy ?? actor.name,
        last_edited_at: existing.lastEditedAt ?? nowIso,
      };
    }

    return {
      id: entry.id,
      session_id: sessionId,
      student_id: entry.studentId,
      status: entry.status,
      minutes_in_class: Math.max(0, Math.min(180, Math.round(entry.minutesInClass))),
      source: entry.source,
      last_edited_by: entry.source === 'manual' ? actor.name : existing?.lastEditedBy ?? null,
      last_edited_at: entry.source === 'manual' ? nowIso : existing?.lastEditedAt ?? null,
    };
  });

  if (payload.length > 0) {
    const { error: recErr } = await client
      .from('attendance_records')
      .upsert(payload, { onConflict: 'id' });
    assertNoError(recErr, 'Failed to save attendance records.');
  }

  const { error: sessionErr } = await client
    .from('sessions')
    .update({ status: 'submitted', submitted_at: nowIso })
    .eq('id', sessionId);
  assertNoError(sessionErr, 'Failed to submit attendance session.');
}

export async function editSubmittedAttendanceRecord(
  actor: User,
  sessionId: string,
  recordId: string,
  status: AttendanceStatus,
  minutesInClass: number,
  reason: string,
): Promise<AuditLog> {
  requireCapability(actor, 'edit_submitted_attendance');
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw new Error('A reason is required for editing submitted attendance.');
  }

  const client = requireSupabase();
  const detail = await getSessionDetail(actor, sessionId);
  assertDepartmentScope(actor, detail.session.departmentId);

  const match = detail.records.find((r) => r.record.id === recordId);
  if (!match) throw new Error('Attendance record not found.');

  const oldValue = `${match.record.status} (${match.record.minutesInClass}m)`;
  const cleanMinutes = Math.max(0, Math.min(180, Math.round(minutesInClass)));
  const newValue = `${status} (${cleanMinutes}m)`;
  const nowIso = new Date().toISOString();

  const { error: recErr } = await client
    .from('attendance_records')
    .update({
      status,
      minutes_in_class: cleanMinutes,
      source: 'manual',
      last_edited_by: actor.name,
      last_edited_at: nowIso,
    })
    .eq('id', recordId)
    .eq('session_id', sessionId);
  assertNoError(recErr, 'Failed to update attendance record.');

  const { data: auditRow, error: audErr } = await client
    .from('audit_logs')
    .insert({
      session_id: sessionId,
      record_id: recordId,
      student_usn: match.student.usn,
      student_name: match.student.name,
      department_id: detail.session.departmentId,
      old_value: oldValue,
      new_value: newValue,
      reason: trimmedReason,
      actor_user_id: actor.id,
      actor_name: actor.name,
      actor_role: actor.role,
      timestamp: nowIso,
    })
    .select(
      'id, session_id, record_id, student_usn, student_name, department_id, old_value, new_value, reason, actor_user_id, actor_name, actor_role, timestamp',
    )
    .single();
  assertNoError(audErr, 'Attendance updated, but failed to write audit log.');
  if (!auditRow) throw new Error('Audit log entry was not returned by the database.');

  return {
    id: auditRow.id,
    sessionId: auditRow.session_id,
    recordId: auditRow.record_id,
    studentUsn: auditRow.student_usn,
    studentName: auditRow.student_name,
    departmentId: auditRow.department_id,
    oldValue: auditRow.old_value,
    newValue: auditRow.new_value,
    reason: auditRow.reason,
    actorUserId: auditRow.actor_user_id ?? '',
    actorName: auditRow.actor_name,
    actorRole: auditRow.actor_role as Role,
    timestamp: auditRow.timestamp,
  };
}
