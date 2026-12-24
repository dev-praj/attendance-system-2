import {
  assertDepartmentScope,
  PermissionError,
  requireCapability,
} from '../auth/permissions';
import { assertNoError, requireSupabase } from '../lib/supabase';
import type { Role, Student, Teacher, User } from '../types/models';

function mapUser(row: {
  id: string;
  role: string;
  name: string;
  email: string;
  department_id: string | null;
  teacher_id: string | null;
  student_id: string | null;
}): User {
  return {
    id: row.id,
    role: row.role as Role,
    name: row.name,
    email: row.email,
    departmentId: row.department_id ?? undefined,
    teacherId: row.teacher_id ?? undefined,
    studentId: row.student_id ?? undefined,
  };
}

function mapTeacher(row: {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  department_id: string;
  designation: string;
}): Teacher {
  return {
    id: row.id,
    employeeId: row.employee_id,
    name: row.name,
    email: row.email,
    departmentId: row.department_id,
    designation: row.designation,
  };
}

function mapStudent(row: {
  id: string;
  usn: string;
  name: string;
  email: string;
  department_id: string;
  section_id: string | null;
  semester: number;
  face_registered: boolean;
  face_samples_count: number;
  face_registered_at: string | null;
}): Student {
  return {
    id: row.id,
    usn: row.usn,
    name: row.name,
    email: row.email,
    departmentId: row.department_id,
    sectionId: row.section_id,
    semester: row.semester,
    faceRegistered: row.face_registered,
    faceSamplesCount: row.face_samples_count,
    faceRegisteredAt: row.face_registered_at ?? undefined,
  };
}

// --- Department Admins (Super Admin only) ---

export async function listAdmins(actor: User): Promise<User[]> {
  requireCapability(actor, 'manage_admins');
  const client = requireSupabase();
  const { data, error } = await client
    .from('users')
    .select('id, role, name, email, department_id, teacher_id, student_id')
    .eq('role', 'admin')
    .order('name');
  assertNoError(error, 'Failed to load department admins.');
  return (data ?? []).map(mapUser);
}

export async function createAdmin(
  actor: User,
  input: { name: string; email: string; departmentId: string; password: string },
): Promise<User> {
  requireCapability(actor, 'manage_admins');
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  if (!name || !email || !input.departmentId) {
    throw new Error('Name, email, and department are required.');
  }
  if (!password || password.length < 6) {
    throw new Error('Temporary password must be at least 6 characters.');
  }

  const client = requireSupabase();
  const { data, error } = await client.functions.invoke('create-user', {
    body: {
      name,
      email,
      password,
      role: 'admin',
      departmentId: input.departmentId,
    },
  });

  if (error) {
    const msg = error.message || 'Failed to create admin account.';
    if (msg.includes('Failed to send a request to the Edge Function') || msg.includes('404')) {
      throw new Error(
        'Edge Function "create-user" is not deployed yet. Run: supabase functions deploy create-user',
      );
    }
    throw new Error(msg);
  }

  if (data?.error) {
    throw new Error(String(data.error));
  }

  const row = data?.user;
  if (!row) {
    throw new Error('Admin account was not returned by the server function.');
  }

  return mapUser(row);
}

export async function deleteAdmin(actor: User, userId: string): Promise<void> {
  requireCapability(actor, 'manage_admins');
  const client = requireSupabase();
  const { error } = await client
    .from('users')
    .delete()
    .eq('id', userId)
    .eq('role', 'admin');
  assertNoError(error, 'Failed to remove department admin.');
}

// --- Teachers ---

export async function listTeachers(actor: User): Promise<Teacher[]> {
  const client = requireSupabase();
  let query = client
    .from('teachers')
    .select('id, employee_id, name, email, department_id, designation')
    .order('employee_id');

  if (actor.role === 'admin' && actor.departmentId) {
    query = query.eq('department_id', actor.departmentId);
  } else if (actor.role === 'teacher' && actor.teacherId) {
    query = query.eq('id', actor.teacherId);
  } else if (actor.role === 'student' && actor.departmentId) {
    query = query.eq('department_id', actor.departmentId);
  } else if (actor.role !== 'super_admin') {
    throw new PermissionError();
  }

  const { data, error } = await query;
  assertNoError(error, 'Failed to load teachers.');
  return (data ?? []).map(mapTeacher);
}

