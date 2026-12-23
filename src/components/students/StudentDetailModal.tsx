import { useEffect, useState } from 'react';
import { can } from '../../auth/permissions';
import { listRollCallStudents, type RollCallStudentItem } from '../../services/reportService';
import type { Department, Section, Student, User } from '../../types/models';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { FaceRegistration } from './FaceRegistration';

export function StudentDetailModal({
  actor,
  student,
  departments,
  sections,
  onClose,
  onUpdated,
}: {
  actor: User;
  student: Student | null;
  departments: Department[];
  sections: Section[];
  onClose: () => void;
  onUpdated: (updated: Student) => void;
}) {
  const [stat, setStat] = useState<RollCallStudentItem | null>(null);
  const [minPct, setMinPct] = useState(75);

  useEffect(() => {
    if (!student) {
      setStat(null);
      return;
    }
    let active = true;
    listRollCallStudents(actor)
      .then((res) => {
        if (!active) return;
        setMinPct(res.minAttendancePct);
        setStat(res.items.find((i) => i.studentId === student.id) ?? null);
      })
      .catch(() => {
        if (active) setStat(null);
      });
    return () => {
      active = false;
    };
  }, [actor, student]);

  if (!student) return null;

  const dept = departments.find((d) => d.id === student.departmentId);
  const sec = sections.find((s) => s.id === student.sectionId);
  const pct = stat?.attendancePct ?? 0;
  const isBelow = Boolean(stat && stat.totalSessions > 0 && pct < minPct);

  return (
    <Modal
      open={Boolean(student)}
      onClose={onClose}
      title={student.name}
      subtitle={`USN ${student.usn}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 rounded-panel border border-border bg-surface-2/50 p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-ink-muted">USN</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-ink">{student.usn}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Department</dt>
            <dd className="mt-0.5 font-medium text-ink">{dept?.code ?? '-'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Section</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {sec ? `Sem ${sec.semester} · ${sec.name}` : 'Unassigned'}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-3">
            <dt className="text-xs text-ink-muted">Email</dt>
            <dd className="mt-0.5 font-medium text-ink">{student.email}</dd>
          </div>
        </dl>

        {/* Attendance percentage summary */}
        <div className="rounded-panel border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-ink">
                Overall attendance
              </h3>
              <p className="text-xs text-ink-muted">
                {stat && stat.totalSessions > 0
                  ? `${stat.presentSessions} of ${stat.totalSessions} classes attended · Minimum required ${minPct}%`
                  : 'No attendance sessions recorded yet'}
              </p>
            </div>
            {stat && stat.totalSessions > 0 ? (
              <Badge tone={isBelow ? 'danger' : pct < minPct + 8 ? 'warning' : 'success'}>
                {pct}%
              </Badge>
            ) : (
              <Badge tone="neutral">—</Badge>
            )}
          </div>
          {stat && stat.totalSessions > 0 ? (
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className={`h-full rounded-full transition-all ${
                  isBelow ? 'bg-absent' : pct < minPct + 8 ? 'bg-warning' : 'bg-present'
                }`}
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>
          ) : null}
        </div>

        <FaceRegistration
          actor={actor}
          student={student}
          canEdit={can(actor, 'register_face')}
          onUpdated={onUpdated}
        />
      </div>
    </Modal>
  );
}
