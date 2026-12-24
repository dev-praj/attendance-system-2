import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase';
import type { Role, User } from '../types/models';

const VALID_ROLES: readonly Role[] = ['super_admin', 'admin', 'teacher', 'student'];

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && VALID_ROLES.includes(value as Role);
}

interface SupabaseUserRow {
  id: string;
  role: Role;
  name: string;
  email: string;
  department_id: string | null;
  teacher_id: string | null;
  student_id: string | null;
}

function mapSupabaseUser(row: SupabaseUserRow): User {
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    email: row.email,
    departmentId: row.department_id ?? undefined,
    teacherId: row.teacher_id ?? undefined,
    studentId: row.student_id ?? undefined,
  };
}

/**
 * Resolves the role registered for an email address via Supabase RPC.
 * Never falls back to localStorage.
 */
export async function lookupRoleByEmail(email: string): Promise<Role | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('lookup_email_role', {
    p_email: normalized,
  });
  if (error) {
    throw new Error(error.message || 'Unable to verify email right now.');
  }
  return isRole(data) ? data : null;
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
  expectedRole: Role,
): Promise<User> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) throw new Error('Email address is required.');
  if (!password) throw new Error('Password is required.');

  const client = requireSupabase();

  const { data, error } = await client.auth.signInWithPassword({
    email: normalized,
    password,
  });

  if (error || !data.user) {
    throw new Error(error?.message || 'Invalid email or password.');
  }

  const { data: profile, error: profileError } = await client
    .from('users')
    .select('id, role, name, email, department_id, teacher_id, student_id')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    await client.auth.signOut();
    throw new Error('Account profile not found. Please contact the system administrator.');
  }

  if (profile.role !== expectedRole) {
    await client.auth.signOut();
    throw new Error('This account does not match this sign-in portal.');
  }

  return mapSupabaseUser(profile as SupabaseUserRow);
}

export async function getCurrentAuthenticatedUser(): Promise<User | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) return null;

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('id, role, name, email, department_id, teacher_id, student_id')
    .eq('id', data.session.user.id)
    .single();

  if (profileError || !profile) return null;
  return mapSupabaseUser(profile as SupabaseUserRow);
}

export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(error.message || 'Failed to sign out.');
    }
  }
}
