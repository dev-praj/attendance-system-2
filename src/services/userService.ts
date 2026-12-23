import {
  assertDepartmentScope,
  PermissionError,
  requireCapability,
} from '../auth/permissions';
import type { Student, Teacher, User } from '../types/models';
import { nextId, readDb, writeDb } from './storage';

// --- Department Admins (Super Admin only) ---

export async function listAdmins(actor: User): Promise<User[]> {
  requireCapability(actor, 'manage_admins');
  const db = await readDb();
  return db.users.filter((u) => u.role === 'admin');
}

export async function createAdmin(
  actor: User,
  input: { name: string; email: string; departmentId: string },
): Promise<User> {
  requireCapability(actor, 'manage_admins');
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || !email || !input.departmentId) {
    throw new Error('Name, email, and department are required.');
  }
  return writeDb((db) => {
    if (!db.departments.some((d) => d.id === input.departmentId)) {
      throw new Error('Selected department does not exist.');
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('Email is already registered.');
    }
    const admin: User = {
      id: nextId('usr-admin'),
      role: 'admin',
      name,
      email,
      departmentId: input.departmentId,
    };
    db.users.push(admin);
    return admin;
  });
}

export async function deleteAdmin(actor: User, userId: string): Promise<void> {
  requireCapability(actor, 'manage_admins');
  return writeDb((db) => {
    const target = db.users.find((u) => u.id === userId && u.role === 'admin');
    if (!target) throw new Error('Department admin not found.');
    db.users = db.users.filter((u) => u.id !== userId);
  });
}

// --- Teachers ---

export async function listTeachers(actor: User): Promise<Teacher[]> {
  const db = await readDb();
  if (actor.role === 'super_admin') return db.teachers;
  if (actor.role === 'admin') {
    return db.teachers.filter((t) => t.departmentId === actor.departmentId);
  }
  if (actor.role === 'teacher') {
    return db.teachers.filter((t) => t.id === actor.teacherId);
  }
  throw new PermissionError();
}

export async function createTeacher(
  actor: User,
  input: { employeeId: string; name: string; email: string; departmentId: string; designation: string },
): Promise<Teacher> {
  requireCapability(actor, 'manage_teachers');
  assertDepartmentScope(actor, input.departmentId);

  const employeeId = input.employeeId.trim().toUpperCase();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const designation = input.designation.trim() || 'Assistant Professor';
  if (!employeeId || !name || !email) {
    throw new Error('Employee ID, name, and email are required.');
  }

  return writeDb((db) => {
    if (db.teachers.some((t) => t.employeeId.toUpperCase() === employeeId)) {
      throw new Error(`Employee ID "${employeeId}" already exists.`);
    }
    const teacher: Teacher = {
      id: nextId('tch'),
      employeeId,
      name,
      email,
      departmentId: input.departmentId,
      designation,
    };
    db.teachers.push(teacher);
    db.users.push({
      id: `usr-${teacher.id}`,
      role: 'teacher',
      name: teacher.name,
      email: teacher.email,
      departmentId: teacher.departmentId,
      teacherId: teacher.id,
    });
    return teacher;
  });
}

export async function deleteTeacher(actor: User, teacherId: string): Promise<void> {
  requireCapability(actor, 'manage_teachers');
  return writeDb((db) => {
    const teacher = db.teachers.find((t) => t.id === teacherId);
    if (!teacher) throw new Error('Teacher not found.');
    assertDepartmentScope(actor, teacher.departmentId);

    const hasAssignments = db.assignments.some((a) => a.teacherId === teacherId);
    if (hasAssignments) {
      throw new Error('Remove this teacher’s class assignments before deleting.');
    }
    db.teachers = db.teachers.filter((t) => t.id !== teacherId);
    db.users = db.users.filter((u) => u.teacherId !== teacherId);
  });
}

// --- Students ---

export async function listStudents(actor: User): Promise<Student[]> {
  const db = await readDb();
  if (actor.role === 'super_admin') return db.students;
  if (actor.role === 'admin') {
    return db.students.filter((s) => s.departmentId === actor.departmentId);
  }
  if (actor.role === 'teacher') {
    const assignedSectionIds = new Set(
      db.assignments.filter((a) => a.teacherId === actor.teacherId).map((a) => a.sectionId),
    );
    return db.students.filter((s) => s.sectionId && assignedSectionIds.has(s.sectionId));
  }
  if (actor.role === 'student') {
    return db.students.filter((s) => s.id === actor.studentId);
  }
  throw new PermissionError();
}

export async function getStudentById(actor: User, studentId: string): Promise<Student> {
  const scoped = await listStudents(actor);
  const found = scoped.find((s) => s.id === studentId);
  if (!found) throw new PermissionError('Student not found or outside your scope.');
  return found;
}

export async function createStudent(
  actor: User,
  input: {
    usn: string;
    name: string;
    email: string;
    departmentId: string;
    sectionId: string | null;
    semester: number;
  },
): Promise<Student> {
  requireCapability(actor, 'manage_students');
  assertDepartmentScope(actor, input.departmentId);

  const usn = input.usn.trim().toUpperCase();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!usn || !name || !email) {
    throw new Error('USN, name, and email are required.');
  }

  return writeDb((db) => {
    if (db.students.some((s) => s.usn.toUpperCase() === usn)) {
      throw new Error(`Student with USN "${usn}" already exists.`);
    }
    if (input.sectionId) {
      const sec = db.sections.find((s) => s.id === input.sectionId);
      if (!sec || sec.departmentId !== input.departmentId) {
        throw new Error('Selected section does not belong to the chosen department.');
      }
    }
    const student: Student = {
      id: nextId('stu'),
      usn,
      name,
      email,
      departmentId: input.departmentId,
      sectionId: input.sectionId,
      semester: input.semester || 5,
      faceRegistered: false,
      faceSamplesCount: 0,
    };
    db.students.push(student);
    return student;
  });
}

