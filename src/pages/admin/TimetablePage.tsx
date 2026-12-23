import { Pencil, Plus, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  createTimetableSlot,
  deleteTimetableSlot,
  listSections,
  listSubjects,
  listTimetableSlots,
  updateTimetableSlot,
} from '../../services/academicService';
import { listDepartments } from '../../services/departmentService';
import { listTeachers } from '../../services/userService';
import type {
  Department,
  Section,
  Subject,
  Teacher,
  TimetableDay,
  TimetableSlot,
} from '../../types/models';

const DAYS: TimetableDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DEFAULT_SLOTS = ['09:00', '10:00', '11:15', '14:00', '15:00'];

function addMinutes(time: string, mins: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + mins;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function TimetablePage({ scopedDepartmentId }: { scopedDepartmentId?: string }) {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedDeptId, setSelectedDeptId] = useState(scopedDepartmentId ?? '');
  const [selectedSectionId, setSelectedSectionId] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableSlot | null>(null);
  const [day, setDay] = useState<TimetableDay>('Mon');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('09:50');
  const [subjectId, setSubjectId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [room, setRoom] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<TimetableSlot | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [tt, depts, secs, subs, tchs] = await Promise.all([
        listTimetableSlots(user),
        listDepartments(user),
        listSections(user),
        listSubjects(user),
        listTeachers(user),
      ]);
      setSlots(tt);
      setDepartments(depts);
      setSections(secs);
      setSubjects(subs);
      setTeachers(tchs);
      const dept = scopedDepartmentId ?? (selectedDeptId || depts[0]?.id || '');
      if (!selectedDeptId && dept) setSelectedDeptId(dept);
      if (!selectedSectionId) {
        const firstSec = secs.find((s) => s.departmentId === dept);
        if (firstSec) setSelectedSectionId(firstSec.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load timetable.');
    } finally {
      setLoading(false);
    }
  }, [user, scopedDepartmentId, selectedDeptId, selectedSectionId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const activeDeptId = scopedDepartmentId ?? selectedDeptId;
  const deptSections = useMemo(
    () => sections.filter((s) => s.departmentId === activeDeptId),
    [sections, activeDeptId],
  );
  const deptSubjects = useMemo(
    () => subjects.filter((s) => s.departmentId === activeDeptId),
    [subjects, activeDeptId],
  );
  const deptTeachers = useMemo(
    () => teachers.filter((t) => t.departmentId === activeDeptId),
    [teachers, activeDeptId],
  );

  const subMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const tchMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const secMap = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);

  const sectionSlots = useMemo(
    () => slots.filter((s) => s.sectionId === selectedSectionId),
    [slots, selectedSectionId],
  );

  const timeRows = useMemo(() => {
    const times = new Set([...DEFAULT_SLOTS, ...sectionSlots.map((s) => s.startTime)]);
    return Array.from(times).sort();
  }, [sectionSlots]);

  const openCreate = (presetDay?: TimetableDay, presetStart?: string) => {
    setEditing(null);
    const st = presetStart ?? '09:00';
    setDay(presetDay ?? 'Mon');
    setStartTime(st);
    setEndTime(addMinutes(st, 50));
    setSectionId(selectedSectionId || deptSections[0]?.id || '');
    setSubjectId(deptSubjects[0]?.id ?? '');
    setTeacherId(deptTeachers[0]?.id ?? '');
    setRoom('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (slot: TimetableSlot) => {
    setEditing(slot);
    setDay(slot.day);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setSectionId(slot.sectionId);
    setSubjectId(slot.subjectId);
    setTeacherId(slot.teacherId);
    setRoom(slot.room);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await updateTimetableSlot(user, editing.id, {
          sectionId,
          day,
          startTime,
          endTime,
          subjectId,
          teacherId,
          room,
        });
        pushToast('Timetable slot updated.');
      } else {
        await createTimetableSlot(user, {
          departmentId: activeDeptId,
          sectionId,
          day,
          startTime,
          endTime,
          subjectId,
          teacherId,
          room,
        });
        pushToast('Class added to timetable.');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save timetable slot.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!user || !deleting) return;
    setSaving(true);
    try {
      await deleteTimetableSlot(user, deleting.id);
      setDeleting(null);
      setModalOpen(false);
      pushToast('Timetable slot removed.', 'info');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  };

  const listCols: ColumnDef<TimetableSlot>[] = [
    {
      key: 'day',
      header: 'Day',
      sortValue: (r) => DAYS.indexOf(r.day),
      csvValue: (r) => r.day,
      render: (r) => <span className="font-semibold text-ink">{r.day}</span>,
    },
    {
      key: 'time',
      header: 'Time',
      sortValue: (r) => r.startTime,
      csvValue: (r) => `${r.startTime}-${r.endTime}`,
      render: (r) => (
        <span className="text-xs tabular-nums text-ink-muted">
          {r.startTime} – {r.endTime}
        </span>
      ),
    },
    {
      key: 'class',
      header: 'Class',
      sortValue: (r) =>
        `${deptMap.get(r.departmentId)?.code ?? ''} ${secMap.get(r.sectionId)?.name ?? ''}`,
      csvValue: (r) =>
        `${deptMap.get(r.departmentId)?.code ?? ''} ${secMap.get(r.sectionId)?.name ?? ''}`,
      render: (r) => (
        <Badge tone="neutral">
          {deptMap.get(r.departmentId)?.code ?? '-'} · {secMap.get(r.sectionId)?.name ?? '-'}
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
          <span>
            <span className="text-xs font-semibold text-primary-ink">{s?.code ?? '-'}</span>{' '}
            {s?.name ?? '-'}
          </span>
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
      key: 'room',
      header: 'Room',
      sortValue: (r) => r.room,
      csvValue: (r) => r.room,
      render: (r) => <span className="text-xs tabular-nums text-ink-muted">{r.room}</span>,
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
            aria-label="Delete slot"
            className="px-2 text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Timetable"
        description={
          scopedDepartmentId
            ? 'Manage weekly class schedule for your department sections'
            : 'Manage weekly class schedules across all departments with conflict checks'
        }
        actions={
          <Button variant="primary" onClick={() => openCreate()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add class
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!scopedDepartmentId ? (
            <select
              aria-label="Select department"
              value={activeDeptId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedDeptId(id);
                setSelectedSectionId(sections.find((s) => s.departmentId === id)?.id ?? '');
              }}
              className="ui-select py-1.5"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          ) : null}

          <select
            aria-label="Select section"
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(e.target.value)}
            className="ui-select py-1.5"
          >
            {deptSections.map((s) => (
              <option key={s.id} value={s.id}>
                Section {s.name} (Sem {s.semester})
              </option>
            ))}
          </select>
        </div>

        <Tabs
          layoutId="timetable-view-tabs"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { value: 'grid', label: 'Weekly grid' },
            { value: 'list', label: 'List view', count: slots.length },
          ]}
        />
      </div>

      {loading ? (
        <LoadingState message="Loading timetable..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : viewMode === 'grid' ? (
        <div className="overflow-x-auto rounded-panel border border-border bg-surface">
          <table className="min-w-[820px] w-full border-collapse text-sm">
            <thead>
              <tr className="bg-surface-2 text-xs font-semibold text-ink-muted">
                <th className="w-24 border-b border-r border-border px-3 py-3 text-left">Time</th>
                {DAYS.map((d) => (
                  <th
                    key={d}
                    className="border-b border-r border-border px-3 py-3 text-left last:border-r-0"
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {timeRows.map((time) => (
                <tr key={time} className="border-b border-border last:border-b-0">
                  <td className="border-r border-border px-3 py-3 text-xs font-semibold tabular-nums text-ink-muted">
                    {time}
                  </td>
                  {DAYS.map((d) => {
                    const match = sectionSlots.find((s) => s.day === d && s.startTime === time);
                    if (!match) {
                      return (
                        <td
                          key={d}
                          className="border-r border-border p-1.5 align-top last:border-r-0"
                        >
                          <button
                            type="button"
                            onClick={() => openCreate(d, time)}
                            className="flex h-20 w-full items-center justify-center rounded-control border border-dashed border-transparent text-xs text-ink-muted transition-colors hover:border-border-strong hover:bg-surface-2/60 hover:text-ink"
                          >
                            + Add
                          </button>
                        </td>
                      );
                    }
                    const sub = subMap.get(match.subjectId);
                    const tch = tchMap.get(match.teacherId);
                    return (
                      <td
                        key={d}
                        className="border-r border-border p-1.5 align-top last:border-r-0"
                      >
                        <button
                          type="button"
                          onClick={() => openEdit(match)}
                          className="flex h-full min-h-[5rem] w-full flex-col items-start rounded-control border border-primary/25 bg-primary-soft p-2.5 text-left transition-colors hover:border-primary"
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-primary-ink">
                              {sub?.code ?? '-'}
                            </span>
                            <span className="text-[10px] tabular-nums text-ink-muted">
                              {match.room}
                            </span>
                          </div>
                          <div className="mt-0.5 line-clamp-1 text-xs font-medium text-ink">
                            {sub?.name ?? '-'}
                          </div>
                          <div className="mt-auto pt-1 text-[11px] text-ink-muted">
                            {tch?.name ?? '-'}
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <DataTable
          rows={slots}
          columns={listCols}
          rowKey={(r) => r.id}
          searchPlaceholder="Search timetable by subject, teacher, day, or room..."
          searchText={(r) =>
            `${r.day} ${r.startTime} ${r.room} ${subMap.get(r.subjectId)?.code ?? ''} ${subMap.get(r.subjectId)?.name ?? ''} ${tchMap.get(r.teacherId)?.name ?? ''}`
          }
          filters={[
            ...(scopedDepartmentId
              ? []
              : [
                  {
                    id: 'dept',
                    label: 'Departments',
                    options: departments.map((d) => ({ label: d.code, value: d.id })),
                    predicate: (r: TimetableSlot, val: string) => r.departmentId === val,
                  },
                ]),
            {
              id: 'day',
              label: 'Days',
              options: DAYS.map((d) => ({ label: d, value: d })),
              predicate: (r, val) => r.day === val,
            },
          ]}
          exportFilename="timetable.csv"
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit timetable slot' : 'Add class to timetable'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="ui-label">Section</label>
              <select required value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="ui-select w-full">
                {deptSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="ui-label">Day</label>
              <select required value={day} onChange={(e) => setDay(e.target.value as TimetableDay)} className="ui-select w-full">
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="ui-label">Start time</label>
              <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} className="ui-input tabular-nums" />
            </div>
            <div>
              <label className="ui-label">End time</label>
              <input type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} className="ui-input tabular-nums" />
            </div>
          </div>

          <div>
            <label className="ui-label">Subject</label>
            <select required value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="ui-select w-full">
              {deptSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="ui-label">Teacher</label>
            <select required value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="ui-select w-full">
              {deptTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="ui-label">Room</label>
            <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="e.g., CS-301" className="ui-input" />
          </div>

          {formError ? <p className="text-xs font-medium text-absent-ink">{formError}</p> : null}

          <div className="flex items-center justify-between gap-2">
            {editing ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleting(editing)}
                className="text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </Button>
            ) : (
              <span />
            )}

            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {editing ? 'Update slot' : 'Add class'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete timetable slot?"
        message={`Remove ${subMap.get(deleting?.subjectId ?? '')?.code ?? 'this class'} on ${deleting?.day} at ${deleting?.startTime}?`}
        confirmLabel="Delete"
        destructive
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
