import type { DemoDatabase } from '../types/models';

// Bumped version key to clear all previously cached trial/demo data in localStorage
const DB_STORAGE_KEY = 'campus_attend_db_v2';
const LEGACY_KEYS = ['campus_attend_db_v1', 'campus_attend_user_id_v1'];
const SIMULATED_DELAY_MS = 40;

export function createEmptyDatabase(): DemoDatabase {
  return {
    version: 2,
    departments: [],
    sections: [],
    subjects: [],
    users: [],
    students: [],
    teachers: [],
    assignments: [],
    subjectAllotments: [],
    timetable: [],
    sessions: [],
    records: [],
    auditLogs: [],
    settings: {
      minAttendancePct: 75,
      minPresentMinutes: 40,
    },
  };
}

export function delay(ms = SIMULATED_DELAY_MS): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function purgeLegacyKeys(): void {
  for (const key of LEGACY_KEYS) {
    localStorage.removeItem(key);
  }
}

export function loadDatabaseSync(): DemoDatabase {
  purgeLegacyKeys();
  const raw = localStorage.getItem(DB_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DemoDatabase;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.students)) {
        return parsed;
      }
    } catch {
      // Fall back to empty database if corrupted
    }
  }
  const empty = createEmptyDatabase();
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(empty));
  return empty;
}

export function saveDatabaseSync(db: DemoDatabase): void {
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
}

export async function readDb(): Promise<DemoDatabase> {
  await delay();
  return loadDatabaseSync();
}

export async function writeDb<T>(mutator: (db: DemoDatabase) => T): Promise<T> {
  await delay();
  const db = loadDatabaseSync();
  const result = mutator(db);
  saveDatabaseSync(db);
  return result;
}

export async function resetDemoData(): Promise<DemoDatabase> {
  await delay(80);
  purgeLegacyKeys();
  const empty = createEmptyDatabase();
  saveDatabaseSync(empty);
  return empty;
}

export function nextId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
