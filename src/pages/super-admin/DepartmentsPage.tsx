import { Pencil, Plus, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { useToast } from '../../components/common/Toast';
import {
  createDepartment,
  deleteDepartment,
  listDepartments,
  updateDepartment,
} from '../../services/departmentService';
import type { Department } from '../../types/models';

export function DepartmentsPage() {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [rows, setRows] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Department | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      setRows(await listDepartments(user));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load departments.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditing(dept);
    setCode(dept.code);
    setName(dept.name);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await updateDepartment(user, editing.id, { code, name });
        pushToast('Department updated.');
      } else {
        await createDepartment(user, { code, name });
        pushToast('Department created.');
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setSaving(true);
    try {
      await deleteDepartment(user, deleting.id);
      pushToast(`Deleted ${deleting.code}.`, 'info');
      setDeleting(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Department>[] = [
    {
      key: 'code',
      header: 'Code',
      sortValue: (r) => r.code,
      csvValue: (r) => r.code,
      render: (r) => <span className="font-semibold text-primary-ink">{r.code}</span>,
    },
    {
      key: 'name',
      header: 'Department name',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-medium text-ink">{r.name}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleting(r)}
            className="text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Departments"
        description="Manage academic departments across the institution"
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add department
          </Button>
        }
      />

      {loading ? (
        <LoadingState message="Loading departments..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search departments..."
          searchText={(r) => `${r.code} ${r.name}`}
          exportFilename="departments.csv"
        />
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit department' : 'Add department'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="ui-label">Department code</label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g., ISE"
              className="ui-input uppercase"
            />
          </div>
          <div>
            <label className="ui-label">Department name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Information Science & Engineering"
              className="ui-input"
            />
          </div>
          {formError ? <p className="text-xs font-medium text-absent-ink">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? 'Update' : 'Create'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete department?"
        message={`Delete ${deleting?.code} — ${deleting?.name}? This requires zero enrolled students or teachers.`}
        confirmLabel="Delete"
        destructive
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
