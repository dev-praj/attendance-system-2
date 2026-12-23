import {
  assertAssignmentScope,
  assertDepartmentScope,
  canAccessDepartment,
  PermissionError,
  requireCapability,
} from '../auth/permissions';
import type {
  Section,
  Student,
  Subject,
  SubjectAllotment,
  TeachingAssignment,
  TimetableDay,
  TimetableSlot,
  User,
} from '../types/models';
import { nextId, readDb, writeDb } from './storage';

// --- Subjects ---

export async function listSubjects(actor: User): Promise<Subject[]> {
  const db = await readDb();
  if (actor.role === 'super_admin') return db.subjects;
  if (actor.role === 'admin' || actor.role === 'teacher') {
    return db.subjects.filter((s) => canAccessDepartment(actor, s.departmentId));
  }
  if (actor.role === 'student') {
    const stu = db.students.find((s) => s.id === actor.studentId);
    if (!stu) return [];
    return db.subjects.filter((s) => s.departmentId === stu.departmentId);
  }
  throw new PermissionError();
}

export async function createSubject(
  actor: User,
  input: { departmentId: string; code: string; name: string; credits: number },
): Promise<Subject> {
  requireCapability(actor, 'manage_academics');
  assertDepartmentScope(actor, input.departmentId);
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code || !name) throw new Error('Subject code and name are required.');

  return writeDb((db) => {
    if (db.subjects.some((s) => s.code.toUpperCase() === code)) {
      throw new Error(`Subject code "${code}" already exists.`);
    }
    const subject: Subject = {
      id: nextId('sub'),
      departmentId: input.departmentId,
      code,
      name,
      credits: Number(input.credits) || 3,
    };
    db.subjects.push(subject);
    return subject;
  });
}

export async function deleteSubject(actor: User, subjectId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');
  return writeDb((db) => {
    const sub = db.subjects.find((s) => s.id === subjectId);
    if (!sub) throw new Error('Subject not found.');
    assertDepartmentScope(actor, sub.departmentId);
    if (db.assignments.some((a) => a.subjectId === subjectId)) {
      throw new Error('Cannot delete a subject with active teaching assignments.');
    }
    db.subjects = db.subjects.filter((s) => s.id !== subjectId);
  });
}

// --- Sections ---

export async function listSections(actor: User): Promise<Section[]> {
  const db = await readDb();
  if (actor.role === 'super_admin') return db.sections;
  if (actor.role === 'admin') {
    return db.sections.filter((s) => s.departmentId === actor.departmentId);
  }
  if (actor.role === 'teacher') {
    const secIds = new Set(
      db.assignments.filter((a) => a.teacherId === actor.teacherId).map((a) => a.sectionId),
    );
    return db.sections.filter((s) => secIds.has(s.id));
  }
  if (actor.role === 'student') {
    const stu = db.students.find((s) => s.id === actor.studentId);
    return stu?.sectionId ? db.sections.filter((s) => s.id === stu.sectionId) : [];
  }
  throw new PermissionError();
}

export async function createSection(
  actor: User,
  input: { departmentId: string; name: string; semester: number },
): Promise<Section> {
  requireCapability(actor, 'manage_academics');
  assertDepartmentScope(actor, input.departmentId);
  const name = input.name.trim().toUpperCase();
  const semester = Number(input.semester) || 5;
  if (!name) throw new Error('Section name is required.');

  return writeDb((db) => {
    if (
      db.sections.some(
        (s) => s.departmentId === input.departmentId && s.name.toUpperCase() === name,
      )
    ) {
      throw new Error(`Section "${name}" already exists in this department.`);
    }
    const sec: Section = {
      id: nextId('sec'),
      departmentId: input.departmentId,
      name,
      semester,
    };
    db.sections.push(sec);
    return sec;
  });
}

export async function deleteSection(actor: User, sectionId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');
  return writeDb((db) => {
    const sec = db.sections.find((s) => s.id === sectionId);
    if (!sec) throw new Error('Section not found.');
    assertDepartmentScope(actor, sec.departmentId);
    if (db.students.some((s) => s.sectionId === sectionId)) {
      throw new Error('Cannot delete a section that still has allotted students.');
    }
    if (db.assignments.some((a) => a.sectionId === sectionId)) {
      throw new Error('Remove teaching assignments for this section first.');
    }
    db.sections = db.sections.filter((s) => s.id !== sectionId);
  });
}

