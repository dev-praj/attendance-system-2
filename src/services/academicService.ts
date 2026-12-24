import {
  assertAssignmentScope,
  assertDepartmentScope,
  PermissionError,
  requireCapability,
} from '../auth/permissions';
import { assertNoError, requireSupabase } from '../lib/supabase';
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

function mapSubject(row: {
  id: string;
  department_id: string;
  code: string;
  name: string;
  credits: number;
}): Subject {
  return {
    id: row.id,
    departmentId: row.department_id,
    code: row.code,
    name: row.name,
    credits: row.credits,
  };
}

function mapSection(row: {
  id: string;
  department_id: string;
  name: string;
  semester: number;
}): Section {
  return {
    id: row.id,
    departmentId: row.department_id,
    name: row.name,
    semester: row.semester,
  };
}

function mapAssignment(row: {
  id: string;
  department_id: string;
  teacher_id: string;
  subject_id: string;
  section_id: string;
  schedule_days: string[];
  schedule_time: string;
}): TeachingAssignment {
  return {
    id: row.id,
    departmentId: row.department_id,
    teacherId: row.teacher_id,
    subjectId: row.subject_id,
    sectionId: row.section_id,
    scheduleDays: row.schedule_days ?? [],
    scheduleTime: row.schedule_time,
  };
}

function mapAllotment(row: {
  id: string;
  department_id: string;
  student_id: string;
  subject_id: string;
  teacher_id: string;
  section_id: string | null;
  updated_at: string;
}): SubjectAllotment {
  return {
    id: row.id,
    departmentId: row.department_id,
    studentId: row.student_id,
    subjectId: row.subject_id,
    teacherId: row.teacher_id,
    sectionId: row.section_id,
    updatedAt: row.updated_at,
  };
}

function mapTimetableSlot(row: {
  id: string;
  department_id: string;
  section_id: string;
  day: string;
  start_time: string;
  end_time: string;
  subject_id: string;
  teacher_id: string;
  room: string;
}): TimetableSlot {
  return {
    id: row.id,
    departmentId: row.department_id,
    sectionId: row.section_id,
    day: row.day as TimetableDay,
    startTime: row.start_time,
    endTime: row.end_time,
    subjectId: row.subject_id,
    teacherId: row.teacher_id,
    room: row.room,
  };
}

// --- Subjects ---

export async function listSubjects(actor: User): Promise<Subject[]> {
  const client = requireSupabase();
  let query = client.from('subjects').select('id, department_id, code, name, credits').order('code');
  if (actor.role !== 'super_admin' && actor.departmentId) {
    query = query.eq('department_id', actor.departmentId);
  }
  const { data, error } = await query;
  assertNoError(error, 'Failed to load subjects.');
  return (data ?? []).map(mapSubject);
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

  const client = requireSupabase();
  const { data, error } = await client
    .from('subjects')
    .insert({
      department_id: input.departmentId,
      code,
      name,
      credits: Math.min(10, Math.max(1, Number(input.credits) || 3)),
    })
    .select('id, department_id, code, name, credits')
    .single();

  if (error?.code === '23505') {
    throw new Error(`Subject code "${code}" already exists.`);
  }
  assertNoError(error, 'Failed to create subject.');
  if (!data) throw new Error('Subject was not returned by the database.');
  return mapSubject(data);
}

export async function deleteSubject(actor: User, subjectId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');
  const client = requireSupabase();

  const { data: sub, error: fetchErr } = await client
    .from('subjects')
    .select('id, department_id')
    .eq('id', subjectId)
    .single();
  assertNoError(fetchErr, 'Subject not found.');
  if (!sub) throw new Error('Subject not found.');
  assertDepartmentScope(actor, sub.department_id);

  const { count, error: asgErr } = await client
    .from('teaching_assignments')
    .select('id', { count: 'exact', head: true })
    .eq('subject_id', subjectId);
  assertNoError(asgErr, 'Failed to check subject assignments.');
  if ((count ?? 0) > 0) {
    throw new Error('Cannot delete a subject with active teaching assignments.');
  }

  const { error } = await client.from('subjects').delete().eq('id', subjectId);
  assertNoError(error, 'Failed to delete subject.');
}

