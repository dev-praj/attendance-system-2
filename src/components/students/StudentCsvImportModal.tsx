import { FileUp } from 'lucide-react';
import { useState } from 'react';
import {
  commitStudentCsvImport,
  type CsvImportRow,
  validateStudentCsv,
} from '../../services/userService';
import type { User } from '../../types/models';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { useToast } from '../common/Toast';

const SAMPLE_CSV = `usn,name,email,department,section,semester
1MS22CS091,Rohan Kulkarni,1ms22cs091@student.college.edu,CSE,5A,5
1MS22CS092,Neha Shetty,1ms22cs092@student.college.edu,CSE,5B,5
1MS22CS001,Duplicate Test,dup@student.college.edu,CSE,5A,5`;

export function StudentCsvImportModal({
  open,
  actor,
  onClose,
  onImported,
}: {
  open: boolean;
  actor: User;
  onClose: () => void;
  onImported: (count: number) => void;
}) {
  const { pushToast } = useToast();
  const [csvText, setCsvText] = useState('');
  const [preview, setPreview] = useState<CsvImportRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleValidate = async (text: string) => {
    setError(null);
    setBusy(true);
    try {
      const rows = await validateStudentCsv(actor, text);
      setPreview(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    await handleValidate(text);
  };

  const handleCommit = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const count = await commitStudentCsvImport(actor, preview);
      setCsvText('');
      setPreview(null);
      pushToast(`Imported ${count} student(s).`);
      onImported(count);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  const validCount = preview?.filter((r) => r.valid).length ?? 0;
  const invalidCount = preview ? preview.length - validCount : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import students from CSV"
      subtitle="Columns: usn, name, email, department, section, semester"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border border-border-strong bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-2">
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            Choose CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </label>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setCsvText(SAMPLE_CSV);
              void handleValidate(SAMPLE_CSV);
            }}
          >
            Load sample CSV
          </Button>
        </div>

        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setPreview(null);
          }}
          placeholder="Paste CSV rows here..."
          className="ui-input text-xs tabular-nums"
        />

        {error ? (
          <p className="text-xs font-medium text-absent-ink">{error}</p>
        ) : null}

        {preview ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs">
              <Badge tone="success">{validCount} valid</Badge>
              {invalidCount > 0 ? <Badge tone="danger">{invalidCount} invalid (skipped)</Badge> : null}
            </div>
            <div className="max-h-56 overflow-y-auto rounded-panel border border-border">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="sticky top-0 bg-surface-2 text-ink-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">Row</th>
                    <th className="px-3 py-2 text-left">USN</th>
                    <th className="px-3 py-2 text-left">Name</th>
                    <th className="px-3 py-2 text-left">Dept / section</th>
                    <th className="px-3 py-2 text-left">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-3 py-2 tabular-nums">{r.rowNumber}</td>
                      <td className="px-3 py-2 font-semibold tabular-nums">{r.usn}</td>
                      <td className="px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2">
                        {r.departmentCode} {r.sectionName ? `/ ${r.sectionName}` : ''}
                      </td>
                      <td className="px-3 py-2">
                        {r.valid ? (
                          <Badge tone="success">Valid</Badge>
                        ) : (
                          <Badge tone="danger">{r.error}</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {!preview ? (
            <Button
              variant="primary"
              onClick={() => handleValidate(csvText)}
              loading={busy}
              disabled={!csvText.trim()}
            >
              Validate preview
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleCommit}
              loading={busy}
              disabled={validCount === 0}
            >
              Import {validCount} valid student(s)
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
