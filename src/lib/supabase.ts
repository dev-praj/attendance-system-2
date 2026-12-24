import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Database is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
    );
  }
  return supabase;
}

export function assertNoError(
  error: { message: string; code?: string } | null,
  fallbackMessage: string,
): void {
  if (!error) return;
  if (error.code === '23505') {
    throw new Error(error.message || 'A record with this unique value already exists.');
  }
  if (error.code === '42501') {
    throw new Error('Permission denied by database security policy.');
  }
  throw new Error(error.message || fallbackMessage);
}
