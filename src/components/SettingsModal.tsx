import { useState } from 'react';
import { X } from 'lucide-react';
import { parseBudgetToCents } from '../lib/ledgerMath';
import type { CurrencyCode, UserProfile } from '../types/ledger';
import { CURRENCY_OPTIONS, LIMITS } from '../types/ledger';

interface SettingsModalProps {
  profile: UserProfile;
  onClose: () => void;
  onSave: (updates: {
    displayName: string;
    currency: CurrencyCode;
    monthlyBudgetCents: number;
  }) => Promise<void>;
}

export function SettingsModal({ profile, onClose, onSave }: SettingsModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [currency, setCurrency] = useState<CurrencyCode>(profile.currency);
  const [budgetInput, setBudgetInput] = useState(
    profile.monthlyBudgetCents > 0
      ? (profile.monthlyBudgetCents / 100).toFixed(0)
      : '0'
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanName = displayName.trim();
    if (!cleanName || cleanName.length > LIMITS.DISPLAY_NAME_MAX) {
      setError(`Name must be 1 to ${LIMITS.DISPLAY_NAME_MAX} characters.`);
      return;
    }
    const budgetCents = parseBudgetToCents(budgetInput);
    if (budgetCents === null) {
      setError('Enter a valid monthly budget (0 or higher).');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        displayName: cleanName,
        currency,
        monthlyBudgetCents: budgetCents,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2
            id="settings-modal-title"
            className="text-lg font-bold text-slate-900 font-display"
          >
            Ledger Preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Display name
            </label>
            <input
              type="text"
              required
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Display currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Monthly budget ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Account email: <span className="font-mono">{profile.email}</span>
          </p>

          {error && (
            <p role="alert" className="text-xs text-red-600 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
