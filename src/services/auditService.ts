import { requireCapability } from '../auth/permissions';
import { assertNoError, requireSupabase } from '../lib/supabase';
import type { AuditLog, Role, User } from '../types/models';

export async function listAuditLogs(actor: User): Promise<AuditLog[]> {
  requireCapability(actor, 'view_audit_log');
  const client = requireSupabase();
  const { data, error } = await client
    .from('audit_logs')
    .select(
      'id, session_id, record_id, student_usn, student_name, department_id, old_value, new_value, reason, actor_user_id, actor_name, actor_role, timestamp',
    )
    .order('timestamp', { ascending: false });

  assertNoError(error, 'Failed to load audit logs.');
  return (data ?? []).map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    recordId: row.record_id,
    studentUsn: row.student_usn,
    studentName: row.student_name,
    departmentId: row.department_id,
    oldValue: row.old_value,
    newValue: row.new_value,
    reason: row.reason,
    actorUserId: row.actor_user_id ?? '',
    actorName: row.actor_name,
    actorRole: row.actor_role as Role,
    timestamp: row.timestamp,
  }));
}
