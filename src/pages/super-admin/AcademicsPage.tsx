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
import { Tabs } from '../../components/common/Tabs';
import { useToast } from '../../components/common/Toast';
import {
  createSection,
  createSubject,
  deleteSection,
  deleteSubject,
  listSections,
  listSubjects,
} from '../../services/academicService';
import { listDepartments } from '../../services/departmentService';
import type { Department, Section, Subject } from '../../types/models';

export function AcademicsPage() {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [tab, setTab] = useState<'subjects' | 'sections'>('subjects');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [deptId, setDeptId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState(4);
  const [semester, setSemester] = useState(5);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deletingSubject, setDeletingSubject] = useState<Subject | null>(null);
  const [deletingSection, setDeletingSection] = useState<Section | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [subs, secs, depts] = await Promise.all([
        listSubjects(user),
        listSections(user),
        listDepartments(user),
      ]);
      setSubjects(subs);
      setSections(secs);
      setDepartments(depts);
      if (!deptId && depts[0]) setDeptId(depts[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load academics.');
    } finally {
      setLoading(false);
    }
  }, [user, deptId]);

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
      if (tab === 'subjects') {
        await createSubject(user, { departmentId: deptId, code, name, credits });
        pushToast('Subject created.');
      } else {
        await createSection(user, { departmentId: deptId, name, semester });
        pushToast('Section created.');
      }
      setCreateOpen(false);
      setCode('');
      setName('');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Create failed.');
    } finally {
      setSaving(false);
    }
  };

  const subjectCols: ColumnDef<Subject>[] = [
    {
      key: 'code',
      header: 'Code',
      sortValue: (r) => r.code,
      csvValue: (r) => r.code,
      render: (r) => <span className="font-semibold text-primary-ink">{r.code}</span>,
    },
    {
      key: 'name',
      header: 'Subject name',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-medium text-ink">{r.name}</span>,
    },
    {
      key: 'dept',
      header: 'Department',
      sortValue: (r) => deptMap.get(r.departmentId)?.code ?? '',
      csvValue: (r) => deptMap.get(r.departmentId)?.code ?? '',
      render: (r) => <Badge tone="accent">{deptMap.get(r.departmentId)?.code ?? '-'}</Badge>,
    },
    {
      key: 'credits',
      header: 'Credits',
      sortValue: (r) => r.credits,
      csvValue: (r) => r.credits,
      render: (r) => <span className="tabular-nums">{r.credits}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setDeletingSubject(r)}
          className="text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          Delete
        </Button>
      ),
    },
  ];

  const sectionCols: ColumnDef<Section>[] = [
    {
      key: 'dept',
      header: 'Department',
      sortValue: (r) => deptMap.get(r.departmentId)?.code ?? '',
      csvValue: (r) => deptMap.get(r.departmentId)?.code ?? '',
      render: (r) => <Badge tone="accent">{deptMap.get(r.departmentId)?.code ?? '-'}</Badge>,
    },
    {
      key: 'name',
      header: 'Section',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-semibold text-ink">{r.name}</span>,
    },
    {
      key: 'semester',
      header: 'Semester',
      sortValue: (r) => r.semester,
      csvValue: (r) => r.semester,
      render: (r) => <span className="tabular-nums">Semester {r.semester}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setDeletingSection(r)}
          className="text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          Delete
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Subjects & sections"
        description="Manage department courses and student sections"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add {tab === 'subjects' ? 'subject' : 'section'}
          </Button>
        }
      />

      <Tabs
        layoutId="academics-tabs"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'subjects', label: 'Subjects', count: subjects.length },
          { value: 'sections', label: 'Sections', count: sections.length },
        ]}
      />

      {loading ? (
        <LoadingState message="Loading subjects and sections..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : tab === 'subjects' ? (
        <DataTable
          rows={subjects}
          columns={subjectCols}
          rowKey={(r) => r.id}
          searchPlaceholder="Search subjects..."
          searchText={(r) => `${r.code} ${r.name}`}
          filters={[
            {
              id: 'dept',
              label: 'Departments',
              options: departments.map((d) => ({ label: d.code, value: d.id })),
              predicate: (r, val) => r.departmentId === val,
            },
          ]}
          exportFilename="subjects.csv"
        />
      ) : (
        <DataTable
          rows={sections}
          columns={sectionCols}
          rowKey={(r) => r.id}
          searchPlaceholder="Search sections..."
          searchText={(r) => `${r.name} ${deptMap.get(r.departmentId)?.code ?? ''}`}
          filters={[
            {
              id: 'dept',
              label: 'Departments',
              options: departments.map((d) => ({ label: d.code, value: d.id })),
              predicate: (r, val) => r.departmentId === val,
            },
          ]}
          exportFilename="sections.csv"
        />
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={tab === 'subjects' ? 'Add subject' : 'Add section'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="ui-label">Department</label>
            <select value={deptId} onChange={(e) => setDeptId(e.target.value)} className="ui-select w-full">
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          {tab === 'subjects' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="ui-label">Subject code</label>
                  <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="CS504" className="ui-input uppercase" />
                </div>
                <div>
                  <label className="ui-label">Credits</label>
                  <input type="number" min={1} max={6} value={credits} onChange={(e) => setCredits(Number(e.target.value))} className="ui-input tabular-nums" />
                </div>
              </div>
              <div>
                <label className="ui-label">Subject name</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Software Engineering" className="ui-input" />
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label">Section name</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="5C" className="ui-input uppercase" />
              </div>
              <div>
                <label className="ui-label">Semester</label>
                <input type="number" min={1} max={8} value={semester} onChange={(e) => setSemester(Number(e.target.value))} className="ui-input tabular-nums" />
              </div>
            </div>
          )}
          {formError ? <p className="text-xs font-medium text-absent-ink">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Create
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingSubject)}
        title="Delete subject?"
        message={`Delete ${deletingSubject?.code} — ${deletingSubject?.name}?`}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!user || !deletingSubject) return;
          try {
            await deleteSubject(user, deletingSubject.id);
            pushToast('Subject deleted.', 'info');
            setDeletingSubject(null);
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Delete failed');
            setDeletingSubject(null);
          }
        }}
        onCancel={() => setDeletingSubject(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingSection)}
        title="Delete section?"
        message={`Delete section ${deletingSection?.name}? Requires zero students and assignments.`}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!user || !deletingSection) return;
          try {
            await deleteSection(user, deletingSection.id);
            pushToast('Section deleted.', 'info');
            setDeletingSection(null);
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Delete failed');
            setDeletingSection(null);
          }
        }}
        onCancel={() => setDeletingSection(null)}
      />
    </div>
  );
}
