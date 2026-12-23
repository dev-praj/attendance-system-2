import { Camera, FileUp, Plus, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { can } from '../../auth/permissions';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { useToast } from '../../components/common/Toast';
import { StudentCsvImportModal } from '../../components/students/StudentCsvImportModal';
import { StudentDetailModal } from '../../components/students/StudentDetailModal';
import { listSections } from '../../services/academicService';
import { listDepartments } from '../../services/departmentService';
import { listRollCallStudents, type RollCallStudentItem } from '../../services/reportService';
import { createStudent, deleteStudent, listStudents } from '../../services/userService';
import type { Department, Section, Student } from '../../types/models';

export function StudentsPage({ scopedDepartmentId }: { scopedDepartmentId?: string }) {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [statsByStudent, setStatsByStudent] = useState<Record<string, RollCallStudentItem>>({});
  const [minAttendancePct, setMinAttendancePct] = useState(75);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<Student | null>(null);

  const [usn, setUsn] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState(scopedDepartmentId ?? '');
  const [sectionId, setSectionId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = can(user, 'manage_students');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [stus, depts, secs, rc] = await Promise.all([
        listStudents(user),
        listDepartments(user),
        listSections(user),
        listRollCallStudents(user),
      ]);
      setStudents(stus);
      setDepartments(depts);
      setSections(secs);
      setMinAttendancePct(rc.minAttendancePct);
      const map: Record<string, RollCallStudentItem> = {};
      for (const item of rc.items) map[item.studentId] = item;
      setStatsByStudent(map);
      if (!departmentId && depts[0]) setDepartmentId(scopedDepartmentId ?? depts[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students.');
    } finally {
      setLoading(false);
    }
  }, [user, departmentId, scopedDepartmentId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const secMap = new Map(sections.map((s) => [s.id, s]));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setFormError(null);
    try {
      const targetDept = scopedDepartmentId ?? departmentId;
      await createStudent(user, {
        usn,
        name,
        email,
        departmentId: targetDept,
        sectionId: sectionId || null,
        semester: 5,
      });
      setCreateOpen(false);
      setUsn('');
      setName('');
      setEmail('');
      pushToast('Student added.');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create student.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setSaving(true);
    try {
      await deleteStudent(user, deleting.id);
      pushToast(`Deleted ${deleting.usn}.`, 'info');
      setDeleting(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Student>[] = [
    {
      key: 'usn',
      header: 'USN',
      sortValue: (r) => r.usn,
      csvValue: (r) => r.usn,
      render: (r) => (
        <button
          type="button"
          onClick={() => setSelectedStudent(r)}
          className="text-xs font-semibold tabular-nums text-primary-ink hover:underline"
        >
          {r.usn}
        </button>
      ),
    },
    {
      key: 'name',
      header: 'Student name',
      sortValue: (r) => r.name,
      csvValue: (r) => r.name,
      render: (r) => <span className="font-medium text-ink">{r.name}</span>,
    },
    {
      key: 'dept',
      header: 'Department',
      sortValue: (r) => deptMap.get(r.departmentId)?.code ?? '',
      csvValue: (r) => deptMap.get(r.departmentId)?.code ?? '',
      render: (r) => deptMap.get(r.departmentId)?.code ?? '-',
    },
    {
      key: 'section',
      header: 'Section',
      sortValue: (r) => (r.sectionId ? secMap.get(r.sectionId)?.name ?? '' : 'ZZZ'),
      csvValue: (r) => (r.sectionId ? secMap.get(r.sectionId)?.name ?? '' : 'Unassigned'),
      render: (r) =>
        r.sectionId ? (
          <Badge tone="neutral">{secMap.get(r.sectionId)?.name ?? '-'}</Badge>
        ) : (
          <span className="text-xs text-ink-muted">Unassigned</span>
        ),
    },
    {
      key: 'attendancePct',
      header: 'Attendance %',
      sortValue: (r) => statsByStudent[r.id]?.attendancePct ?? -1,
      csvValue: (r) => {
        const st = statsByStudent[r.id];
        return st && st.totalSessions > 0 ? `${st.attendancePct}%` : '-';
      },
      render: (r) => {
        const st = statsByStudent[r.id];
        if (!st || st.totalSessions === 0) {
          return <span className="text-xs text-ink-muted">No classes</span>;
        }
        const tone =
          st.attendancePct < minAttendancePct
            ? 'danger'
            : st.attendancePct < minAttendancePct + 8
              ? 'warning'
              : 'success';
        return (
          <div className="flex items-center gap-2">
            <Badge tone={tone}>{st.attendancePct}%</Badge>
            <span className="text-xs tabular-nums text-ink-muted">
              {st.presentSessions}/{st.totalSessions}
            </span>
          </div>
        );
      },
    },
    {
      key: 'face',
      header: 'Face status',
      sortValue: (r) => (r.faceRegistered ? 'Registered' : 'Not registered'),
      csvValue: (r) => (r.faceRegistered ? 'Registered' : 'Not registered'),
      render: (r) => (
        <Badge tone={r.faceRegistered ? 'success' : 'warning'}>
          {r.faceRegistered ? 'Registered' : 'Not registered'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => setSelectedStudent(r)}>
            <Camera className="h-3 w-3" aria-hidden="true" />
            Details / face
          </Button>
          {canManage ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeleting(r)}
              aria-label={`Delete ${r.name}`}
              className="px-2 text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const activeDept = scopedDepartmentId ?? departmentId;
  const formSections = sections.filter((s) => s.departmentId === activeDept);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Students"
        description={
          scopedDepartmentId
            ? 'Department students, CSV import, and face enrollment status'
            : 'All enrolled students, CSV import, and face enrollment status'
        }
        actions={
          canManage ? (
            <>
              <Button variant="secondary" onClick={() => setCsvOpen(true)}>
                <FileUp className="h-4 w-4" aria-hidden="true" />
                Import CSV
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setFormError(null);
                  setCreateOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add student
              </Button>
            </>
          ) : null
        }
      />

      {loading ? (
        <LoadingState message="Loading students..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={students}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search by USN, name, or email..."
          searchText={(r) => `${r.usn} ${r.name} ${r.email}`}
          filters={[
            ...(scopedDepartmentId
              ? []
              : [
                  {
                    id: 'dept',
                    label: 'Departments',
                    options: departments.map((d) => ({ label: d.code, value: d.id })),
                    predicate: (r: Student, val: string) => r.departmentId === val,
                  },
                ]),
            {
              id: 'section',
              label: 'Sections',
              options: sections.map((s) => ({
                label: `${deptMap.get(s.departmentId)?.code ?? ''} ${s.name}`,
                value: s.id,
              })),
              predicate: (r, val) => r.sectionId === val,
            },
            {
              id: 'standing',
              label: 'Standing',
              options: [
                { label: `Below ${minAttendancePct}%`, value: 'low' },
                { label: `${minAttendancePct}% and above`, value: 'ok' },
              ],
              predicate: (r, val) => {
                const st = statsByStudent[r.id];
                if (!st || st.totalSessions === 0) return false;
                return val === 'low'
                  ? st.attendancePct < minAttendancePct
                  : st.attendancePct >= minAttendancePct;
              },
            },
            {
              id: 'face',
              label: 'Face status',
              options: [
                { label: 'Registered', value: 'yes' },
                { label: 'Not registered', value: 'no' },
              ],
              predicate: (r, val) => (val === 'yes' ? r.faceRegistered : !r.faceRegistered),
            },
          ]}
          exportFilename="students.csv"
        />
      )}

      {user ? (
        <>
          <StudentDetailModal
            actor={user}
            student={selectedStudent}
            departments={departments}
            sections={sections}
            onClose={() => setSelectedStudent(null)}
            onUpdated={(updated) => {
              setSelectedStudent(updated);
              void load();
            }}
          />

          <StudentCsvImportModal
            open={csvOpen}
            actor={user}
            onClose={() => setCsvOpen(false)}
            onImported={() => void load()}
          />
        </>
      ) : null}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add student"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="ui-label">USN</label>
              <input
                required
                value={usn}
                onChange={(e) => setUsn(e.target.value)}
                placeholder="1MS22CS099"
                className="ui-input uppercase tabular-nums"
              />
            </div>
            <div>
              <label className="ui-label">Department</label>
              <select
                value={activeDept}
                disabled={Boolean(scopedDepartmentId)}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setSectionId('');
                }}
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
            <input required value={name} onChange={(e) => setName(e.target.value)} className="ui-input" />
          </div>
          <div>
            <label className="ui-label">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="ui-input" />
          </div>
          <div>
            <label className="ui-label">Section (optional)</label>
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="ui-select w-full">
              <option value="">Unassigned</option>
              {formSections.map((s) => (
                <option key={s.id} value={s.id}>
                  Sem {s.semester} — {s.name}
                </option>
              ))}
            </select>
          </div>
          {formError ? <p className="text-xs font-medium text-absent-ink">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Add student
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete student?"
        message={`Delete ${deleting?.name} (${deleting?.usn}) and their attendance records?`}
        confirmLabel="Delete"
        destructive
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
