import { KeyRound, Plus, Trash2 } from 'lucide-react';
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
import {
  createTeacher,
  createTeacherLogin,
  deleteTeacher,
  listTeachers,
} from '../../services/userService';
import type { Department, Teacher } from '../../types/models';

export function TeachersPage({ scopedDepartmentId }: { scopedDepartmentId?: string }) {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [designation, setDesignation] = useState('Assistant Professor');
  const [departmentId, setDepartmentId] = useState(scopedDepartmentId ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Teacher | null>(null);
  const [loginTarget, setLoginTarget] = useState<Teacher | null>(null);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [t, d] = await Promise.all([listTeachers(user), listDepartments(user)]);
      setTeachers(t);
      setDepartments(d);
      if (!departmentId && d[0]) setDepartmentId(scopedDepartmentId ?? d[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load teachers.');
    } finally {
      setLoading(false);
    }
  }, [user, departmentId, scopedDepartmentId]);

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
      await createTeacher(user, {
        employeeId,
        name,
        email,
        designation,
        departmentId: scopedDepartmentId ?? departmentId,
        password: password || undefined,
      });
      setFormOpen(false);
      setEmployeeId('');
      setName('');
      setEmail('');
      setPassword('');
      pushToast(password ? 'Teacher and login account created.' : 'Teacher added.');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add teacher.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setSaving(true);
    try {
      await deleteTeacher(user, deleting.id);
      pushToast('Teacher removed.', 'info');
      setDeleting(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete teacher.');
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Teacher>[] = [
    {
      key: 'employeeId',
      header: 'Faculty ID',
      sortValue: (r) => r.employeeId,
      csvValue: (r) => r.employeeId,
      render: (r) => <span className="text-xs font-semibold tabular-nums text-primary-ink">{r.employeeId}</span>,
    },
    {
      key: 'name',
      header: 'Name',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-medium text-ink">{r.name}</span>,
    },
    {
      key: 'designation',
      header: 'Designation',
      sortValue: (r) => r.designation,
      csvValue: (r) => r.designation,
      render: (r) => r.designation,
    },
    {
      key: 'email',
      header: 'Email',
      csvValue: (r) => r.email,
      render: (r) => <span className="text-xs text-ink-muted">{r.email}</span>,
    },
    {
      key: 'department',
      header: 'Department',
      sortValue: (r) => deptMap.get(r.departmentId)?.code ?? '',
      csvValue: (r) => deptMap.get(r.departmentId)?.code ?? '',
      render: (r) => <Badge tone="accent">{deptMap.get(r.departmentId)?.code ?? '-'}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoginTarget(r);
              setLoginPassword('');
              setLoginError(null);
            }}
          >
            <KeyRound className="h-3 w-3" aria-hidden="true" />
            Enable login
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleting(r)}
            className="text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Remove
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Teachers"
        description={
          scopedDepartmentId
            ? 'Faculty members in your department'
            : 'All teaching faculty across departments'
        }
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setFormError(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add teacher
          </Button>
        }
      />

      {loading ? (
        <LoadingState message="Loading teachers..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={teachers}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search teachers by ID, name, or email..."
          searchText={(r) => `${r.employeeId} ${r.name} ${r.email} ${r.designation}`}
          filters={
            scopedDepartmentId
              ? []
              : [
                  {
                    id: 'dept',
                    label: 'Departments',
                    options: departments.map((d) => ({ label: d.code, value: d.id })),
                    predicate: (r, val) => r.departmentId === val,
                  },
                ]
          }
          exportFilename="teachers.csv"
        />
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Add teacher"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="ui-label">Employee ID</label>
              <input
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="FAC109"
                className="ui-input uppercase"
              />
            </div>
            <div>
              <label className="ui-label">Department</label>
              <select
                value={scopedDepartmentId ?? departmentId}
                disabled={Boolean(scopedDepartmentId)}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="ui-select w-full"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="ui-label">Full name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Prof. Siddharth Rao"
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
              placeholder="siddharth@college.edu"
              className="ui-input"
            />
          </div>
          <div>
            <label className="ui-label">Designation</label>
            <input
              required
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="ui-input"
            />
          </div>
          <div>
            <label className="ui-label">Temporary login password (optional)</label>
            <input
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 characters to enable sign-in"
              className="ui-input"
            />
          </div>
          {formError ? <p className="text-xs font-medium text-absent-ink">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Add teacher
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(loginTarget)}
        onClose={() => setLoginTarget(null)}
        title="Enable teacher login"
        subtitle={loginTarget ? `${loginTarget.name} (${loginTarget.email})` : undefined}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user || !loginTarget) return;
            setSaving(true);
            setLoginError(null);
            try {
              await createTeacherLogin(user, loginTarget, loginPassword);
              pushToast(`Login enabled for ${loginTarget.email}.`);
              setLoginTarget(null);
              setLoginPassword('');
            } catch (err) {
              setLoginError(err instanceof Error ? err.message : 'Failed to enable login.');
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="ui-label">Temporary password</label>
            <input
              type="password"
              required
              minLength={6}
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="ui-input"
            />
          </div>
          {loginError ? <p className="text-xs font-medium text-absent-ink">{loginError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLoginTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Create login
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Remove teacher?"
        message={`Remove ${deleting?.name} (${deleting?.employeeId})?`}
        confirmLabel="Remove"
        destructive
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
