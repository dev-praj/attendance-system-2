import {
  assertAssignmentScope,
  assertDepartmentScope,
  canEditSessionRecord,
  PermissionError,
  requireCapability,
} from '../auth/permissions';
import type {
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  Section,
  Session,
  Student,
  Subject,
  Teacher,
  TeachingAssignment,
  User,
} from '../types/models';
import { nextId, readDb, writeDb } from './storage';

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

export async function listSessions(actor: User): Promise<SessionSummary[]> {
  const db = await readDb();
  let scoped = db.sessions;

  if (actor.role === 'admin') {
    scoped = scoped.filter((s) => s.departmentId === actor.departmentId);
  } else if (actor.role === 'teacher') {
    scoped = scoped.filter((s) => s.teacherId === actor.teacherId);
  } else if (actor.role === 'student') {
    const stu = db.students.find((s) => s.id === actor.studentId);
    scoped = stu?.sectionId ? scoped.filter((s) => s.sectionId === stu.sectionId) : [];
  } else if (actor.role !== 'super_admin') {
    throw new PermissionError();
  }

  const subMap = new Map(db.subjects.map((s) => [s.id, s]));
  const secMap = new Map(db.sections.map((s) => [s.id, s]));
  const deptMap = new Map(db.departments.map((d) => [d.id, d]));
  const tchMap = new Map(db.teachers.map((t) => [t.id, t]));
  const recBySession = new Map<string, AttendanceRecord[]>();

  for (const r of db.records) {
    const arr = recBySession.get(r.sessionId) ?? [];
    arr.push(r);
    recBySession.set(r.sessionId, arr);
  }

  return [...scoped]
    .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`))
    .map((session) => {
      const recs = recBySession.get(session.id) ?? [];
      const sub = subMap.get(session.subjectId);
      const sec = secMap.get(session.sectionId);
      const dept = deptMap.get(session.departmentId);
      const tch = tchMap.get(session.teacherId);
      return {
        session,
        subjectName: sub?.name ?? 'Unknown',
        subjectCode: sub?.code ?? '-',
        sectionName: sec?.name ?? '-',
        departmentCode: dept?.code ?? '-',
        teacherName: tch?.name ?? '-',
        presentCount: recs.filter((r) => r.status === 'present').length,
        absentCount: recs.filter((r) => r.status === 'absent').length,
        unrecognisedCount: recs.filter((r) => r.status === 'unrecognised').length,
        totalCount: recs.length,
      };
    });
}

export async function getSessionDetail(actor: User, sessionId: string): Promise<SessionDetail> {
  const db = await readDb();
  const session = db.sessions.find((s) => s.id === sessionId);
  if (!session) throw new Error('Session not found.');

  if (actor.role === 'admin') {
    assertDepartmentScope(actor, session.departmentId);
  } else if (actor.role === 'teacher') {
    if (session.teacherId !== actor.teacherId) {
      throw new PermissionError('Access denied: this session belongs to another teacher.');
    }
  } else if (actor.role === 'student') {
    const stu = db.students.find((s) => s.id === actor.studentId);
    if (!stu || stu.sectionId !== session.sectionId) {
      throw new PermissionError();
    }
  }

  const stuMap = new Map(db.students.map((s) => [s.id, s]));
  const rows = db.records
    .filter((r) => r.sessionId === sessionId)
    .filter((r) => (actor.role === 'student' ? r.studentId === actor.studentId : true))
    .map((record) => ({
      record,
      student: stuMap.get(record.studentId)!,
    }))
    .filter((item) => Boolean(item.student))
    .sort((a, b) => a.student.usn.localeCompare(b.student.usn));

  return {
    session,
    assignment: db.assignments.find((a) => a.id === session.assignmentId),
    subject: db.subjects.find((s) => s.id === session.subjectId),
    section: db.sections.find((s) => s.id === session.sectionId),
    teacher: db.teachers.find((t) => t.id === session.teacherId),
    records: rows,
  };
}

export async function startAttendanceSession(
  actor: User,
  assignmentId: string,
): Promise<SessionDetail> {
  requireCapability(actor, 'mark_attendance');

  const sessionId = await writeDb((db) => {
    const asg = db.assignments.find((a) => a.id === assignmentId);
    if (!asg) throw new Error('Teaching assignment not found.');
    assertAssignmentScope(actor, asg);

    const today = new Date().toISOString().slice(0, 10);
    const existingOpen = db.sessions.find(
      (s) => s.assignmentId === asg.id && s.date === today && s.status === 'open',
    );
    if (existingOpen) return existingOpen.id;

    const session: Session = {
      id: nextId('ses'),
      assignmentId: asg.id,
      departmentId: asg.departmentId,
      sectionId: asg.sectionId,
      subjectId: asg.subjectId,
      teacherId: asg.teacherId,
      date: today,
      startTime: new Date().toTimeString().slice(0, 5),
      durationMinutes: 50,
      status: 'open',
      createdByUserId: actor.id,
    };
    db.sessions.push(session);

    const sectionStudents = db.students.filter((s) => s.sectionId === asg.sectionId);
    for (const stu of sectionStudents) {
      db.records.push({
        id: nextId('rec'),
        sessionId: session.id,
        studentId: stu.id,
        status: 'absent',
        minutesInClass: 0,
        source: 'auto',
      });
    }
    return session.id;
  });

  return getSessionDetail(actor, sessionId);
}

export async function simulateLiveRecognitionTick(
  actor: User,
  sessionId: string,
  elapsedSimulatedMinutes: number,
): Promise<SessionDetail> {
  requireCapability(actor, 'mark_attendance');

  await writeDb((db) => {
    const session = db.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session not found.');
    if (session.status !== 'open') throw new Error('Session is already submitted and locked.');

    const asg = db.assignments.find((a) => a.id === session.assignmentId);
    if (!canEditSessionRecord(actor, session.status, session.departmentId, asg)) {
      throw new PermissionError();
    }

    const stuMap = new Map(db.students.map((s) => [s.id, s]));
    const minPresent = db.settings.minPresentMinutes;
    const sessionRecords = db.records.filter((r) => r.sessionId === sessionId);

    sessionRecords.forEach((rec, idx) => {
      if (rec.source === 'manual') return; // preserve manual overrides
      const stu = stuMap.get(rec.studentId);
      if (!stu) return;

      if (!stu.faceRegistered) {
        // Unregistered face sometimes shows up as unrecognised in camera stream
        if (idx % 3 === 0) {
          rec.status = 'unrecognised';
          rec.minutesInClass = Math.min(elapsedSimulatedMinutes, Math.max(rec.minutesInClass, 12));
        }
        return;
      }

      // Deterministic realistic classroom presence simulation
      const bucket = (idx + stu.usn.charCodeAt(stu.usn.length - 1)) % 10;
      if (bucket <= 7) {
        rec.minutesInClass = Math.min(50, elapsedSimulatedMinutes);
        rec.status = rec.minutesInClass >= minPresent || elapsedSimulatedMinutes < minPresent
          ? 'present'
          : 'absent';
      } else if (bucket === 8) {
        rec.minutesInClass = Math.min(24, elapsedSimulatedMinutes);
        rec.status = rec.minutesInClass >= minPresent ? 'present' : 'absent';
      } else {
        rec.minutesInClass = 0;
        rec.status = 'absent';
      }
    });
  });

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

  return writeDb((db) => {
    const session = db.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session not found.');
    if (session.status !== 'open') {
      throw new PermissionError('Session is submitted and locked. Only an Admin can edit it with a reason.');
    }
    const asg = db.assignments.find((a) => a.id === session.assignmentId);
    if (!canEditSessionRecord(actor, session.status, session.departmentId, asg)) {
      throw new PermissionError();
    }

    const rec = db.records.find((r) => r.id === recordId && r.sessionId === sessionId);
    if (!rec) throw new Error('Attendance record not found.');

    rec.status = status;
    rec.minutesInClass = Math.max(0, Math.min(180, Math.round(minutesInClass)));
    rec.source = 'manual';
    rec.lastEditedBy = actor.name;
    rec.lastEditedAt = new Date().toISOString();
  });
}

export async function submitAttendanceSession(actor: User, sessionId: string): Promise<void> {
  requireCapability(actor, 'mark_attendance');

  return writeDb((db) => {
    const session = db.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session not found.');
    if (session.status === 'submitted') return;

    const asg = db.assignments.find((a) => a.id === session.assignmentId);
    if (!canEditSessionRecord(actor, 'open', session.departmentId, asg)) {
      throw new PermissionError();
    }

    session.status = 'submitted';
    session.submittedAt = new Date().toISOString();
  });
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

  return writeDb((db) => {
    const session = db.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Session not found.');
    assertDepartmentScope(actor, session.departmentId);

    const rec = db.records.find((r) => r.id === recordId && r.sessionId === sessionId);
    if (!rec) throw new Error('Attendance record not found.');

    const stu = db.students.find((s) => s.id === rec.studentId);
    const oldValue = `${rec.status} (${rec.minutesInClass}m)`;
    const cleanMinutes = Math.max(0, Math.min(180, Math.round(minutesInClass)));
    const newValue = `${status} (${cleanMinutes}m)`;

    rec.status = status;
    rec.minutesInClass = cleanMinutes;
    rec.source = 'manual';
    rec.lastEditedBy = actor.name;
    rec.lastEditedAt = new Date().toISOString();

    const audit: AuditLog = {
      id: nextId('aud'),
      sessionId,
      recordId,
      studentUsn: stu?.usn ?? 'UNKNOWN',
      studentName: stu?.name ?? 'Unknown Student',
      departmentId: session.departmentId,
      oldValue,
      newValue,
      reason: trimmedReason,
      actorUserId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      timestamp: new Date().toISOString(),
    };
    db.auditLogs.push(audit);
    return audit;
  });
}