// --- Class Allotment (USN range or selected list with overlap detection) ---

export interface AllotmentPreviewItem {
  student: Student;
  currentSectionName: string | null;
  hasOverlap: boolean;
}

export async function previewClassAllotment(
  actor: User,
  input: {
    sectionId: string;
    mode: 'range' | 'list';
    usnFrom?: string;
    usnTo?: string;
    studentIds?: string[];
  },
): Promise<AllotmentPreviewItem[]> {
  requireCapability(actor, 'manage_academics');
  const db = await readDb();
  const targetSection = db.sections.find((s) => s.id === input.sectionId);
  if (!targetSection) throw new Error('Target section not found.');
  assertDepartmentScope(actor, targetSection.departmentId);

  const deptStudents = db.students.filter((s) => s.departmentId === targetSection.departmentId);
  let matched: Student[] = [];

  if (input.mode === 'range') {
    const from = (input.usnFrom ?? '').trim().toUpperCase();
    const to = (input.usnTo ?? '').trim().toUpperCase();
    if (!from || !to) throw new Error('Both start and end USN are required.');
    const [low, high] = from <= to ? [from, to] : [to, from];
    matched = deptStudents
      .filter((s) => s.usn >= low && s.usn <= high)
      .sort((a, b) => a.usn.localeCompare(b.usn));
  } else {
    const idSet = new Set(input.studentIds ?? []);
    matched = deptStudents
      .filter((s) => idSet.has(s.id))
      .sort((a, b) => a.usn.localeCompare(b.usn));
  }

  const sectionMap = new Map(db.sections.map((s) => [s.id, s.name]));
  return matched.map((student) => ({
    student,
    currentSectionName: student.sectionId ? sectionMap.get(student.sectionId) ?? null : null,
    hasOverlap: Boolean(student.sectionId && student.sectionId !== targetSection.id),
  }));
}

export async function commitClassAllotment(
  actor: User,
  sectionId: string,
  studentIds: string[],
): Promise<number> {
  requireCapability(actor, 'manage_academics');
  if (studentIds.length === 0) throw new Error('No students selected for allotment.');

  return writeDb((db) => {
    const targetSection = db.sections.find((s) => s.id === sectionId);
    if (!targetSection) throw new Error('Target section not found.');
    assertDepartmentScope(actor, targetSection.departmentId);

    const idSet = new Set(studentIds);
    let updated = 0;
    for (const stu of db.students) {
      if (idSet.has(stu.id)) {
        assertDepartmentScope(actor, stu.departmentId);
        stu.sectionId = targetSection.id;
        stu.semester = targetSection.semester;
        updated += 1;
      }
    }
    return updated;
  });
}

// --- Teaching Assignments ---

export async function listAssignments(actor: User): Promise<TeachingAssignment[]> {
  const db = await readDb();
  if (actor.role === 'super_admin') return db.assignments;
  if (actor.role === 'admin') {
    return db.assignments.filter((a) => a.departmentId === actor.departmentId);
  }
  if (actor.role === 'teacher') {
    return db.assignments.filter((a) => a.teacherId === actor.teacherId);
  }
  if (actor.role === 'student') {
    const stu = db.students.find((s) => s.id === actor.studentId);
    return stu?.sectionId
      ? db.assignments.filter((a) => a.sectionId === stu.sectionId)
      : [];
  }
  throw new PermissionError();
}

