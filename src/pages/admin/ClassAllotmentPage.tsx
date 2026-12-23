import { AlertTriangle, Check, Plus, Trash2, Users } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { Tabs } from '../../components/common/Tabs';
import { useToast } from '../../components/common/Toast';
import {
  type AllotmentPreviewItem,
  commitClassAllotment,
  createSection,
  deleteSection,
  listSections,
  previewClassAllotment,
} from '../../services/academicService';
import { listStudents } from '../../services/userService';
import type { Section, Student } from '../../types/models';

export function ClassAllotmentPage() {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [sections, setSections] = useState<Section[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [secOpen, setSecOpen] = useState(false);
  const [secName, setSecName] = useState('');
  const [secSem, setSecSem] = useState(5);
  const [deletingSec, setDeletingSec] = useState<Section | null>(null);

  const [targetSectionId, setTargetSectionId] = useState('');
  const [mode, setMode] = useState<'range' | 'list'>('range');
  const [usnFrom, setUsnFrom] = useState('');
  const [usnTo, setUsnTo] = useState('');
  const [listFilter, setListFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [preview, setPreview] = useState<AllotmentPreviewItem[] | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [allotError, setAllotError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [secs, stus] = await Promise.all([listSections(user), listStudents(user)]);
      setSections(secs);
      setStudents(stus.sort((a, b) => a.usn.localeCompare(b.usn)));
      if (!targetSectionId && secs[0]) setTargetSectionId(secs[0].id);
      if (!usnFrom && stus.length >= 2) {
        const sorted = [...stus].sort((a, b) => a.usn.localeCompare(b.usn));
        setUsnFrom(sorted[0].usn);
        setUsnTo(sorted[Math.min(9, sorted.length - 1)].usn);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sections.');
    } finally {
      setLoading(false);
    }
  }, [user, targetSectionId, usnFrom]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.departmentId) return;
    setBusy(true);
    try {
      await createSection(user, {
        departmentId: user.departmentId,
        name: secName,
        semester: secSem,
      });
      setSecOpen(false);
      setSecName('');
      pushToast('Section created.');
      await load();
    } catch (err) {
      setAllotError(err instanceof Error ? err.message : 'Failed to create section.');
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    if (!user || !targetSectionId) return;
    setAllotError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const items = await previewClassAllotment(user, {
        sectionId: targetSectionId,
        mode,
        usnFrom,
        usnTo,
        studentIds: selectedIds,
      });
      setPreview(items);
    } catch (err) {
      setAllotError(err instanceof Error ? err.message : 'Preview failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!user || !preview || preview.length === 0) return;
    setBusy(true);
    setAllotError(null);
    try {
      const count = await commitClassAllotment(
        user,
        targetSectionId,
        preview.map((p) => p.student.id),
      );
      setPreview(null);
      setSelectedIds([]);
      setStatusMsg(`Allotted ${count} student(s) successfully.`);
      pushToast(`Allotted ${count} student(s).`);
      await load();
    } catch (err) {
      setAllotError(err instanceof Error ? err.message : 'Allotment failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleStudent = (id: string) => {
    setPreview(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  if (loading) return <LoadingState message="Loading sections..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const secMap = new Map(sections.map((s) => [s.id, s]));
  const overlapCount = preview?.filter((p) => p.hasOverlap).length ?? 0;
  const filteredListStudents = students.filter((s) => {
    const q = listFilter.trim().toLowerCase();
    return !q || s.usn.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sections & class allotment"
        description="Manage department sections and allot students by USN range or selection with overlap checks"
        actions={
          <Button variant="primary" onClick={() => setSecOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add section
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((sec) => {
          const count = students.filter((s) => s.sectionId === sec.id).length;
          return (
            <div
              key={sec.id}
              className="flex items-center justify-between rounded-panel border border-border bg-surface p-4"
            >
              <div>
                <div className="font-display text-base font-semibold text-ink">
                  Section {sec.name}
                </div>
                <div className="text-xs tabular-nums text-ink-muted">
                  Semester {sec.semester} · {count} students allotted
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeletingSec(sec)}
                aria-label={`Delete section ${sec.name}`}
                className="px-2 text-absent-ink hover:bg-absent-soft hover:text-absent-ink"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          );
        })}
      </div>

      <section className="rounded-panel border border-border bg-surface p-5">
        <div className="mb-4">
          <h2 className="font-display flex items-center gap-2 text-base font-semibold text-ink">
            <Users className="h-4 w-4 text-primary" aria-hidden="true" />
            Class allotment tool
          </h2>
          <p className="text-xs text-ink-muted">
            Preview matches before saving to catch students already assigned to another section.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="ui-label">Target section</label>
            <select
              value={targetSectionId}
              onChange={(e) => {
                setTargetSectionId(e.target.value);
                setPreview(null);
              }}
              className="ui-select w-full"
            >
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  Section {s.name} (Sem {s.semester})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="ui-label">Selection mode</label>
            <Tabs
              layoutId="allotment-mode-tabs"
              value={mode}
              onChange={(v) => {
                setMode(v);
                setPreview(null);
              }}
              options={[
                { value: 'range', label: 'USN range' },
                { value: 'list', label: 'Select students', count: selectedIds.length || undefined },
              ]}
            />
          </div>
        </div>

        {mode === 'range' ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 md:max-w-lg">
            <div>
              <label className="ui-label">From USN</label>
              <input
                value={usnFrom}
                onChange={(e) => {
                  setUsnFrom(e.target.value);
                  setPreview(null);
                }}
                placeholder="1MS22CS001"
                className="ui-input uppercase tabular-nums"
              />
            </div>
            <div>
              <label className="ui-label">To USN</label>
              <input
                value={usnTo}
                onChange={(e) => {
                  setUsnTo(e.target.value);
                  setPreview(null);
                }}
                placeholder="1MS22CS030"
                className="ui-input uppercase tabular-nums"
              />
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            <input
              type="search"
              value={listFilter}
              onChange={(e) => setListFilter(e.target.value)}
              placeholder="Filter students by USN or name..."
              className="ui-input max-w-sm"
            />
            <div className="max-h-52 overflow-y-auto divide-y divide-border rounded-panel border border-border">
              {filteredListStudents.map((stu) => (
                <label
                  key={stu.id}
                  className="flex cursor-pointer items-center justify-between px-3 py-2 text-xs transition-colors hover:bg-surface-2/60"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(stu.id)}
                      onChange={() => toggleStudent(stu.id)}
                      className="h-4 w-4 rounded border-border-strong accent-primary"
                    />
                    <span className="font-semibold tabular-nums text-primary-ink">{stu.usn}</span>
                    <span className="text-ink">{stu.name}</span>
                  </span>
                  <span className="text-ink-muted">
                    {stu.sectionId ? `Section ${secMap.get(stu.sectionId)?.name ?? '-'}` : 'Unassigned'}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={handlePreview} loading={busy} disabled={!targetSectionId}>
            Preview allotment
          </Button>
          {statusMsg ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-present-ink">
              <Check className="h-4 w-4" aria-hidden="true" />
              {statusMsg}
            </span>
          ) : null}
          {allotError ? (
            <span className="text-xs font-medium text-absent-ink">{allotError}</span>
          ) : null}
        </div>

        {preview ? (
          <div className="mt-5 space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge tone="accent">{preview.length} matched student(s)</Badge>
                {overlapCount > 0 ? (
                  <Badge tone="warning">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    {overlapCount} overlap(s) already in another section
                  </Badge>
                ) : (
                  <Badge tone="success">No section overlaps</Badge>
                )}
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={handleCommit}
                loading={busy}
                disabled={preview.length === 0}
              >
                Confirm & allot {preview.length} student(s)
              </Button>
            </div>

            {preview.length > 0 ? (
              <div className="max-h-60 overflow-y-auto rounded-panel border border-border">
                <table className="min-w-full divide-y divide-border text-xs">
                  <thead className="sticky top-0 bg-surface-2 text-ink-muted">
                    <tr>
                      <th className="px-3 py-2 text-left">USN</th>
                      <th className="px-3 py-2 text-left">Student</th>
                      <th className="px-3 py-2 text-left">Current section</th>
                      <th className="px-3 py-2 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {preview.map((item) => (
                      <tr key={item.student.id}>
                        <td className="px-3 py-2 font-semibold tabular-nums">
                          {item.student.usn}
                        </td>
                        <td className="px-3 py-2">{item.student.name}</td>
                        <td className="px-3 py-2 text-ink-muted">
                          {item.currentSectionName ? `Section ${item.currentSectionName}` : 'Unassigned'}
                        </td>
                        <td className="px-3 py-2">
                          {item.hasOverlap ? (
                            <Badge tone="warning">Overlap — will reassign</Badge>
                          ) : (
                            <Badge tone="success">Ready</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <Modal open={secOpen} onClose={() => setSecOpen(false)} title="Add section" maxWidthClass="max-w-sm">
        <form onSubmit={handleCreateSection} className="space-y-4">
          <div>
            <label className="ui-label">Section name</label>
            <input required value={secName} onChange={(e) => setSecName(e.target.value)} placeholder="5C" className="ui-input uppercase" />
          </div>
          <div>
            <label className="ui-label">Semester</label>
            <input type="number" min={1} max={8} value={secSem} onChange={(e) => setSecSem(Number(e.target.value))} className="ui-input tabular-nums" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSecOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              Create
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingSec)}
        title="Delete section?"
        message={`Delete Section ${deletingSec?.name}? Section must have zero allotted students and assignments.`}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!user || !deletingSec) return;
          try {
            await deleteSection(user, deletingSec.id);
            pushToast('Section deleted.', 'info');
            setDeletingSec(null);
            await load();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Cannot delete section');
            setDeletingSec(null);
          }
        }}
        onCancel={() => setDeletingSec(null)}
      />
    </div>
  );
}
