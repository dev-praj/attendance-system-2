import { requireCapability } from '../auth/permissions';
import { assertNoError, requireSupabase } from '../lib/supabase';
import type { SystemSettings, User } from '../types/models';

export async function getSettings(): Promise<SystemSettings> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('system_settings')
    .select('min_attendance_pct, min_present_minutes')
    .eq('id', 1)
    .single();

  assertNoError(error, 'Failed to load settings.');
  if (!data) throw new Error('System settings row not found in database.');

  return {
    minAttendancePct: data.min_attendance_pct,
    minPresentMinutes: data.min_present_minutes,
  };
}

export async function updateSettings(actor: User, input: SystemSettings): Promise<SystemSettings> {
  requireCapability(actor, 'manage_settings');
  if (input.minAttendancePct < 1 || input.minAttendancePct > 100) {
    throw new Error('Minimum attendance percentage must be between 1 and 100.');
  }
  if (input.minPresentMinutes < 1 || input.minPresentMinutes > 180) {
    throw new Error('Minimum present minutes must be between 1 and 180.');
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('system_settings')
    .update({
      min_attendance_pct: Math.round(input.minAttendancePct),
      min_present_minutes: Math.round(input.minPresentMinutes),
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)
    .select('min_attendance_pct, min_present_minutes')
    .single();

  assertNoError(error, 'Failed to save settings.');
  if (!data) throw new Error('Settings were not saved by the database.');

  return {
    minAttendancePct: data.min_attendance_pct,
    minPresentMinutes: data.min_present_minutes,
  };
}
