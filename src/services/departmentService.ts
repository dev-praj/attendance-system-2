import { canAccessDepartment, requireCapability } from '../auth/permissions';
import { assertNoError, requireSupabase } from '../lib/supabase';
import type { Department, User } from '../types/models';

function mapDepartment(row: { id: string; code: string; name: string }): Department {
  return { id: row.id, code: row.code, name: row.name };
}

export async function listDepartments(actor: User): Promise<Department[]> {
  const client = requireSupabase();
  let query = client.from('departments').select('id, code, name').order('code');
  if (actor.role !== 'super_admin' && actor.departmentId) {
    query = query.eq('id', actor.departmentId);
  }
  const { data, error } = await query;
  assertNoError(error, 'Failed to load departments.');
  const rows = (data ?? []).map(mapDepartment);
  if (actor.role === 'super_admin') return rows;
  return rows.filter((d) => canAccessDepartment(actor, d.id));
}

export async function createDepartment(
  actor: User,
  input: { code: string; name: string },
): Promise<Department> {
  requireCapability(actor, 'manage_departments');
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code || !name) throw new Error('Department code and name are required.');

  const client = requireSupabase();
  const { data, error } = await client
    .from('departments')
    .insert({ code, name })
    .select('id, code, name')
    .single();

  if (error?.code === '23505') {
    throw new Error(`Department code "${code}" already exists.`);
  }
  assertNoError(error, 'Failed to create department.');
  if (!data) throw new Error('Department was not returned by the database.');
  return mapDepartment(data);
}

export async function updateDepartment(
  actor: User,
  id: string,
  input: { code: string; name: string },
): Promise<Department> {
  requireCapability(actor, 'manage_departments');
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code || !name) throw new Error('Department code and name are required.');

  const client = requireSupabase();
  const { data, error } = await client
    .from('departments')
    .update({ code, name })
    .eq('id', id)
    .select('id, code, name')
    .single();

  if (error?.code === '23505') {
    throw new Error(`Department code "${code}" already exists.`);
  }
  assertNoError(error, 'Failed to update department.');
  if (!data) throw new Error('Department not found or update was rejected.');
  return mapDepartment(data);
}

export async function deleteDepartment(actor: User, id: string): Promise<void> {
  requireCapability(actor, 'manage_departments');
  const client = requireSupabase();

  const [{ count: studentCount, error: sErr }, { count: teacherCount, error: tErr }] =
    await Promise.all([
      client.from('students').select('id', { count: 'exact', head: true }).eq('department_id', id),
      client.from('teachers').select('id', { count: 'exact', head: true }).eq('department_id', id),
    ]);
  assertNoError(sErr, 'Failed to check students in department.');
  assertNoError(tErr, 'Failed to check teachers in department.');

  if ((studentCount ?? 0) > 0 || (teacherCount ?? 0) > 0) {
    throw new Error('Cannot delete a department that still has students or teachers.');
  }

  const { error } = await client.from('departments').delete().eq('id', id);
  assertNoError(error, 'Failed to delete department.');
}