export async function createTeacher(
  actor: User,
  input: {
    employeeId: string;
    name: string;
    email: string;
    departmentId: string;
    designation: string;
    password?: string;
  },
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

  const client = requireSupabase();
  const { data, error } = await client
    .from('teachers')
    .insert({
      employee_id: employeeId,
      name,
      email,
      department_id: input.departmentId,
      designation,
    })
    .select('id, employee_id, name, email, department_id, designation')
    .single();

  if (error?.code === '23505') {
    throw new Error(`Teacher with employee ID "${employeeId}" or email "${email}" already exists.`);
  }
  assertNoError(error, 'Failed to add teacher.');
  if (!data) throw new Error('Teacher was not returned by the database.');

  const teacher = mapTeacher(data);
  if (input.password) {
    await createTeacherLogin(actor, teacher, input.password);
  }
  return teacher;
}

export async function createTeacherLogin(
  actor: User,
  teacher: Pick<Teacher, 'id' | 'name' | 'email' | 'departmentId'>,
  password: string,
): Promise<User> {
  requireCapability(actor, 'manage_teachers');
  assertDepartmentScope(actor, teacher.departmentId);
  if (!password || password.length < 6) {
    throw new Error('Temporary password must be at least 6 characters.');
  }

  const client = requireSupabase();
  const { data, error } = await client.functions.invoke('create-user', {
    body: {
      name: teacher.name,
      email: teacher.email,
      password,
      role: 'teacher',
      departmentId: teacher.departmentId,
      teacherId: teacher.id,
    },
  });

  if (error) {
    const msg = error.message || 'Failed to create teacher login account.';
    if (msg.includes('Failed to send a request to the Edge Function') || msg.includes('404')) {
      throw new Error(
        'Edge Function "create-user" is not deployed yet. Run: npx supabase functions deploy create-user',
      );
    }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(String(data.error));
  if (!data?.user) throw new Error('Teacher login was not returned by the server function.');
  return mapUser(data.user);
}

export async function deleteTeacher(actor: User, teacherId: string): Promise<void> {
  requireCapability(actor, 'manage_teachers');
  const client = requireSupabase();

  const { data: teacher, error: fetchErr } = await client
    .from('teachers')
    .select('id, department_id')
    .eq('id', teacherId)
    .single();
  assertNoError(fetchErr, 'Teacher not found.');
  if (!teacher) throw new Error('Teacher not found.');
  assertDepartmentScope(actor, teacher.department_id);

  const { count, error: assignErr } = await client
    .from('teaching_assignments')
    .select('id', { count: 'exact', head: true })
    .eq('teacher_id', teacherId);
  assertNoError(assignErr, 'Failed to check teaching assignments.');
  if ((count ?? 0) > 0) {
    throw new Error('Remove this teacher’s class assignments before deleting.');
  }

  const { error } = await client.from('teachers').delete().eq('id', teacherId);
  assertNoError(error, 'Failed to remove teacher.');
}

// --- Students ---

export async function listStudents(actor: User): Promise<Student[]> {
  const client = requireSupabase();
  let query = client
    .from('students')
    .select(
      'id, usn, name, email, department_id, section_id, semester, face_registered, face_samples_count, face_registered_at',
    )
    .order('usn');

  if (actor.role === 'admin' && actor.departmentId) {
    query = query.eq('department_id', actor.departmentId);
  } else if (actor.role === 'student' && actor.studentId) {
    query = query.eq('id', actor.studentId);
  } else if (actor.role !== 'super_admin' && actor.role !== 'teacher') {
    throw new PermissionError();
  }
  // Note: for teachers, RLS policy "Read scoped students" enforces assigned sections.

  const { data, error } = await query;
  assertNoError(error, 'Failed to load students.');
  return (data ?? []).map(mapStudent);
}

export async function getStudentById(actor: User, studentId: string): Promise<Student> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('students')
    .select(
      'id, usn, name, email, department_id, section_id, semester, face_registered, face_samples_count, face_registered_at',
    )
    .eq('id', studentId)
    .single();
  assertNoError(error, 'Student not found or outside your scope.');
  if (!data) throw new PermissionError('Student not found or outside your scope.');
  const student = mapStudent(data);
  if (actor.role === 'admin') assertDepartmentScope(actor, student.departmentId);
  if (actor.role === 'student' && student.id !== actor.studentId) {
    throw new PermissionError();
  }
  return student;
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

  const client = requireSupabase();
  if (input.sectionId) {
    const { data: sec, error: secErr } = await client
      .from('sections')
      .select('id, department_id')
      .eq('id', input.sectionId)
      .single();
    assertNoError(secErr, 'Selected section does not exist.');
    if (!sec || sec.department_id !== input.departmentId) {
      throw new Error('Selected section does not belong to the chosen department.');
    }
  }

  const { data, error } = await client
    .from('students')
    .insert({
      usn,
      name,
      email,
      department_id: input.departmentId,
      section_id: input.sectionId,
      semester: input.semester || 5,
      face_registered: false,
      face_samples_count: 0,
    })
    .select(
      'id, usn, name, email, department_id, section_id, semester, face_registered, face_samples_count, face_registered_at',
    )
    .single();

  if (error?.code === '23505') {
    throw new Error(`Student with USN "${usn}" or email "${email}" already exists.`);
  }
  assertNoError(error, 'Failed to create student.');
  if (!data) throw new Error('Student was not returned by the database.');
  return mapStudent(data);
}

