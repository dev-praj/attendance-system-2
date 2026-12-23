import React, { useState } from 'react';
import { editSubmittedAttendanceRecord } from '../../services/attendanceService';
import type { AttendanceRecord, AttendanceStatus, Student, User } from '../../types/models';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { useToast } from '../common/Toast';

export function EditAttendanceModal({
  actor,
  sessionId,
  item,
  onClose,
  onSaved,
}: {
  actor: User;
  sessionId: string;
  item: { record: AttendanceRecord; student: Student } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { pushToast } = useToast();
  const [status, setStatus] = useState<AttendanceStatus>(item?.record.status ?? 'present');
  const [minutes, setMinutes] = useState<number>(item?.record.minutesInClass ?? 45);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!item) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!reason.trim()) {
      setError('Please enter a reason for this audit log entry.');
      return;
    }
    setSaving(true);
    try {
      await editSubmittedAttendanceRecord(
        actor,
        sessionId,
        item.record.id,
        status,
        minutes,
        reason,
      );
      pushToast(`Updated ${item.student.usn} and logged to audit trail.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title="Edit submitted attendance"
      subtitle={`${item.student.name} (${item.student.usn}) — logged to audit trail`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-control border border-border bg-surface-2 px-3 py-2 text-xs text-ink-muted">
          Current value: <strong className="capitalize text-ink">{item.record.status}</strong> (
          {item.record.minutesInClass} min)
        </div>

        <div>
          <label className="ui-label">New status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as AttendanceStatus)}
            className="ui-select w-full"
          >
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="unrecognised">Unrecognised</option>
          </select>
        </div>

        <div>
          <label className="ui-label">Minutes in class</label>
          <input
            type="number"
            min={0}
            max={180}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            className="ui-input tabular-nums"
          />
        </div>

        <div>
          <label className="ui-label">
            Reason for change <span className="text-absent-ink">*</span>
          </label>
          <textarea
            rows={3}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Duty leave approved by HOD, medical certificate verified..."
            className="ui-input"
          />
        </div>

        {error ? (
          <p className="text-xs font-medium text-absent-ink">{error}</p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Save with audit log
          </Button>
        </div>
      </form>
    </Modal>
  );
}
