import { useMemo, useState } from 'react';
import { CalendarCheck2, Pause, Pencil, Play, Plus, Search, Trash2, X } from 'lucide-react';
import {
  advanceRenewalDate,
  calculateAnnualEquivalentCents,
  calculateMonthlyEquivalentCents,
  daysUntilDate,
  describeRenewalCountdown,
  formatCurrency,
  parseCurrencyToCents,
  todayIsoDate,
} from '../lib/ledgerMath';
import type {
  CurrencyCode,
  SubscriptionCadence,
  SubscriptionCategory,
  SubscriptionItem,
  SubscriptionStatus,
} from '../types/ledger';
import {
  LIMITS,
  SUBSCRIPTION_CADENCES,
  SUBSCRIPTION_CATEGORIES,
} from '../types/ledger';

interface SubscriptionsViewProps {
  currency: CurrencyCode;
  subscriptions: SubscriptionItem[];
  onCreateSubscription: (input: {
    name: string;
    amountCents: number;
    cadence: SubscriptionCadence;
    category: SubscriptionCategory;
    nextRenewalDate: string;
    autoRenew: boolean;
    notes: string;
  }) => Promise<void>;
  onUpdateSubscription: (
    subId: string,
    input: {
      name: string;
      amountCents: number;
      cadence: SubscriptionCadence;
      category: SubscriptionCategory;
      nextRenewalDate: string;
      autoRenew: boolean;
      notes: string;
    }
  ) => Promise<void>;
  onSetStatus: (
    subId: string,
    status: SubscriptionStatus,
    autoRenew: boolean
  ) => Promise<void>;
  onAdvanceRenewal: (subId: string, nextRenewalDate: string) => Promise<void>;
  onDeleteSubscription: (subId: string) => Promise<void>;
}