// --- Sections ---

export async function listSections(actor: User): Promise<Section[]> {
  const client = requireSupabase();
  let query = client.from('sections').select('id, department_id, name, semester').order('name');
  if (actor.role === 'admin' && actor.departmentId) {
    query = query.eq('department_id', actor.departmentId);
  }
  const { data, error } = await query;
  assertNoError(error, 'Failed to load sections.');
  const all = (data ?? []).map(mapSection);

  if (actor.role === 'teacher' && actor.teacherId) {
    const [asgsRes, allsRes] = await Promise.all([
      client.from('teaching_assignments').select('section_id').eq('teacher_id', actor.teacherId),
      client.from('subject_allotments').select('section_id').eq('teacher_id', actor.teacherId),
    ]);
    assertNoError(asgsRes.error, 'Failed to load teacher sections.');
    assertNoError(allsRes.error, 'Failed to load teacher allotted sections.');
    const secIds = new Set<string>();
    for (const a of asgsRes.data ?? []) {
      if (a.section_id) secIds.add(a.section_id);
    }
    for (const a of allsRes.data ?? []) {
      if (a.section_id) secIds.add(a.section_id);
    }
    return all.filter((s) => secIds.has(s.id));
  }
  if (actor.role === 'student' && actor.studentId) {
    const { data: stu, error: stuErr } = await client
      .from('students')
      .select('section_id')
      .eq('id', actor.studentId)
      .single();
    assertNoError(stuErr, 'Failed to load student section.');
    return stu?.section_id ? all.filter((s) => s.id === stu.section_id) : [];
  }
  return all;
}

export async function createSection(
  actor: User,
  input: { departmentId: string; name: string; semester: number },
): Promise<Section> {
  requireCapability(actor, 'manage_academics');
  assertDepartmentScope(actor, input.departmentId);
  const name = input.name.trim().toUpperCase();
  const semester = Math.min(8, Math.max(1, Number(input.semester) || 5));
  if (!name) throw new Error('Section name is required.');

  const client = requireSupabase();
  const { data, error } = await client
    .from('sections')
    .insert({ department_id: input.departmentId, name, semester })
    .select('id, department_id, name, semester')
    .single();

  if (error?.code === '23505') {
    throw new Error(`Section "${name}" already exists in this department.`);
  }
  assertNoError(error, 'Failed to create section.');
  if (!data) throw new Error('Section was not returned by the database.');
  return mapSection(data);
}

export async function deleteSection(actor: User, sectionId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');
  const client = requireSupabase();

  const { data: sec, error: fetchErr } = await client
    .from('sections')
    .select('id, department_id')
    .eq('id', sectionId)
    .single();
  assertNoError(fetchErr, 'Section not found.');
  if (!sec) throw new Error('Section not found.');
  assertDepartmentScope(actor, sec.department_id);

  const [{ count: stuCount, error: sErr }, { count: asgCount, error: aErr }] =
    await Promise.all([
      client.from('students').select('id', { count: 'exact', head: true }).eq('section_id', sectionId),
      client.from('teaching_assignments').select('id', { count: 'exact', head: true }).eq('section_id', sectionId),
    ]);
  assertNoError(sErr, 'Failed to check students in section.');
  assertNoError(aErr, 'Failed to check assignments for section.');

  if ((stuCount ?? 0) > 0) {
    throw new Error('Cannot delete a section that still has allotted students.');
  }
  if ((asgCount ?? 0) > 0) {
    throw new Error('Remove teaching assignments for this section first.');
  }

  const { error } = await client.from('sections').delete().eq('id', sectionId);
  assertNoError(error, 'Failed to delete section.');
}

