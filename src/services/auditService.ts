import { requireCapability } from '../auth/permissions';
import type { AuditLog, User } from '../types/models';
import { readDb } from './storage';

export async function listAuditLogs(actor: User): Promise<AuditLog[]> {
  requireCapability(actor, 'view_audit_log');
  const db = await readDb();
  return [...db.auditLogs].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}