export async function deleteStudent(actor: User, studentId: string): Promise<void> {
  requireCapability(actor, 'manage_students');
  return writeDb((db) => {
    const stu = db.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student not found.');
    assertDepartmentScope(actor, stu.departmentId);
    db.students = db.students.filter((s) => s.id !== studentId);
    db.records = db.records.filter((r) => r.studentId !== studentId);
  });
}

export interface CsvImportRow {
  rowNumber: number;
  usn: string;
  name: string;
  email: string;
  departmentCode: string;
  sectionName: string;
  semester: number;
  valid: boolean;
  error?: string;
}

export async function validateStudentCsv(
  actor: User,
  csvText: string,
): Promise<CsvImportRow[]> {
  requireCapability(actor, 'manage_students');
  const db = await readDb();
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const firstLower = lines[0].toLowerCase();
  const startIdx = firstLower.includes('usn') && firstLower.includes('name') ? 1 : 0;
  const seenUsns = new Set(db.students.map((s) => s.usn.toUpperCase()));
  const batchUsns = new Set<string>();
  const rows: CsvImportRow[] = [];

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const usn = (cols[0] ?? '').toUpperCase();
    const name = cols[1] ?? '';
    const email = (cols[2] ?? '').toLowerCase();
    const departmentCode = (cols[3] ?? '').toUpperCase();
    const sectionName = (cols[4] ?? '').toUpperCase();
    const semester = Number(cols[5] ?? '5') || 5;

    let error: string | undefined;
    const dept = db.departments.find((d) => d.code.toUpperCase() === departmentCode);
    if (!usn || !name || !email) {
      error = 'USN, Name, and Email are required';
    } else if (!dept) {
      error = `Unknown department "${departmentCode}"`;
    } else if (actor.role === 'admin' && actor.departmentId !== dept.id) {
      error = 'Department outside your admin scope';
    } else if (seenUsns.has(usn) || batchUsns.has(usn)) {
      error = `Duplicate USN "${usn}"`;
    } else if (sectionName) {
      const sec = db.sections.find(
        (s) => s.departmentId === dept.id && s.name.toUpperCase() === sectionName,
      );
      if (!sec) error = `Unknown section "${sectionName}" in ${departmentCode}`;
    }

    if (!error) batchUsns.add(usn);
    rows.push({
      rowNumber: i + 1,
      usn,
      name,
      email,
      departmentCode,
      sectionName,
      semester,
      valid: !error,
      error,
    });
  }
  return rows;
}

export async function commitStudentCsvImport(
  actor: User,
  rows: CsvImportRow[],
): Promise<number> {
  requireCapability(actor, 'manage_students');
  const validRows = rows.filter((r) => r.valid);
  if (validRows.length === 0) return 0;

  return writeDb((db) => {
    let added = 0;
    for (const r of validRows) {
      const dept = db.departments.find((d) => d.code.toUpperCase() === r.departmentCode);
      if (!dept) continue;
      assertDepartmentScope(actor, dept.id);
      if (db.students.some((s) => s.usn.toUpperCase() === r.usn)) continue;
      const sec = r.sectionName
        ? db.sections.find(
            (s) => s.departmentId === dept.id && s.name.toUpperCase() === r.sectionName,
          )
        : undefined;

      db.students.push({
        id: nextId('stu'),
        usn: r.usn,
        name: r.name,
        email: r.email,
        departmentId: dept.id,
        sectionId: sec?.id ?? null,
        semester: r.semester,
        faceRegistered: false,
        faceSamplesCount: 0,
      });
      added += 1;
    }
    return added;
  });
}

// --- Face Registration (mock status only, no images stored) ---

export async function registerStudentFace(
  actor: User,
  studentId: string,
  samplesCount: number,
  consentGiven: boolean,
): Promise<Student> {
  requireCapability(actor, 'register_face');
  if (!consentGiven) {
    throw new Error('Student biometric consent confirmation is required.');
  }
  if (samplesCount < 5) {
    throw new Error('Capture all 5 face samples before saving.');
  }
  return writeDb((db) => {
    const stu = db.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student not found.');
    assertDepartmentScope(actor, stu.departmentId);
    stu.faceRegistered = true;
    stu.faceSamplesCount = samplesCount;
    stu.faceRegisteredAt = new Date().toISOString();
    return { ...stu };
  });
}

export async function clearStudentFace(actor: User, studentId: string): Promise<Student> {
  requireCapability(actor, 'register_face');
  return writeDb((db) => {
    const stu = db.students.find((s) => s.id === studentId);
    if (!stu) throw new Error('Student not found.');
    assertDepartmentScope(actor, stu.departmentId);
    stu.faceRegistered = false;
    stu.faceSamplesCount = 0;
    stu.faceRegisteredAt = undefined;
    return { ...stu };
  });
}