export function SubscriptionsView({
  currency,
  subscriptions,
  onCreateSubscription,
  onUpdateSubscription,
  onSetStatus,
  onAdvanceRenewal,
  onDeleteSubscription,
}: SubscriptionsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionStatus>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubscriptionItem | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [cadence, setCadence] = useState<SubscriptionCadence>('monthly');
  const [category, setCategory] = useState<SubscriptionCategory>('Software');
  const [nextRenewalDate, setNextRenewalDate] = useState(todayIsoDate());
  const [autoRenew, setAutoRenew] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.status === 'active'),
    [subscriptions]
  );
  const inactiveSubs = useMemo(
    () => subscriptions.filter((s) => s.status !== 'active'),
    [subscriptions]
  );

  const activeMonthlyBurnCents = activeSubs.reduce(
    (sum, s) => sum + calculateMonthlyEquivalentCents(s.amountCents, s.cadence),
    0
  );
  const activeAnnualBurnCents = activeSubs.reduce(
    (sum, s) => sum + calculateAnnualEquivalentCents(s.amountCents, s.cadence),
    0
  );
  const savedMonthlyCents = inactiveSubs.reduce(
    (sum, s) => sum + calculateMonthlyEquivalentCents(s.amountCents, s.cadence),
    0
  );
  const dueSoonCount = activeSubs.filter((s) => daysUntilDate(s.nextRenewalDate) <= 7).length;

  const filteredSubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptions
      .filter((s) => {
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (q && !s.name.toLowerCase().includes(q) && !s.notes.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
  }, [subscriptions, statusFilter, search]);

  function openNewModal() {
    setEditingSub(null);
    setName('');
    setAmountInput('');
    setCadence('monthly');
    setCategory('Software');
    setNextRenewalDate(todayIsoDate());
    setAutoRenew(true);
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(sub: SubscriptionItem) {
    setEditingSub(sub);
    setName(sub.name);
    setAmountInput((sub.amountCents / 100).toFixed(2));
    setCadence(sub.cadence);
    setCategory(sub.category);
    setNextRenewalDate(sub.nextRenewalDate);
    setAutoRenew(sub.autoRenew);
    setNotes(sub.notes);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > LIMITS.SUB_NAME_MAX) {
      setFormError(`Service name must be 1 to ${LIMITS.SUB_NAME_MAX} characters.`);
      return;
    }
    const amountCents = parseCurrencyToCents(amountInput);
    if (!amountCents) {
      setFormError('Enter a valid recurring amount greater than 0.');
      return;
    }
    if (!LIMITS.DATE_PATTERN.test(nextRenewalDate)) {
      setFormError('Select a valid renewal date.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: cleanName,
        amountCents,
        cadence,
        category,
        nextRenewalDate,
        autoRenew,
        notes: notes.trim().slice(0, LIMITS.SUB_NOTES_MAX),
      };
      if (editingSub) {
        await onUpdateSubscription(editingSub.id, payload);
      } else {
        await onCreateSubscription(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save subscription.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Monthly Burn</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
            {formatCurrency(activeMonthlyBurnCents, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2">{activeSubs.length} active plans</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Annualized Run Rate</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
            {formatCurrency(activeAnnualBurnCents, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2">Projected 12-month total</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Paused / Cancelled Savings</p>
          <p className="text-2xl font-bold font-mono text-emerald-700 mt-1.5">
            {formatCurrency(savedMonthlyCents, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2">Saved per month</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Renewing in 7 Days</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
            {dueSoonCount}
          </p>
          <p className="text-xs text-slate-500 mt-2">Upcoming scheduled charges</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'active', 'paused', 'cancelled'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subscriptions..."
              aria-label="Search subscriptions"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Subscription
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredSubs.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              {subscriptions.length === 0
                ? 'No subscriptions tracked yet'
                : 'No subscriptions match this filter'}
            </p>
            <p className="text-xs text-slate-500">
              Add streaming services, cloud storage, gym memberships, or SaaS tools to monitor renewals.
            </p>
            {subscriptions.length === 0 && (
              <button
                type="button"
                onClick={openNewModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Track First Subscription
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Service</th>
                  <th className="py-3 px-4">Cadence &amp; Status</th>
                  <th className="py-3 px-4">Next Renewal</th>
                  <th className="py-3 px-4 text-right">Billed Amount</th>
                  <th className="py-3 px-4 text-right">Monthly Eq.</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredSubs.map((sub) => {
                  const countdown = describeRenewalCountdown(sub.nextRenewalDate);
                  const monthlyEq = calculateMonthlyEquivalentCents(
                    sub.amountCents,
                    sub.cadence
                  );
                  const isCancelled = sub.status === 'cancelled';

                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-slate-900">{sub.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {sub.category}
                          {sub.notes ? ` · ${sub.notes}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <span className="capitalize text-slate-700">{sub.cadence}</span>
                        {' · '}
                        <span
                          className={`font-medium capitalize ${
                            sub.status === 'active'
                              ? 'text-emerald-700'
                              : sub.status === 'paused'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {sub.status}
                        </span>
                        {sub.status === 'active' && !sub.autoRenew ? ' · Manual' : ''}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono whitespace-nowrap">
                        {isCancelled ? (
                          <span className="text-slate-400">Ended</span>
                        ) : (
                          <span
                            className={
                              countdown.urgency === 'overdue'
                                ? 'text-red-600 font-semibold'
                                : countdown.urgency === 'soon'
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-600'
                            }
                          >
                            {countdown.label}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(sub.amountCents, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 whitespace-nowrap">
                        {isCancelled ? '—' : `${formatCurrency(monthlyEq, currency)}/mo`}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {sub.status === 'active' && (
                            <button
                              type="button"
                              onClick={() =>
                                void onAdvanceRenewal(
                                  sub.id,
                                  advanceRenewalDate(sub.nextRenewalDate, sub.cadence)
                                )
                              }
                              title="Mark paid and advance to next renewal cycle"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                            >
                              <CalendarCheck2 className="w-3.5 h-3.5" />
                              Renewed
                            </button>
                          )}

                          {!isCancelled && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void onSetStatus(
                                    sub.id,
                                    sub.status === 'active' ? 'paused' : 'active',
                                    sub.autoRenew
                                  )
                                }
                                title={sub.status === 'active' ? 'Pause plan' : 'Resume plan'}
                                className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
                              >
                                {sub.status === 'active' ? (
                                  <Pause className="w-3.5 h-3.5" />
                                ) : (
                                  <Play className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditModal(sub)}
                                aria-label={`Edit ${sub.name}`}
                                className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              {confirmCancelId === sub.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmCancelId(null);
                                    void onSetStatus(sub.id, 'cancelled', false);
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700"
                                >
                                  Confirm Cancel
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(sub.id)}
                                  className="px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md"
                                >
                                  Cancel Plan
                                </button>
                              )}
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => void onDeleteSubscription(sub.id)}
                            aria-label={`Delete ${sub.name}`}
                            className="p-2 text-slate-500 hover:text-red-600 rounded-md hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2
                id="sub-modal-title"
                className="text-lg font-bold text-slate-900 font-display"
              >
                {editingSub ? 'Edit Subscription' : 'Add Subscription'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Service name
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.SUB_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Spotify Duo, iCloud+, Gym"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Amount ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Billing cycle
                  </label>
                  <select
                    value={cadence}
                    onChange={(e) => setCadence(e.target.value as SubscriptionCadence)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 capitalize"
                  >
                    {SUBSCRIPTION_CADENCES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SubscriptionCategory)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {SUBSCRIPTION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Next renewal date
                  </label>
                  <input
                    type="date"
                    required
                    value={nextRenewalDate}
                    onChange={(e) => setNextRenewalDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={(e) => setAutoRenew(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Renews automatically on billing date</span>
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.SUB_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional plan tier or cancellation reminder"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs text-red-600 font-medium">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingSub ? 'Save Changes' : 'Save Subscription'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