// --- Class Allotment ---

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
  const client = requireSupabase();

  const { data: targetSec, error: secErr } = await client
    .from('sections')
    .select('id, department_id, name, semester')
    .eq('id', input.sectionId)
    .single();
  assertNoError(secErr, 'Target section not found.');
  if (!targetSec) throw new Error('Target section not found.');
  assertDepartmentScope(actor, targetSec.department_id);

  const [deptStusRes, secsRes] = await Promise.all([
    client
      .from('students')
      .select(
        'id, usn, name, email, department_id, section_id, semester, face_registered, face_samples_count, face_registered_at',
      )
      .eq('department_id', targetSec.department_id)
      .order('usn'),
    client.from('sections').select('id, name').eq('department_id', targetSec.department_id),
  ]);
  assertNoError(deptStusRes.error, 'Failed to load students.');
  assertNoError(secsRes.error, 'Failed to load sections.');

  const deptStudents: Student[] = (deptStusRes.data ?? []).map((row) => ({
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
  }));

  let matched: Student[] = [];
  if (input.mode === 'range') {
    const from = (input.usnFrom ?? '').trim().toUpperCase();
    const to = (input.usnTo ?? '').trim().toUpperCase();
    if (!from || !to) throw new Error('Both start and end USN are required.');
    const [low, high] = from <= to ? [from, to] : [to, from];
    matched = deptStudents.filter((s) => s.usn >= low && s.usn <= high);
  } else {
    const idSet = new Set(input.studentIds ?? []);
    matched = deptStudents.filter((s) => idSet.has(s.id));
  }

  const sectionMap = new Map((secsRes.data ?? []).map((s) => [s.id, s.name]));
  return matched.map((student) => ({
    student,
    currentSectionName: student.sectionId ? sectionMap.get(student.sectionId) ?? null : null,
    hasOverlap: Boolean(student.sectionId && student.sectionId !== targetSec.id),
  }));
}

export async function commitClassAllotment(
  actor: User,
  sectionId: string,
  studentIds: string[],
): Promise<number> {
  requireCapability(actor, 'manage_academics');
  if (studentIds.length === 0) throw new Error('No students selected for allotment.');

  const client = requireSupabase();
  const { data: targetSec, error: secErr } = await client
    .from('sections')
    .select('id, department_id, semester')
    .eq('id', sectionId)
    .single();
  assertNoError(secErr, 'Target section not found.');
  if (!targetSec) throw new Error('Target section not found.');
  assertDepartmentScope(actor, targetSec.department_id);

  const { data, error } = await client
    .from('students')
    .update({ section_id: targetSec.id, semester: targetSec.semester })
    .in('id', studentIds)
    .eq('department_id', targetSec.department_id)
    .select('id');

  assertNoError(error, 'Failed to allot students.');
  return data?.length ?? 0;
}

// --- Teaching Assignments ---