export async function createAssignment(
  actor: User,
  input: {
    departmentId: string;
    teacherId: string;
    subjectId: string;
    sectionId: string;
    scheduleDays: string[];
    scheduleTime: string;
  },
): Promise<TeachingAssignment> {
  requireCapability(actor, 'manage_academics');
  assertDepartmentScope(actor, input.departmentId);

  return writeDb((db) => {
    const teacher = db.teachers.find((t) => t.id === input.teacherId);
    const subject = db.subjects.find((s) => s.id === input.subjectId);
    const section = db.sections.find((s) => s.id === input.sectionId);
    if (!teacher || !subject || !section) {
      throw new Error('Invalid teacher, subject, or section.');
    }
    if (
      teacher.departmentId !== input.departmentId ||
      subject.departmentId !== input.departmentId ||
      section.departmentId !== input.departmentId
    ) {
      throw new Error('Teacher, subject, and section must belong to the same department.');
    }
    if (
      db.assignments.some(
        (a) =>
          a.teacherId === input.teacherId &&
          a.subjectId === input.subjectId &&
          a.sectionId === input.sectionId,
      )
    ) {
      throw new Error('This teaching assignment already exists.');
    }

    const assignment: TeachingAssignment = {
      id: nextId('asg'),
      departmentId: input.departmentId,
      teacherId: input.teacherId,
      subjectId: input.subjectId,
      sectionId: input.sectionId,
      scheduleDays: input.scheduleDays.length > 0 ? input.scheduleDays : ['Mon', 'Wed', 'Fri'],
      scheduleTime: input.scheduleTime || '09:00',
    };
    assertAssignmentScope(actor, assignment);
    db.assignments.push(assignment);
    return assignment;
  });
}

export async function deleteAssignment(actor: User, assignmentId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');
  return writeDb((db) => {
    const asg = db.assignments.find((a) => a.id === assignmentId);
    if (!asg) throw new Error('Assignment not found.');
    assertDepartmentScope(actor, asg.departmentId);
    db.assignments = db.assignments.filter((a) => a.id !== assignmentId);
  });
}

// --- Subject Allotment (Student -> Subject + Teacher) ---

export async function listSubjectAllotments(actor: User): Promise<SubjectAllotment[]> {
  const db = await readDb();
  if (actor.role === 'super_admin') return db.subjectAllotments;
  if (actor.role === 'admin') {
    return db.subjectAllotments.filter((a) => a.departmentId === actor.departmentId);
  }
  if (actor.role === 'teacher') {
    return db.subjectAllotments.filter((a) => a.teacherId === actor.teacherId);
  }
  if (actor.role === 'student') {
    return db.subjectAllotments.filter((a) => a.studentId === actor.studentId);
  }
  throw new PermissionError();
}

export async function upsertSubjectAllotment(
  actor: User,
  input: {
    departmentId: string;
    studentId: string;
    subjectId: string;
    teacherId: string;
  },
): Promise<SubjectAllotment> {
  requireCapability(actor, 'manage_academics');
  assertDepartmentScope(actor, input.departmentId);

  return writeDb((db) => {
    const stu = db.students.find((s) => s.id === input.studentId);
    const sub = db.subjects.find((s) => s.id === input.subjectId);
    const tch = db.teachers.find((t) => t.id === input.teacherId);
    if (!stu || !sub || !tch) {
      throw new Error('Invalid student, subject, or teacher.');
    }
    if (
      stu.departmentId !== input.departmentId ||
      sub.departmentId !== input.departmentId ||
      tch.departmentId !== input.departmentId
    ) {
      throw new Error('Student, subject, and teacher must belong to the same department.');
    }

    const existing = db.subjectAllotments.find(
      (a) => a.studentId === stu.id && a.subjectId === sub.id,
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.teacherId = tch.id;
      existing.sectionId = stu.sectionId;
      existing.updatedAt = now;
      return { ...existing };
    }

    const created: SubjectAllotment = {
      id: nextId('sall'),
      departmentId: input.departmentId,
      studentId: stu.id,
      subjectId: sub.id,
      teacherId: tch.id,
      sectionId: stu.sectionId,
      updatedAt: now,
    };
    db.subjectAllotments.push(created);
    return created;
  });
}