export async function deleteStudent(actor: User, studentId: string): Promise<void> {
  requireCapability(actor, 'manage_students');
  const client = requireSupabase();

  const { data: stu, error: fetchErr } = await client
    .from('students')
    .select('id, department_id')
    .eq('id', studentId)
    .single();
  assertNoError(fetchErr, 'Student not found.');
  if (!stu) throw new Error('Student not found.');
  assertDepartmentScope(actor, stu.department_id);

  const { error } = await client.from('students').delete().eq('id', studentId);
  assertNoError(error, 'Failed to delete student.');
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
  const client = requireSupabase();

  const [deptsRes, secsRes, stusRes] = await Promise.all([
    client.from('departments').select('id, code'),
    client.from('sections').select('id, department_id, name'),
    client.from('students').select('usn, email'),
  ]);
  assertNoError(deptsRes.error, 'Failed to load departments for validation.');
  assertNoError(secsRes.error, 'Failed to load sections for validation.');
  assertNoError(stusRes.error, 'Failed to load existing students for validation.');

  const departments = deptsRes.data ?? [];
  const sections = secsRes.data ?? [];
  const seenUsns = new Set((stusRes.data ?? []).map((s) => s.usn.toUpperCase()));
  const seenEmails = new Set((stusRes.data ?? []).map((s) => s.email.toLowerCase()));
  const batchUsns = new Set<string>();
  const batchEmails = new Set<string>();

  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstLower = lines[0].toLowerCase();
  const startIdx = firstLower.includes('usn') && firstLower.includes('name') ? 1 : 0;
  const rows: CsvImportRow[] = [];

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const usn = (cols[0] ?? '').toUpperCase();
    const name = cols[1] ?? '';
    const email = (cols[2] ?? '').toLowerCase();
    const departmentCode = (cols[3] ?? '').toUpperCase();
    const sectionName = (cols[4] ?? '').toUpperCase();
    const semester = Math.min(8, Math.max(1, Number(cols[5] ?? '5') || 5));

    let error: string | undefined;
    const dept = departments.find((d) => d.code.toUpperCase() === departmentCode);
    if (!usn || !name || !email) {
      error = 'USN, Name, and Email are required';
    } else if (!dept) {
      error = `Unknown department "${departmentCode}"`;
    } else if (actor.role === 'admin' && actor.departmentId !== dept.id) {
      error = 'Department outside your admin scope';
    } else if (seenUsns.has(usn) || batchUsns.has(usn)) {
      error = `Duplicate USN "${usn}"`;
    } else if (seenEmails.has(email) || batchEmails.has(email)) {
      error = `Duplicate email "${email}"`;
    } else if (sectionName) {
      const sec = sections.find(
        (s) => s.department_id === dept.id && s.name.toUpperCase() === sectionName,
      );
      if (!sec) error = `Unknown section "${sectionName}" in ${departmentCode}`;
    }

    if (!error) {
      batchUsns.add(usn);
      batchEmails.add(email);
    }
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

  const client = requireSupabase();
  const [deptsRes, secsRes] = await Promise.all([
    client.from('departments').select('id, code'),
    client.from('sections').select('id, department_id, name'),
  ]);
  assertNoError(deptsRes.error, 'Failed to load departments.');
  assertNoError(secsRes.error, 'Failed to load sections.');

  const departments = deptsRes.data ?? [];
  const sections = secsRes.data ?? [];

  const payload = validRows.map((r) => {
    const dept = departments.find((d) => d.code.toUpperCase() === r.departmentCode);
    if (!dept) throw new Error(`Department "${r.departmentCode}" not found.`);
    assertDepartmentScope(actor, dept.id);
    const sec = r.sectionName
      ? sections.find(
          (s) => s.department_id === dept.id && s.name.toUpperCase() === r.sectionName,
        )
      : undefined;
    return {
      usn: r.usn,
      name: r.name,
      email: r.email,
      department_id: dept.id,
      section_id: sec?.id ?? null,
      semester: r.semester,
      face_registered: false,
      face_samples_count: 0,
    };
  });

  const { data, error } = await client.from('students').insert(payload).select('id');
  assertNoError(error, 'Failed to import students.');
  return data?.length ?? 0;
}