export async function listAssignments(actor: User): Promise<TeachingAssignment[]> {
  const client = requireSupabase();
  let query = client
    .from('teaching_assignments')
    .select('id, department_id, teacher_id, subject_id, section_id, schedule_days, schedule_time');

  if (actor.role === 'admin' && actor.departmentId) {
    query = query.eq('department_id', actor.departmentId);
  } else if (actor.role === 'teacher' && actor.teacherId) {
    query = query.eq('teacher_id', actor.teacherId);
  } else if (actor.role !== 'super_admin' && actor.role !== 'student') {
    throw new PermissionError();
  }

  const { data, error } = await query;
  assertNoError(error, 'Failed to load teaching assignments.');
  return (data ?? []).map(mapAssignment);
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

  const client = requireSupabase();
  const [tchRes, subRes, secRes] = await Promise.all([
    client.from('teachers').select('id, department_id').eq('id', input.teacherId).single(),
    client.from('subjects').select('id, department_id').eq('id', input.subjectId).single(),
    client.from('sections').select('id, department_id').eq('id', input.sectionId).single(),
  ]);
  if (!tchRes.data || !subRes.data || !secRes.data) {
    throw new Error('Invalid teacher, subject, or section.');
  }
  if (
    tchRes.data.department_id !== input.departmentId ||
    subRes.data.department_id !== input.departmentId ||
    secRes.data.department_id !== input.departmentId
  ) {
    throw new Error('Teacher, subject, and section must belong to the same department.');
  }

  const draft: TeachingAssignment = {
    id: '',
    departmentId: input.departmentId,
    teacherId: input.teacherId,
    subjectId: input.subjectId,
    sectionId: input.sectionId,
    scheduleDays: input.scheduleDays.length > 0 ? input.scheduleDays : ['Mon', 'Wed', 'Fri'],
    scheduleTime: input.scheduleTime || '09:00',
  };
  assertAssignmentScope(actor, draft);

  const { data, error } = await client
    .from('teaching_assignments')
    .insert({
      department_id: input.departmentId,
      teacher_id: input.teacherId,
      subject_id: input.subjectId,
      section_id: input.sectionId,
      schedule_days: draft.scheduleDays,
      schedule_time: draft.scheduleTime,
    })
    .select('id, department_id, teacher_id, subject_id, section_id, schedule_days, schedule_time')
    .single();

  if (error?.code === '23505') {
    throw new Error('This teaching assignment already exists.');
  }
  assertNoError(error, 'Failed to create teaching assignment.');
  if (!data) throw new Error('Assignment was not returned by the database.');
  return mapAssignment(data);
}

export async function deleteAssignment(actor: User, assignmentId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');
  const client = requireSupabase();

  const { data: asg, error: fetchErr } = await client
    .from('teaching_assignments')
    .select('id, department_id')
    .eq('id', assignmentId)
    .single();
  assertNoError(fetchErr, 'Assignment not found.');
  if (!asg) throw new Error('Assignment not found.');
  assertDepartmentScope(actor, asg.department_id);

  const { error } = await client.from('teaching_assignments').delete().eq('id', assignmentId);
  assertNoError(error, 'Failed to delete assignment.');
}

// --- Subject Allotment (Student -> Subject + Teacher) ---

