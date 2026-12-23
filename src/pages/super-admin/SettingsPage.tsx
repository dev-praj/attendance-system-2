import { CheckCircle2, Save } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { Button } from '../../components/common/Button';
import { PageHeader } from '../../components/common/PageHeader';
import { ErrorState, LoadingState } from '../../components/common/StatusStates';
import { useToast } from '../../components/common/Toast';
import { getSettings, updateSettings } from '../../services/settingsService';

export function SettingsPage() {
  const { user, dataVersion } = useAuth();
  const { pushToast } = useToast();
  const [minAttendancePct, setMinAttendancePct] = useState(75);
  const [minPresentMinutes, setMinPresentMinutes] = useState(40);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await getSettings();
      setMinAttendancePct(s.minAttendancePct);
      setMinPresentMinutes(s.minPresentMinutes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setSavedMsg(false);
    setError(null);
    try {
      await updateSettings(user, { minAttendancePct, minPresentMinutes });
      setSavedMsg(true);
      pushToast('Institution thresholds updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message="Loading settings..." />;
  if (error && !saving) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institution settings"
        description="Configure attendance eligibility thresholds and presence rules"
      />

      <form
        onSubmit={handleSave}
        className="max-w-lg space-y-5 rounded-panel border border-border bg-surface p-6"
      >
        <div>
          <label htmlFor="min-pct" className="block text-sm font-medium text-ink">
            Minimum attendance percentage (%)
          </label>
          <p className="mt-0.5 text-xs text-ink-muted">
            Default: 75%. Students below this percentage receive warnings and are highlighted in
            roll call panels and reports.
          </p>
          <input
            id="min-pct"
            type="number"
            min={1}
            max={100}
            required
            value={minAttendancePct}
            onChange={(e) => {
              setMinAttendancePct(Number(e.target.value));
              setSavedMsg(false);
            }}
            className="ui-input mt-2 w-40 tabular-nums"
          />
        </div>

        <div>
          <label htmlFor="min-mins" className="block text-sm font-medium text-ink">
            Minimum minutes in class to count as present
          </label>
          <p className="mt-0.5 text-xs text-ink-muted">
            Default: 40 minutes. Live camera recognition requires at least this duration for
            automatic present status.
          </p>
          <input
            id="min-mins"
            type="number"
            min={1}
            max={180}
            required
            value={minPresentMinutes}
            onChange={(e) => {
              setMinPresentMinutes(Number(e.target.value));
              setSavedMsg(false);
            }}
            className="ui-input mt-2 w-40 tabular-nums"
          />
        </div>

        {error ? <p className="text-xs font-medium text-absent-ink">{error}</p> : null}

        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" variant="primary" loading={saving} success={savedMsg}>
            {!saving && !savedMsg ? <Save className="h-4 w-4" aria-hidden="true" /> : null}
            {savedMsg ? 'Saved' : 'Save settings'}
          </Button>

          {savedMsg ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-present-ink">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Thresholds applied
            </span>
          ) : null}
        </div>
      </form>
    </div>
  );
}
