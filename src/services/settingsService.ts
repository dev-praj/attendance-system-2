import { requireCapability } from '../auth/permissions';
import type { SystemSettings, User } from '../types/models';
import { readDb, writeDb } from './storage';

export async function getSettings(): Promise<SystemSettings> {
  const db = await readDb();
  return db.settings;
}

export async function updateSettings(actor: User, input: SystemSettings): Promise<SystemSettings> {
  requireCapability(actor, 'manage_settings');
  if (input.minAttendancePct < 1 || input.minAttendancePct > 100) {
    throw new Error('Minimum attendance percentage must be between 1 and 100.');
  }
  if (input.minPresentMinutes < 1 || input.minPresentMinutes > 180) {
    throw new Error('Minimum present minutes must be between 1 and 180.');
  }
  return writeDb((db) => {
    db.settings = {
      minAttendancePct: Math.round(input.minAttendancePct),
      minPresentMinutes: Math.round(input.minPresentMinutes),
    };
    return { ...db.settings };
  });
}
