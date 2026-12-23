import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Role, User } from '../types/models';
import { loadDatabaseSync } from './storage';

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
 * Resolves the role registered for an email address WITHOUT exposing other users.
 * Returns null if the email is not registered.
 */
export async function lookupRoleByEmail(email: string): Promise<Role | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('lookup_email_role', {
      p_email: normalized,
    });
    if (error) {
      throw new Error(error.message || 'Unable to verify email right now.');
    }
    return isRole(data) ? data : null;
  }

  // Fallback when Supabase credentials are not yet configured in env
  const db = loadDatabaseSync();
  const match = db.users.find((u) => u.email.trim().toLowerCase() === normalized);
  return match?.role ?? null;
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
  expectedRole: Role,
): Promise<User> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) throw new Error('Email address is required.');
  if (!password) throw new Error('Password is required.');

  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel (or .env.local).',
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalized,
    password,
  });

  if (error || !data.user) {
    throw new Error(error?.message || 'Invalid email or password.');
  }

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('id, role, name, email, department_id, teacher_id, student_id')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    throw new Error('Account profile not found. Please contact the system administrator.');
  }

  if (profile.role !== expectedRole) {
    await supabase.auth.signOut();
    throw new Error('This account does not match this sign-in portal.');
  }

  return mapSupabaseUser(profile as SupabaseUserRow);
}

export async function getCurrentAuthenticatedUser(): Promise<User | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) return null;

  const { data: profile } = await supabase
    .from('users')
    .select('id, role, name, email, department_id, teacher_id, student_id')
    .eq('id', data.session.user.id)
    .single();

  if (!profile) return null;
  return mapSupabaseUser(profile as SupabaseUserRow);
}

export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
  }
}
