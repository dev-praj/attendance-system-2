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
import {
  createAssignment,
  deleteAssignment,
  listAssignments,
  listSections,
  listSubjects,
} from '../../services/academicService';
import { listTeachers } from '../../services/userService';
import type { Section, Subject, Teacher, TeachingAssignment } from '../../types/models';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function TeachingAssignmentsPage() {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [days, setDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [time, setTime] = useState('09:00');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<TeachingAssignment | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [asgs, tchs, subs, secs] = await Promise.all([
        listAssignments(user),
        listTeachers(user),
        listSubjects(user),
        listSections(user),
      ]);
      setAssignments(asgs);
      setTeachers(tchs);
      setSubjects(subs);
      setSections(secs);
      if (!teacherId && tchs[0]) setTeacherId(tchs[0].id);
      if (!subjectId && subs[0]) setSubjectId(subs[0].id);
      if (!sectionId && secs[0]) setSectionId(secs[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load teaching assignments.');
    } finally {
      setLoading(false);
    }
  }, [user, teacherId, subjectId, sectionId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const tchMap = new Map(teachers.map((t) => [t.id, t]));
  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const secMap = new Map(sections.map((s) => [s.id, s]));

  const toggleDay = (d: string) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.departmentId) return;
    setSaving(true);
    setFormError(null);
    try {
      await createAssignment(user, {
        departmentId: user.departmentId,
        teacherId,
        subjectId,
        sectionId,
        scheduleDays: days,
        scheduleTime: time,
      });
      setFormOpen(false);
      pushToast('Teaching assignment created.');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create assignment.');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<TeachingAssignment>[] = [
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
            <span className="text-xs font-semibold text-primary-ink">{s?.code}</span> {s?.name}
          </div>
        );
      },
    },
    {
      key: 'section',
      header: 'Section',
      sortValue: (r) => secMap.get(r.sectionId)?.name ?? '',
      csvValue: (r) => secMap.get(r.sectionId)?.name ?? '-',
      render: (r) => <Badge tone="neutral">Section {secMap.get(r.sectionId)?.name ?? '-'}</Badge>,
    },
    {
      key: 'teacher',
      header: 'Teacher',
      sortValue: (r) => tchMap.get(r.teacherId)?.name ?? '',
      csvValue: (r) => tchMap.get(r.teacherId)?.name ?? '-',
      render: (r) => <span className="font-medium text-ink">{tchMap.get(r.teacherId)?.name ?? '-'}</span>,
    },
    {
      key: 'schedule',
      header: 'Schedule',
      csvValue: (r) => `${r.scheduleDays.join('/')} @ ${r.scheduleTime}`,
      render: (r) => (
        <span className="text-xs tabular-nums text-ink-muted">
          {r.scheduleDays.join(', ')} · {r.scheduleTime}
        </span>
      ),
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
        title="Teaching assignments"
        description="Assign faculty members to department subjects and sections"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setFormError(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New assignment
          </Button>
        }
      />

      {loading ? (
        <LoadingState message="Loading assignments..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <DataTable
          rows={assignments}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search by subject, teacher, or section..."
          searchText={(r) =>
            `${subMap.get(r.subjectId)?.code ?? ''} ${subMap.get(r.subjectId)?.name ?? ''} ${tchMap.get(r.teacherId)?.name ?? ''} ${secMap.get(r.sectionId)?.name ?? ''}`
          }
          exportFilename="teaching-assignments.csv"
        />
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="New teaching assignment"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="ui-label">Teacher</label>
            <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="ui-select w-full">
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.employeeId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="ui-label">Subject</label>
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="ui-select w-full">
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="ui-label">Section</label>
              <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="ui-select w-full">
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="ui-label">Class time</label>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="ui-input tabular-nums" />
            </div>
          </div>
          <div>
            <label className="ui-label">Schedule days</label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleDay(d)}
                  className={`rounded-control border px-2.5 py-1 text-xs font-medium transition-colors ${
                    days.includes(d)
                      ? 'border-primary bg-primary text-white'
                      : 'border-border-strong text-ink-muted hover:bg-surface-2'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          {formError ? <p className="text-xs font-medium text-absent-ink">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Assign
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Remove assignment?"
        message="Remove this teacher-subject-section assignment?"
        confirmLabel="Remove"
        destructive
        busy={saving}
        onConfirm={async () => {
          if (!user || !deleting) return;
          setSaving(true);
          try {
            await deleteAssignment(user, deleting.id);
            pushToast('Assignment removed.', 'info');
            setDeleting(null);
            await load();
          } finally {
            setSaving(false);
          }
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
