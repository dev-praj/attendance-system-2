import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { ROLE_LABEL } from '../../auth/permissions';
import { Badge } from '../../components/common/Badge';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { listAuditLogs } from '../../services/auditService';
import { listDepartments } from '../../services/departmentService';
import type { AuditLog, Department } from '../../types/models';

export function AuditLogPage() {
  const { user, dataVersion } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [a, d] = await Promise.all([listAuditLogs(user), listDepartments(user)]);
      setLogs(a);
      setDepartments(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit log.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const deptMap = new Map(departments.map((d) => [d.id, d.code]));

  const columns: ColumnDef<AuditLog>[] = [
    {
      key: 'timestamp',
      header: 'When',
      sortValue: (r) => r.timestamp,
      csvValue: (r) => r.timestamp,
      render: (r) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-ink-muted">
          {new Date(r.timestamp).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Edited by',
      sortValue: (r) => r.actorName,
      csvValue: (r) => `${r.actorName} (${ROLE_LABEL[r.actorRole]})`,
      render: (r) => (
        <div>
          <div className="font-medium text-ink">{r.actorName}</div>
          <div className="text-xs text-ink-muted">{ROLE_LABEL[r.actorRole]}</div>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      sortValue: (r) => r.studentUsn,
      csvValue: (r) => `${r.studentUsn} ${r.studentName}`,
      render: (r) => (
        <div>
          <div className="text-xs font-semibold tabular-nums text-primary-ink">{r.studentUsn}</div>
          <div className="text-xs text-ink-muted">{r.studentName}</div>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Department',
      sortValue: (r) => deptMap.get(r.departmentId) ?? '',
      csvValue: (r) => deptMap.get(r.departmentId) ?? '',
      render: (r) => <Badge tone="neutral">{deptMap.get(r.departmentId) ?? '-'}</Badge>,
    },
    {
      key: 'change',
      header: 'Old → new',
      csvValue: (r) => `${r.oldValue} -> ${r.newValue}`,
      render: (r) => (
        <div className="text-xs tabular-nums">
          <span className="text-absent-ink line-through">{r.oldValue}</span>
          <span className="mx-1.5 text-ink-muted">→</span>
          <span className="font-semibold text-present-ink">{r.newValue}</span>
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      csvValue: (r) => r.reason,
      render: (r) => <span className="text-xs text-ink">{r.reason}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit log"
        description="Immutable log of post-submission attendance edits, reasons, and actors"
      />

      {loading ? (
        <LoadingState message="Loading audit trail..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={logs}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search by USN, student, actor, or reason..."
          searchText={(r) =>
            `${r.studentUsn} ${r.studentName} ${r.actorName} ${r.reason} ${r.oldValue} ${r.newValue}`
          }
          filters={[
            {
              id: 'dept',
              label: 'Departments',
              options: departments.map((d) => ({ label: d.code, value: d.id })),
              predicate: (r, val) => r.departmentId === val,
            },
          ]}
          exportFilename="attendance-audit-log.csv"
        />
      )}
    </div>
  );
}