export async function bulkAllotSubject(
  actor: User,
  input: {
    departmentId: string;
    studentIds: string[];
    subjectId: string;
    teacherId: string;
  },
): Promise<number> {
  requireCapability(actor, 'manage_academics');
  assertDepartmentScope(actor, input.departmentId);
  if (input.studentIds.length === 0) {
    throw new Error('Select at least one student to allot.');
  }

  return writeDb((db) => {
    const sub = db.subjects.find((s) => s.id === input.subjectId);
    const tch = db.teachers.find((t) => t.id === input.teacherId);
    if (!sub || !tch) throw new Error('Invalid subject or teacher.');
    if (sub.departmentId !== input.departmentId || tch.departmentId !== input.departmentId) {
      throw new Error('Subject and teacher must belong to the selected department.');
    }

    const now = new Date().toISOString();
    let count = 0;
    for (const studentId of input.studentIds) {
      const stu = db.students.find((s) => s.id === studentId);
      if (!stu || stu.departmentId !== input.departmentId) continue;
      const existing = db.subjectAllotments.find(
        (a) => a.studentId === stu.id && a.subjectId === sub.id,
      );
      if (existing) {
        existing.teacherId = tch.id;
        existing.sectionId = stu.sectionId;
        existing.updatedAt = now;
      } else {
        db.subjectAllotments.push({
          id: nextId('sall'),
          departmentId: input.departmentId,
          studentId: stu.id,
          subjectId: sub.id,
          teacherId: tch.id,
          sectionId: stu.sectionId,
          updatedAt: now,
        });
      }
      count += 1;
    }
    return count;
  });
}

export async function updateSubjectAllotment(
  actor: User,
  allotmentId: string,
  input: { subjectId: string; teacherId: string },
): Promise<SubjectAllotment> {
  requireCapability(actor, 'manage_academics');

  return writeDb((db) => {
    const target = db.subjectAllotments.find((a) => a.id === allotmentId);
    if (!target) throw new Error('Subject allotment not found.');
    assertDepartmentScope(actor, target.departmentId);

    const sub = db.subjects.find((s) => s.id === input.subjectId);
    const tch = db.teachers.find((t) => t.id === input.teacherId);
    if (!sub || !tch) throw new Error('Invalid subject or teacher.');
    if (sub.departmentId !== target.departmentId || tch.departmentId !== target.departmentId) {
      throw new Error('Subject and teacher must belong to the same department.');
    }

    if (
      sub.id !== target.subjectId &&
      db.subjectAllotments.some(
        (a) => a.id !== target.id && a.studentId === target.studentId && a.subjectId === sub.id,
      )
    ) {
      throw new Error('This student is already allotted that subject.');
    }

    target.subjectId = sub.id;
    target.teacherId = tch.id;
    target.updatedAt = new Date().toISOString();
    return { ...target };
  });
}

export async function deleteSubjectAllotment(actor: User, allotmentId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');

  return writeDb((db) => {
    const target = db.subjectAllotments.find((a) => a.id === allotmentId);
    if (!target) throw new Error('Subject allotment not found.');
    assertDepartmentScope(actor, target.departmentId);
    db.subjectAllotments = db.subjectAllotments.filter((a) => a.id !== allotmentId);
  });
}

// --- Timetable ---

export async function listTimetableSlots(actor: User): Promise<TimetableSlot[]> {
  const db = await readDb();
  if (actor.role === 'super_admin') return db.timetable;
  if (actor.role === 'admin') {
    return db.timetable.filter((t) => t.departmentId === actor.departmentId);
  }
  if (actor.role === 'teacher') {
    return db.timetable.filter((t) => t.teacherId === actor.teacherId);
  }
  if (actor.role === 'student') {
    const stu = db.students.find((s) => s.id === actor.studentId);
    return stu?.sectionId ? db.timetable.filter((t) => t.sectionId === stu.sectionId) : [];
  }
  throw new PermissionError();
}

function validateTimeRange(startTime: string, endTime: string): void {
  if (!startTime || !endTime) {
    throw new Error('Start time and end time are required.');
  }
  if (endTime <= startTime) {
    throw new Error('End time must be after start time.');
  }
}