export async function listSubjectAllotments(actor: User): Promise<SubjectAllotment[]> {
  const client = requireSupabase();
  let query = client
    .from('subject_allotments')
    .select('id, department_id, student_id, subject_id, teacher_id, section_id, updated_at')
    .order('updated_at', { ascending: false });

  if (actor.role === 'admin' && actor.departmentId) {
    query = query.eq('department_id', actor.departmentId);
  } else if (actor.role === 'teacher' && actor.teacherId) {
    query = query.eq('teacher_id', actor.teacherId);
  } else if (actor.role === 'student' && actor.studentId) {
    query = query.eq('student_id', actor.studentId);
  } else if (actor.role !== 'super_admin') {
    throw new PermissionError();
  }

  const { data, error } = await query;
  assertNoError(error, 'Failed to load subject allotments.');
  return (data ?? []).map(mapAllotment);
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
  const client = requireSupabase();

  const [stuRes, subRes, tchRes] = await Promise.all([
    client.from('students').select('id, department_id, section_id').eq('id', input.studentId).single(),
    client.from('subjects').select('id, department_id').eq('id', input.subjectId).single(),
    client.from('teachers').select('id, department_id').eq('id', input.teacherId).single(),
  ]);
  if (!stuRes.data || !subRes.data || !tchRes.data) {
    throw new Error('Invalid student, subject, or teacher.');
  }
  if (
    stuRes.data.department_id !== input.departmentId ||
    subRes.data.department_id !== input.departmentId ||
    tchRes.data.department_id !== input.departmentId
  ) {
    throw new Error('Student, subject, and teacher must belong to the same department.');
  }

  const { data, error } = await client
    .from('subject_allotments')
    .upsert(
      {
        department_id: input.departmentId,
        student_id: stuRes.data.id,
        subject_id: subRes.data.id,
        teacher_id: tchRes.data.id,
        section_id: stuRes.data.section_id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'student_id,subject_id' },
    )
    .select('id, department_id, student_id, subject_id, teacher_id, section_id, updated_at')
    .single();

  assertNoError(error, 'Failed to save subject allotment.');
  if (!data) throw new Error('Subject allotment was not returned by the database.');

  // Ensure the teacher also has a matching teaching assignment for this class/section
  // so it appears in Today's classes, Take attendance, and My students.
  if (stuRes.data.section_id) {
    await client.from('teaching_assignments').upsert(
      {
        department_id: input.departmentId,
        teacher_id: tchRes.data.id,
        subject_id: subRes.data.id,
        section_id: stuRes.data.section_id,
      },
      { onConflict: 'teacher_id,subject_id,section_id', ignoreDuplicates: true },
    );
  }

  return mapAllotment(data);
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

  const client = requireSupabase();
  const [stusRes, subRes, tchRes] = await Promise.all([
    client
      .from('students')
      .select('id, department_id, section_id')
      .in('id', input.studentIds)
      .eq('department_id', input.departmentId),
    client.from('subjects').select('id, department_id').eq('id', input.subjectId).single(),
    client.from('teachers').select('id, department_id').eq('id', input.teacherId).single(),
  ]);
  assertNoError(stusRes.error, 'Failed to load students.');
  if (!subRes.data || !tchRes.data) throw new Error('Invalid subject or teacher.');
  if (
    subRes.data.department_id !== input.departmentId ||
    tchRes.data.department_id !== input.departmentId
  ) {
    throw new Error('Subject and teacher must belong to the selected department.');
  }

  const now = new Date().toISOString();
  const payload = (stusRes.data ?? []).map((stu) => ({
    department_id: input.departmentId,
    student_id: stu.id,
    subject_id: subRes.data.id,
    teacher_id: tchRes.data.id,
    section_id: stu.section_id,
    updated_at: now,
  }));

  if (payload.length === 0) return 0;
  const { data, error } = await client
    .from('subject_allotments')
    .upsert(payload, { onConflict: 'student_id,subject_id' })
    .select('id');
  assertNoError(error, 'Failed to bulk allot subject.');

  // Ensure matching teaching_assignments rows exist for any allotted sections
  const uniqueSections = Array.from(
    new Set(payload.map((p) => p.section_id).filter((id): id is string => Boolean(id))),
  );
  if (uniqueSections.length > 0) {
    await client.from('teaching_assignments').upsert(
      uniqueSections.map((sectionId) => ({
        department_id: input.departmentId,
        teacher_id: tchRes.data.id,
        subject_id: subRes.data.id,
        section_id: sectionId,
      })),
      { onConflict: 'teacher_id,subject_id,section_id', ignoreDuplicates: true },
    );
  }

  return data?.length ?? 0;
}

