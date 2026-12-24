import { Plus, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { useToast } from '../../components/common/Toast';
import { listDepartments } from '../../services/departmentService';
import { createAdmin, deleteAdmin, listAdmins } from '../../services/userService';
import type { Department, User } from '../../types/models';

export function AdminsPage() {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [admins, setAdmins] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<User | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [a, d] = await Promise.all([listAdmins(user), listDepartments(user)]);
      setAdmins(a);
      setDepartments(d);
      if (d[0] && !departmentId) setDepartmentId(d[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load department admins.');
    } finally {
      setLoading(false);
    }
  }, [user, departmentId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const deptMap = new Map(departments.map((d) => [d.id, d]));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setFormError(null);
    try {
      await createAdmin(user, { name, email, departmentId, password });
      setFormOpen(false);
      setName('');
      setEmail('');
      setPassword('');
      pushToast('Department admin added.');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Create failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setSaving(true);
    try {
      await deleteAdmin(user, deleting.id);
      pushToast('Admin access removed.', 'info');
      setDeleting(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<User>[] = [
    {
      key: 'name',
      header: 'Admin name',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-medium text-ink">{r.name}</span>,
    },
    {
      key: 'email',
      header: 'Email',
      sortValue: (r) => r.email,
      csvValue: (r) => r.email,
      render: (r) => <span className="text-ink-muted">{r.email}</span>,
    },
    {
      key: 'department',
      header: 'Department',
      sortValue: (r) => deptMap.get(r.departmentId ?? '')?.code ?? '',
      csvValue: (r) => deptMap.get(r.departmentId ?? '')?.name ?? '',
      render: (r) => {
        const d = deptMap.get(r.departmentId ?? '');
        return d ? <Badge tone="accent">{d.code}</Badge> : '-';
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setDeleting(r)}
          className="text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          Remove
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Department admins"
        description="Assign department heads (scoped to their own department)"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setFormError(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add admin
          </Button>
        }
      />

      {loading ? (
        <LoadingState message="Loading department admins..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={admins}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search admins..."
          searchText={(r) => `${r.name} ${r.email} ${deptMap.get(r.departmentId ?? '')?.code ?? ''}`}
          filters={[
            {
              id: 'dept',
              label: 'Departments',
              options: departments.map((d) => ({ label: d.code, value: d.id })),
              predicate: (r, val) => r.departmentId === val,
            },
          ]}
          exportFilename="department-admins.csv"
        />
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Add department admin"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="ui-label">Full name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Dr. Kavya Rao"
              className="ui-input"
            />
          </div>
          <div>
            <label className="ui-label">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hod.dept@college.edu"
              className="ui-input"
            />
          </div>
          <div>
            <label className="ui-label">Temporary password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="ui-input"
            />
          </div>
          <div>
            <label className="ui-label">Department</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="ui-select w-full"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          {formError ? <p className="text-xs font-medium text-absent-ink">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Create admin
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Remove department admin?"
        message={`Remove admin access for ${deleting?.name}?`}
        confirmLabel="Remove"
        destructive
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