// --- Face Registration (status metadata only, no images stored) ---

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

  const client = requireSupabase();
  const { data: existing, error: fetchErr } = await client
    .from('students')
    .select('id, department_id')
    .eq('id', studentId)
    .single();
  assertNoError(fetchErr, 'Student not found.');
  if (!existing) throw new Error('Student not found.');
  assertDepartmentScope(actor, existing.department_id);

  const { data, error } = await client
    .from('students')
    .update({
      face_registered: true,
      face_samples_count: samplesCount,
      face_registered_at: new Date().toISOString(),
    })
    .eq('id', studentId)
    .select(
      'id, usn, name, email, department_id, section_id, semester, face_registered, face_samples_count, face_registered_at',
    )
    .single();

  assertNoError(error, 'Failed to save face registration status.');
  if (!data) throw new Error('Face registration was not saved by the database.');
  return mapStudent(data);
}

export async function clearStudentFace(actor: User, studentId: string): Promise<Student> {
  requireCapability(actor, 'register_face');
  const client = requireSupabase();

  const { data: existing, error: fetchErr } = await client
    .from('students')
    .select('id, department_id')
    .eq('id', studentId)
    .single();
  assertNoError(fetchErr, 'Student not found.');
  if (!existing) throw new Error('Student not found.');
  assertDepartmentScope(actor, existing.department_id);

  const { data, error } = await client
    .from('students')
    .update({
      face_registered: false,
      face_samples_count: 0,
      face_registered_at: null,
    })
    .eq('id', studentId)
    .select(
      'id, usn, name, email, department_id, section_id, semester, face_registered, face_samples_count, face_registered_at',
    )
    .single();

  assertNoError(error, 'Failed to reset face registration status.');
  if (!data) throw new Error('Face registration reset was not saved by the database.');
  return mapStudent(data);
}