export async function updateSubjectAllotment(
  actor: User,
  allotmentId: string,
  input: { subjectId: string; teacherId: string },
): Promise<SubjectAllotment> {
  requireCapability(actor, 'manage_academics');
  const client = requireSupabase();

  const { data: target, error: fetchErr } = await client
    .from('subject_allotments')
    .select('id, department_id, student_id, subject_id')
    .eq('id', allotmentId)
    .single();
  assertNoError(fetchErr, 'Subject allotment not found.');
  if (!target) throw new Error('Subject allotment not found.');
  assertDepartmentScope(actor, target.department_id);

  const [subRes, tchRes] = await Promise.all([
    client.from('subjects').select('id, department_id').eq('id', input.subjectId).single(),
    client.from('teachers').select('id, department_id').eq('id', input.teacherId).single(),
  ]);
  if (!subRes.data || !tchRes.data) throw new Error('Invalid subject or teacher.');
  if (
    subRes.data.department_id !== target.department_id ||
    tchRes.data.department_id !== target.department_id
  ) {
    throw new Error('Subject and teacher must belong to the same department.');
  }

  const { data, error } = await client
    .from('subject_allotments')
    .update({
      subject_id: subRes.data.id,
      teacher_id: tchRes.data.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', allotmentId)
    .select('id, department_id, student_id, subject_id, teacher_id, section_id, updated_at')
    .single();

  if (error?.code === '23505') {
    throw new Error('This student is already allotted that subject.');
  }
  assertNoError(error, 'Failed to update subject allotment.');
  if (!data) throw new Error('Subject allotment update was not saved.');

  if (data.section_id) {
    await client.from('teaching_assignments').upsert(
      {
        department_id: target.department_id,
        teacher_id: tchRes.data.id,
        subject_id: subRes.data.id,
        section_id: data.section_id,
      },
      { onConflict: 'teacher_id,subject_id,section_id', ignoreDuplicates: true },
    );
  }

  return mapAllotment(data);
}

export async function deleteSubjectAllotment(actor: User, allotmentId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');
  const client = requireSupabase();

  const { data: target, error: fetchErr } = await client
    .from('subject_allotments')
    .select('id, department_id')
    .eq('id', allotmentId)
    .single();
  assertNoError(fetchErr, 'Subject allotment not found.');
  if (!target) throw new Error('Subject allotment not found.');
  assertDepartmentScope(actor, target.department_id);

  const { error } = await client.from('subject_allotments').delete().eq('id', allotmentId);
  assertNoError(error, 'Failed to remove subject allotment.');
}

// --- Timetable ---

export async function listTimetableSlots(actor: User): Promise<TimetableSlot[]> {
  const client = requireSupabase();
  let query = client
    .from('timetable_slots')
    .select('id, department_id, section_id, day, start_time, end_time, subject_id, teacher_id, room');

  if (actor.role === 'admin' && actor.departmentId) {
    query = query.eq('department_id', actor.departmentId);
  } else if (actor.role === 'teacher' && actor.teacherId) {
    query = query.eq('teacher_id', actor.teacherId);
  } else if (actor.role !== 'super_admin' && actor.role !== 'student') {
    throw new PermissionError();
  }

  const { data, error } = await query;
  assertNoError(error, 'Failed to load timetable slots.');
  return (data ?? []).map(mapTimetableSlot);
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

  const client = requireSupabase();
  const [secRes, subRes, tchRes, daySlotsRes] = await Promise.all([
    client.from('sections').select('id, name, department_id').eq('id', input.sectionId).single(),
    client.from('subjects').select('id, department_id').eq('id', input.subjectId).single(),
    client.from('teachers').select('id, name, department_id').eq('id', input.teacherId).single(),
    client
      .from('timetable_slots')
      .select('id, section_id, teacher_id, start_time, end_time')
      .eq('department_id', input.departmentId)
      .eq('day', input.day),
  ]);
  if (!secRes.data || !subRes.data || !tchRes.data) {
    throw new Error('Invalid section, subject, or teacher.');
  }
  assertNoError(daySlotsRes.error, 'Failed to check timetable conflicts.');

  const daySlots = daySlotsRes.data ?? [];
  const secConflict = daySlots.find(
    (t) =>
      t.section_id === input.sectionId &&
      t.start_time < input.endTime &&
      t.end_time > input.startTime,
  );
  if (secConflict) {
    throw new Error(
      `Section ${secRes.data.name} already has a class on ${input.day} between ${secConflict.start_time} and ${secConflict.end_time}.`,
    );
  }
  const tchConflict = daySlots.find(
    (t) =>
      t.teacher_id === input.teacherId &&
      t.start_time < input.endTime &&
      t.end_time > input.startTime,
  );
  if (tchConflict) {
    throw new Error(
      `${tchRes.data.name} is already scheduled on ${input.day} between ${tchConflict.start_time} and ${tchConflict.end_time}.`,
    );
  }

  const { data, error } = await client
    .from('timetable_slots')
    .insert({
      department_id: input.departmentId,
      section_id: input.sectionId,
      day: input.day,
      start_time: input.startTime,
      end_time: input.endTime,
      subject_id: input.subjectId,
      teacher_id: input.teacherId,
      room: input.room.trim() || 'TBD',
    })
    .select('id, department_id, section_id, day, start_time, end_time, subject_id, teacher_id, room')
    .single();

  assertNoError(error, 'Failed to add class to timetable.');
  if (!data) throw new Error('Timetable slot was not returned by the database.');
  return mapTimetableSlot(data);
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

  const client = requireSupabase();
  const { data: existing, error: fetchErr } = await client
    .from('timetable_slots')
    .select('id, department_id')
    .eq('id', slotId)
    .single();
  assertNoError(fetchErr, 'Timetable slot not found.');
  if (!existing) throw new Error('Timetable slot not found.');
  assertDepartmentScope(actor, existing.department_id);

  const [secRes, tchRes, daySlotsRes] = await Promise.all([
    client.from('sections').select('id, name').eq('id', input.sectionId).single(),
    client.from('teachers').select('id, name').eq('id', input.teacherId).single(),
    client
      .from('timetable_slots')
      .select('id, section_id, teacher_id, start_time, end_time')
      .eq('department_id', existing.department_id)
      .eq('day', input.day)
      .neq('id', slotId),
  ]);
  assertNoError(daySlotsRes.error, 'Failed to check timetable conflicts.');

  const daySlots = daySlotsRes.data ?? [];
  const secConflict = daySlots.find(
    (t) =>
      t.section_id === input.sectionId &&
      t.start_time < input.endTime &&
      t.end_time > input.startTime,
  );
  if (secConflict) {
    throw new Error(
      `Section ${secRes.data?.name ?? ''} already has a class on ${input.day} between ${secConflict.start_time} and ${secConflict.end_time}.`,
    );
  }
  const tchConflict = daySlots.find(
    (t) =>
      t.teacher_id === input.teacherId &&
      t.start_time < input.endTime &&
      t.end_time > input.startTime,
  );
  if (tchConflict) {
    throw new Error(
      `${tchRes.data?.name ?? 'Teacher'} is already scheduled on ${input.day} between ${tchConflict.start_time} and ${tchConflict.end_time}.`,
    );
  }

  const { data, error } = await client
    .from('timetable_slots')
    .update({
      section_id: input.sectionId,
      day: input.day,
      start_time: input.startTime,
      end_time: input.endTime,
      subject_id: input.subjectId,
      teacher_id: input.teacherId,
      room: input.room.trim() || 'TBD',
    })
    .eq('id', slotId)
    .select('id, department_id, section_id, day, start_time, end_time, subject_id, teacher_id, room')
    .single();

  assertNoError(error, 'Failed to update timetable slot.');
  if (!data) throw new Error('Timetable slot update was not saved.');
  return mapTimetableSlot(data);
}

export async function deleteTimetableSlot(actor: User, slotId: string): Promise<void> {
  requireCapability(actor, 'manage_academics');
  const client = requireSupabase();

  const { data: slot, error: fetchErr } = await client
    .from('timetable_slots')
    .select('id, department_id')
    .eq('id', slotId)
    .single();
  assertNoError(fetchErr, 'Timetable slot not found.');
  if (!slot) throw new Error('Timetable slot not found.');
  assertDepartmentScope(actor, slot.department_id);

  const { error } = await client.from('timetable_slots').delete().eq('id', slotId);
  assertNoError(error, 'Failed to delete timetable slot.');
}