export async function createTimetableSlot(
  actor: User,
  input: {
    departmentId: string;
    sectionId: string;
    day: TimetableDay;
    startTime: string;
    endTime: string;
    subjectId: string;
    teacherId: string;
    room: string;
  },
): Promise<TimetableSlot> {
  requireCapability(actor, 'manage_academics');
  assertDepartmentScope(actor, input.departmentId);
  validateTimeRange(input.startTime, input.endTime);

  return writeDb((db) => {
    const sec = db.sections.find((s) => s.id === input.sectionId);
    const sub = db.subjects.find((s) => s.id === input.subjectId);
    const tch = db.teachers.find((t) => t.id === input.teacherId);
    if (!sec || !sub || !tch) throw new Error('Invalid section, subject, or teacher.');
    if (
      sec.departmentId !== input.departmentId ||
      sub.departmentId !== input.departmentId ||
      tch.departmentId !== input.departmentId
    ) {
      throw new Error('Section, subject, and teacher must belong to the same department.');
    }

    const sectionConflict = db.timetable.find(
      (t) =>
        t.sectionId === input.sectionId &&
        t.day === input.day &&
        t.startTime < input.endTime &&
        t.endTime > input.startTime,
    );
    if (sectionConflict) {
      throw new Error(
        `Section ${sec.name} already has a class on ${input.day} between ${sectionConflict.startTime} and ${sectionConflict.endTime}.`,
      );
    }

    const teacherConflict = db.timetable.find(
      (t) =>
        t.teacherId === input.teacherId &&
        t.day === input.day &&
        t.startTime < input.endTime &&
        t.endTime > input.startTime,
    );
    if (teacherConflict) {
      throw new Error(
        `${tch.name} is already scheduled on ${input.day} between ${teacherConflict.startTime} and ${teacherConflict.endTime}.`,
      );
    }

    const slot: TimetableSlot = {
      id: nextId('tt'),
      departmentId: input.departmentId,
      sectionId: input.sectionId,
      day: input.day,
      startTime: input.startTime,
      endTime: input.endTime,
      subjectId: input.subjectId,
      teacherId: input.teacherId,
      room: input.room.trim() || 'TBD',
    };
    db.timetable.push(slot);
    return slot;
  });
}

export async function updateTimetableSlot(
  actor: User,
  slotId: string,
  input: {
    sectionId: string;
    day: TimetableDay;
    startTime: string;
    endTime: string;
    subjectId: string;
    teacherId: string;
    room: string;
  },
): Promise<TimetableSlot> {
  requireCapability(actor, 'manage_academics');
  validateTimeRange(input.startTime, input.endTime);

  return writeDb((db) => {
    const slot = db.timetable.find((t) => t.id === slotId);
    if (!slot) throw new Error('Timetable slot not found.');
    assertDepartmentScope(actor, slot.departmentId);

    const sec = db.sections.find((s) => s.id === input.sectionId);
    const sub = db.subjects.find((s) => s.id === input.subjectId);
    const tch = db.teachers.find((t) => t.id === input.teacherId);
    if (!sec || !sub || !tch) throw new Error('Invalid section, subject, or teacher.');
    if (
      sec.departmentId !== slot.departmentId ||
      sub.departmentId !== slot.departmentId ||
      tch.departmentId !== slot.departmentId
    ) {
      throw new Error('Section, subject, and teacher must belong to the same department.');
    }

    const sectionConflict = db.timetable.find(
      (t) =>
        t.id !== slot.id &&
        t.sectionId === input.sectionId &&
        t.day === input.day &&
        t.startTime < input.endTime &&
        t.endTime > input.startTime,
    );
    if (sectionConflict) {
      throw new Error(
        `Section ${sec.name} already has a class on ${input.day} between ${sectionConflict.startTime} and ${sectionConflict.endTime}.`,
      );
    }

    const teacherConflict = db.timetable.find(
      (t) =>
        t.id !== slot.id &&
        t.teacherId === input.teacherId &&
        t.day === input.day &&
        t.startTime < input.endTime &&
        t.endTime > input.startTime,
    );
    if (teacherConflict) {
      throw new Error(
        `${tch.name} is already scheduled on ${input.day} between ${teacherConflict.startTime} and ${teacherConflict.endTime}.`,
      );
    }

    slot.sectionId = input.sectionId;
    slot.day = input.day;
    slot.startTime = input.startTime;
    slot.endTime = input.endTime;
    slot.subjectId = input.subjectId;
    slot.teacherId = input.teacherId;
    slot.room = input.room.trim() || 'TBD';
    return { ...slot };
  });
}

export async function deleteTimetableSlot(actor: User, slotId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');

  return writeDb((db) => {
    const slot = db.timetable.find((t) => t.id === slotId);
    if (!slot) throw new Error('Timetable slot not found.');
    assertDepartmentScope(actor, slot.departmentId);
    db.timetable = db.timetable.filter((t) => t.id !== slotId);
  });
}
