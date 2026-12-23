import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTable, type ColumnDef } from '../../components/common/DataTable';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { useToast } from '../../components/common/Toast';
import {
  bulkAllotSubject,
  deleteSubjectAllotment,
  listSections,
  listSubjectAllotments,
  listSubjects,
  updateSubjectAllotment,
  upsertSubjectAllotment,
} from '../../services/academicService';
import { listDepartments } from '../../services/departmentService';
import { listStudents, listTeachers } from '../../services/userService';
import type {
  Department,
  Section,
  Student,
  Subject,
  SubjectAllotment,
  Teacher,
} from '../../types/models';

export function SubjectAllotmentPage({
  scopedDepartmentId,
}: {
  scopedDepartmentId?: string;
}) {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [allotments, setAllotments] = useState<SubjectAllotment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [singleOpen, setSingleOpen] = useState(false);
  const [editing, setEditing] = useState<SubjectAllotment | null>(null);
  const [formDeptId, setFormDeptId] = useState(scopedDepartmentId ?? '');
  const [formStudentId, setFormStudentId] = useState('');
  const [formSubjectId, setFormSubjectId] = useState('');
  const [formTeacherId, setFormTeacherId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDeptId, setBulkDeptId] = useState(scopedDepartmentId ?? '');
  const [bulkSectionId, setBulkSectionId] = useState('');
  const [bulkSubjectId, setBulkSubjectId] = useState('');
  const [bulkTeacherId, setBulkTeacherId] = useState('');
  const [bulkError, setBulkError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState<SubjectAllotment | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [alls, depts, secs, subs, tchs, stus] = await Promise.all([
        listSubjectAllotments(user),
        listDepartments(user),
        listSections(user),
        listSubjects(user),
        listTeachers(user),
        listStudents(user),
      ]);
      setAllotments(alls);
      setDepartments(depts);
      setSections(secs);
      setSubjects(subs);
      setTeachers(tchs);
      setStudents(stus);
      const defaultDept = scopedDepartmentId ?? depts[0]?.id ?? '';
      if (!formDeptId && defaultDept) setFormDeptId(defaultDept);
      if (!bulkDeptId && defaultDept) setBulkDeptId(defaultDept);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load subject allotments.');
    } finally {
      setLoading(false);
    }
  }, [user, scopedDepartmentId, formDeptId, bulkDeptId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);
  const secMap = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const subMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const tchMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const stuMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const openSingleCreate = () => {
    const dId = scopedDepartmentId ?? departments[0]?.id ?? '';
    setEditing(null);
    setFormDeptId(dId);
    setFormStudentId(students.find((s) => s.departmentId === dId)?.id ?? '');
    setFormSubjectId(subjects.find((s) => s.departmentId === dId)?.id ?? '');
    setFormTeacherId(teachers.find((t) => t.departmentId === dId)?.id ?? '');
    setFormError(null);
    setSingleOpen(true);
  };

  const openEdit = (row: SubjectAllotment) => {
    setEditing(row);
    setFormDeptId(row.departmentId);
    setFormStudentId(row.studentId);
    setFormSubjectId(row.subjectId);
    setFormTeacherId(row.teacherId);
    setFormError(null);
    setSingleOpen(true);
  };

  const openBulk = () => {
    const dId = scopedDepartmentId ?? departments[0]?.id ?? '';
    setBulkDeptId(dId);
    setBulkSectionId(sections.find((s) => s.departmentId === dId)?.id ?? '');
    setBulkSubjectId(subjects.find((s) => s.departmentId === dId)?.id ?? '');
    setBulkTeacherId(teachers.find((t) => t.departmentId === dId)?.id ?? '');
    setBulkError(null);
    setBulkOpen(true);
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await updateSubjectAllotment(user, editing.id, {
          subjectId: formSubjectId,
          teacherId: formTeacherId,
        });
        pushToast('Subject allotment updated.');
      } else {
        await upsertSubjectAllotment(user, {
          departmentId: scopedDepartmentId ?? formDeptId,
          studentId: formStudentId,
          subjectId: formSubjectId,
          teacherId: formTeacherId,
        });
        pushToast('Subject allotted to student.');
      }
      setSingleOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save allotment.');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const deptId = scopedDepartmentId ?? bulkDeptId;
    const targetStudents = students
      .filter((s) => s.departmentId === deptId && s.sectionId === bulkSectionId)
      .map((s) => s.id);
    if (targetStudents.length === 0) {
      setBulkError('No students are currently allotted to the selected section.');
      return;
    }
    setSaving(true);
    setBulkError(null);
    try {
      const count = await bulkAllotSubject(user, {
        departmentId: deptId,
        studentIds: targetStudents,
        subjectId: bulkSubjectId,
        teacherId: bulkTeacherId,
      });
      setBulkOpen(false);
      pushToast(`Allotted subject and teacher to ${count} student(s).`);
      await load();
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Bulk allotment failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setSaving(true);
    try {
      await deleteSubjectAllotment(user, deleting.id);
      setDeleting(null);
      pushToast('Subject allotment removed.', 'info');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<SubjectAllotment>[] = [
    {
      key: 'usn',
      header: 'USN',
      sortValue: (r) => stuMap.get(r.studentId)?.usn ?? '',
      csvValue: (r) => stuMap.get(r.studentId)?.usn ?? '',
      render: (r) => (
        <span className="text-xs font-semibold tabular-nums text-primary-ink">
          {stuMap.get(r.studentId)?.usn ?? '-'}
        </span>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      sortValue: (r) => stuMap.get(r.studentId)?.name ?? '',
      csvValue: (r) => stuMap.get(r.studentId)?.name ?? '',
      render: (r) => (
        <span className="font-medium text-ink">{stuMap.get(r.studentId)?.name ?? 'Unknown'}</span>
      ),
    },
    {
      key: 'class',
      header: 'Dept / section',
      sortValue: (r) =>
        `${deptMap.get(r.departmentId)?.code ?? ''} ${secMap.get(r.sectionId ?? '')?.name ?? ''}`,
      csvValue: (r) =>
        `${deptMap.get(r.departmentId)?.code ?? ''} ${secMap.get(r.sectionId ?? '')?.name ?? 'Unassigned'}`,
      render: (r) => (
        <Badge tone="neutral">
          {deptMap.get(r.departmentId)?.code ?? '-'} ·{' '}
          {r.sectionId ? secMap.get(r.sectionId)?.name ?? '-' : 'Unassigned'}
        </Badge>
      ),
    },
    {
      key: 'subject',
      header: 'Subject',
      sortValue: (r) => subMap.get(r.subjectId)?.code ?? '',
      csvValue: (r) => {
        const s = subMap.get(r.subjectId);
        return s ? `${s.code} - ${s.name}` : '-';
      },
      render: (r) => {
        const s = subMap.get(r.subjectId);
        return (
          <div>
            <span className="text-xs font-semibold text-primary-ink">{s?.code ?? '-'}</span>{' '}
            <span>{s?.name ?? '-'}</span>
          </div>
        );
      },
    },
    {
      key: 'teacher',
      header: 'Teacher',
      sortValue: (r) => tchMap.get(r.teacherId)?.name ?? '',
      csvValue: (r) => tchMap.get(r.teacherId)?.name ?? '-',
      render: (r) => tchMap.get(r.teacherId)?.name ?? '-',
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
            Remove
          </Button>
        </div>
      ),
    },
  ];

  const singleDept = scopedDepartmentId ?? formDeptId;
  const singleStudents = students.filter((s) => s.departmentId === singleDept).sort((a, b) => a.usn.localeCompare(b.usn));
  const singleSubjects = subjects.filter((s) => s.departmentId === singleDept);
  const singleTeachers = teachers.filter((t) => t.departmentId === singleDept);

  const bulkDept = scopedDepartmentId ?? bulkDeptId;
  const bulkSections = sections.filter((s) => s.departmentId === bulkDept);
  const bulkSubjects = subjects.filter((s) => s.departmentId === bulkDept);
  const bulkTeachers = teachers.filter((t) => t.departmentId === bulkDept);
  const bulkStudentCount = students.filter((s) => s.departmentId === bulkDept && s.sectionId === bulkSectionId).length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Subject allotment"
        description={
          scopedDepartmentId
            ? 'Allot subjects and assigned teachers to students in your department'
            : 'Allot and edit subjects and assigned teachers for students across all departments'
        }
        actions={
          <>
            <Button variant="secondary" onClick={openBulk}>
              <Users className="h-4 w-4" aria-hidden="true" />
              Bulk allot by section
            </Button>
            <Button variant="primary" onClick={openSingleCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Allot subject
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingState message="Loading subject allotments..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={allotments}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search by USN, student, subject, or teacher..."
          searchText={(r) => {
            const stu = stuMap.get(r.studentId);
            const sub = subMap.get(r.subjectId);
            const tch = tchMap.get(r.teacherId);
            return `${stu?.usn ?? ''} ${stu?.name ?? ''} ${sub?.code ?? ''} ${sub?.name ?? ''} ${tch?.name ?? ''}`;
          }}
          filters={[
            ...(scopedDepartmentId
              ? []
              : [
                  {
                    id: 'dept',
                    label: 'Departments',
                    options: departments.map((d) => ({ label: d.code, value: d.id })),
                    predicate: (r: SubjectAllotment, val: string) => r.departmentId === val,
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
              id: 'subject',
              label: 'Subjects',
              options: subjects.map((s) => ({ label: `${s.code} — ${s.name}`, value: s.id })),
              predicate: (r, val) => r.subjectId === val,
            },
            {
              id: 'teacher',
              label: 'Teachers',
              options: teachers.map((t) => ({ label: t.name, value: t.id })),
              predicate: (r, val) => r.teacherId === val,
            },
          ]}
          exportFilename="subject-allotments.csv"
        />
      )}

      <Modal
        open={singleOpen}
        onClose={() => setSingleOpen(false)}
        title={editing ? 'Edit subject allotment' : 'Allot subject to student'}
        subtitle={
          editing
            ? `${stuMap.get(editing.studentId)?.name ?? ''} (${stuMap.get(editing.studentId)?.usn ?? ''})`
            : 'If the student already has this subject, the teacher will be updated.'
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSingleSubmit} className="space-y-4">
          {!editing && !scopedDepartmentId ? (
            <div>
              <label className="ui-label">Department</label>
              <select
                value={singleDept}
                onChange={(e) => {
                  const id = e.target.value;
                  setFormDeptId(id);
                  setFormStudentId(students.find((s) => s.departmentId === id)?.id ?? '');
                  setFormSubjectId(subjects.find((s) => s.departmentId === id)?.id ?? '');
                  setFormTeacherId(teachers.find((t) => t.departmentId === id)?.id ?? '');
                }}
                className="ui-select w-full"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {!editing ? (
            <div>
              <label className="ui-label">Student</label>
              <select required value={formStudentId} onChange={(e) => setFormStudentId(e.target.value)} className="ui-select w-full">
                {singleStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.usn} — {s.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label className="ui-label">Subject</label>
            <select required value={formSubjectId} onChange={(e) => setFormSubjectId(e.target.value)} className="ui-select w-full">
              {singleSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="ui-label">Teacher</label>
            <select required value={formTeacherId} onChange={(e) => setFormTeacherId(e.target.value)} className="ui-select w-full">
              {singleTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.employeeId})
                </option>
              ))}
            </select>
          </div>

          {formError ? <p className="text-xs font-medium text-absent-ink">{formError}</p> : null}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSingleOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? 'Save changes' : 'Allot subject'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk allot subject by section"
        subtitle="Assign or update a subject and teacher for every student in the selected section."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleBulkSubmit} className="space-y-4">
          {!scopedDepartmentId ? (
            <div>
              <label className="ui-label">Department</label>
              <select
                value={bulkDept}
                onChange={(e) => {
                  const id = e.target.value;
                  setBulkDeptId(id);
                  setBulkSectionId(sections.find((s) => s.departmentId === id)?.id ?? '');
                  setBulkSubjectId(subjects.find((s) => s.departmentId === id)?.id ?? '');
                  setBulkTeacherId(teachers.find((t) => t.departmentId === id)?.id ?? '');
                }}
                className="ui-select w-full"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label className="ui-label">Section</label>
            <select required value={bulkSectionId} onChange={(e) => setBulkSectionId(e.target.value)} className="ui-select w-full">
              {bulkSections.map((s) => (
                <option key={s.id} value={s.id}>
                  Section {s.name} (Sem {s.semester})
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs tabular-nums text-ink-muted">
              {bulkStudentCount} student(s) currently in this section will be updated.
            </p>
          </div>

          <div>
            <label className="ui-label">Subject</label>
            <select required value={bulkSubjectId} onChange={(e) => setBulkSubjectId(e.target.value)} className="ui-select w-full">
              {bulkSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="ui-label">Teacher</label>
            <select required value={bulkTeacherId} onChange={(e) => setBulkTeacherId(e.target.value)} className="ui-select w-full">
              {bulkTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.employeeId})
                </option>
              ))}
            </select>
          </div>

          {bulkError ? <p className="text-xs font-medium text-absent-ink">{bulkError}</p> : null}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setBulkOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving} disabled={bulkStudentCount === 0}>
              Allot to {bulkStudentCount} student(s)
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Remove subject allotment?"
        message={`Remove ${subMap.get(deleting?.subjectId ?? '')?.code ?? 'subject'} allotment for ${stuMap.get(deleting?.studentId ?? '')?.name ?? 'this student'}?`}
        confirmLabel="Remove"
        destructive
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
