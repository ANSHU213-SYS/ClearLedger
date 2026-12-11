import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Trash2, Users, X } from 'lucide-react';
import {
  computeGroupBalances,
  formatCurrency,
  formatDisplayDate,
  formatSignedCurrency,
  parseCurrencyToCents,
  splitEvenlyInCents,
  todayIsoDate,
} from '../lib/ledgerMath';
import type {
  CurrencyCode,
  SplitBill,
  SplitGroup,
  SplitType,
} from '../types/ledger';
import { LIMITS } from '../types/ledger';

interface SplitBillsViewProps {
  currency: CurrencyCode;
  groups: SplitGroup[];
  bills: SplitBill[];
  onCreateGroup: (input: { name: string; members: string[] }) => Promise<string>;
  onDeleteGroup: (groupId: string) => Promise<void>;
  onCreateBill: (input: {
    groupId: string;
    title: string;
    totalCents: number;
    paidBy: string;
    splitType: SplitType;
    shares: Record<string, number>;
    date: string;
  }) => Promise<void>;
  onMarkBillSettled: (billId: string) => Promise<void>;
  onDeleteBill: (billId: string) => Promise<void>;
}

export function SplitBillsView({
  currency,
  groups,
  bills,
  onCreateGroup,
  onDeleteGroup,
  onCreateBill,
  onMarkBillSettled,
  onDeleteBill,
}: SplitBillsViewProps) {
  const [activeGroupId, setActiveGroupId] = useState<string>('');
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [billModalOpen, setBillModalOpen] = useState(false);

  // New group state
  const [groupName, setGroupName] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [membersDraft, setMembersDraft] = useState<string[]>(['You', 'Alex']);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);

  // New bill state
  const [billTitle, setBillTitle] = useState('');
  const [billTotalInput, setBillTotalInput] = useState('');
  const [billPaidBy, setBillPaidBy] = useState('You');
  const [billSplitMode, setBillSplitMode] = useState<'equal' | 'exact'>('equal');
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});
  const [billDate, setBillDate] = useState(todayIsoDate());
  const [billError, setBillError] = useState<string | null>(null);
  const [savingBill, setSavingBill] = useState(false);

  useEffect(() => {
    if (groups.length === 0) {
      setActiveGroupId('');
      return;
    }
    if (!groups.some((g) => g.id === activeGroupId)) {
      setActiveGroupId(groups[0].id);
    }
  }, [groups, activeGroupId]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? null,
    [groups, activeGroupId]
  );

  const activeBills = useMemo(
    () => bills.filter((b) => b.groupId === activeGroupId),
    [bills, activeGroupId]
  );

  const { netByMember, transfers } = useMemo(() => {
    if (!activeGroup) return { netByMember: {}, transfers: [] };
    return computeGroupBalances(activeGroup.members, activeBills);
  }, [activeGroup, activeBills]);

  function openNewGroupModal() {
    setGroupName('');
    setMemberInput('');
    setMembersDraft(['You', 'Alex']);
    setGroupError(null);
    setGroupModalOpen(true);
  }

  function addMemberChip() {
    const clean = memberInput.trim().slice(0, LIMITS.MEMBER_NAME_MAX);
    if (!clean) return;
    if (membersDraft.includes(clean)) {
      setGroupError('Member name already in group.');
      return;
    }
    if (membersDraft.length >= LIMITS.GROUP_MAX_MEMBERS) {
      setGroupError(`Maximum ${LIMITS.GROUP_MAX_MEMBERS} members per group.`);
      return;
    }
    setGroupError(null);
    setMembersDraft((prev) => [...prev, clean]);
    setMemberInput('');
  }

  function removeMember(name: string) {
    if (membersDraft.length <= LIMITS.GROUP_MIN_MEMBERS) {
      setGroupError(`At least ${LIMITS.GROUP_MIN_MEMBERS} members are required.`);
      return;
    }
    setGroupError(null);
    setMembersDraft((prev) => prev.filter((m) => m !== name));
  }

  async function handleSaveGroup(e: React.FormEvent) {
    e.preventDefault();
    setGroupError(null);
    const cleanName = groupName.trim();
    if (!cleanName || cleanName.length > LIMITS.GROUP_NAME_MAX) {
      setGroupError(`Group name must be 1 to ${LIMITS.GROUP_NAME_MAX} characters.`);
      return;
    }
    if (membersDraft.length < LIMITS.GROUP_MIN_MEMBERS) {
      setGroupError(`Add at least ${LIMITS.GROUP_MIN_MEMBERS} members.`);
      return;
    }
    setSavingGroup(true);
    try {
      const createdId = await onCreateGroup({
        name: cleanName,
        members: membersDraft,
      });
      setActiveGroupId(createdId);
      setGroupModalOpen(false);
    } catch (err) {
      setGroupError(err instanceof Error ? err.message : 'Failed to create group.');
    } finally {
      setSavingGroup(false);
    }
  }

  function openNewBillModal() {
    if (!activeGroup) return;
    setBillTitle('');
    setBillTotalInput('');
    setBillPaidBy(activeGroup.members[0] ?? 'You');
    setBillSplitMode('equal');
    const initialExact: Record<string, string> = {};
    for (const m of activeGroup.members) {
      initialExact[m] = '';
    }
    setExactInputs(initialExact);
    setBillDate(todayIsoDate());
    setBillError(null);
    setBillModalOpen(true);
  }

  async function handleSaveBill(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGroup) return;
    setBillError(null);

    const cleanTitle = billTitle.trim();
    if (!cleanTitle || cleanTitle.length > LIMITS.BILL_TITLE_MAX) {
      setBillError(`Bill title must be 1 to ${LIMITS.BILL_TITLE_MAX} characters.`);
      return;
    }
    const totalCents = parseCurrencyToCents(billTotalInput);
    if (!totalCents) {
      setBillError('Enter a valid total amount greater than 0.');
      return;
    }

    let shares: Record<string, number> = {};
    if (billSplitMode === 'equal') {
      shares = splitEvenlyInCents(totalCents, activeGroup.members);
    } else {
      let sum = 0;
      for (const m of activeGroup.members) {
        const raw = (exactInputs[m] ?? '0').trim();
        const num = Number(raw || '0');
        if (!Number.isFinite(num) || num < 0) {
          setBillError(`Enter a valid non-negative share for ${m}.`);
          return;
        }
        const cents = Math.round(num * 100);
        if (cents > 0) {
          shares[m] = cents;
        }
        sum += cents;
      }
      if (sum !== totalCents) {
        setBillError(
          `Exact shares sum to ${formatCurrency(sum, currency)}, which must equal ${formatCurrency(totalCents, currency)}.`
        );
        return;
      }
      if (Object.keys(shares).length === 0) {
        setBillError('Assign at least one member share.');
        return;
      }
    }

    setSavingBill(true);
    try {
      await onCreateBill({
        groupId: activeGroup.id,
        title: cleanTitle,
        totalCents,
        paidBy: billPaidBy,
        splitType: billSplitMode,
        shares,
        date: billDate,
      });
      setBillModalOpen(false);
    } catch (err) {
      setBillError(err instanceof Error ? err.message : 'Could not record shared bill.');
    } finally {
      setSavingBill(false);
    }
  }

  async function handleRecordSettlement(from: string, to: string, amountCents: number) {
    if (!activeGroup) return;
    await onCreateBill({
      groupId: activeGroup.id,
      title: `Settlement: ${from} to ${to}`,
      totalCents: amountCents,
      paidBy: from,
      splitType: 'settlement',
      shares: { [to]: amountCents },
      date: todayIsoDate(),
    });
  }

  const parsedPreviewTotal = parseCurrencyToCents(billTotalInput) ?? 0;
  const equalPreviewShares = activeGroup
    ? splitEvenlyInCents(parsedPreviewTotal, activeGroup.members)
    : {};

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGroupId(g.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                g.id === activeGroupId
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {g.name}
            </button>
          ))}
          <button
            type="button"
            onClick={openNewGroupModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Group
          </button>
        </div>

        {activeGroup && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeBills.length === 0) {
                  void onDeleteGroup(activeGroup.id);
                } else {
                  setBillError(null);
                  void Promise.all(activeBills.map((b) => onDeleteBill(b.id))).then(() =>
                    onDeleteGroup(activeGroup.id)
                  );
                }
              }}
              className="px-3 py-2 text-xs font-medium text-red-600 bg-white border border-slate-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
            >
              Delete Group
            </button>
            <button
              type="button"
              onClick={openNewBillModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Shared Bill
            </button>
          </div>
        )}
      </div>

      {!activeGroup ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Users className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 font-display">
            Create your first split group
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Add roommates, travel companions, or dinner friends. ClearLedger tracks who paid and calculates the simplest transfers to settle up.
          </p>
          <button
            type="button"
            onClick={openNewGroupModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Split Group
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Net Group Balances
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeGroup.members.join(' · ')}
              </p>
            </div>

            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {activeGroup.members.map((member) => {
                const net = netByMember[member] ?? 0;
                return (
                  <div key={member} className="py-3 flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-900">{member}</span>
                    <span
                      className={`text-sm font-mono font-semibold ${
                        net > 0
                          ? 'text-emerald-700'
                          : net < 0
                            ? 'text-red-600'
                            : 'text-slate-500'
                      }`}
                    >
                      {formatSignedCurrency(net, currency)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-700">
                Suggested Settlements
              </h3>
              {transfers.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Everyone in {activeGroup.name} is completely settled up.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {transfers.map((t, idx) => (
                    <div
                      key={`${t.from}-${t.to}-${idx}`}
                      className="p-3 flex items-center justify-between gap-3"
                    >
                      <div className="text-xs text-slate-700">
                        <span className="font-semibold text-slate-900">{t.from}</span>
                        {' pays '}
                        <span className="font-semibold text-slate-900">{t.to}</span>
                        <span className="block font-mono font-semibold text-slate-900 mt-0.5">
                          {formatCurrency(t.amountCents, currency)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleRecordSettlement(t.from, t.to, t.amountCents)
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Settle Up
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 font-display">
                  Shared Bills &amp; Settlements
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeBills.length} entries in {activeGroup.name}
                </p>
              </div>
            </div>

            {activeBills.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-600">No shared bills added to this group yet.</p>
                <button
                  type="button"
                  onClick={openNewBillModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add First Shared Bill
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {activeBills.map((bill) => {
                  const yourShare = bill.shares['You'] ?? 0;
                  return (
                    <div
                      key={bill.id}
                      className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-medium text-slate-900">
                          {bill.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          Paid by {bill.paidBy} ·{' '}
                          {bill.splitType === 'settlement'
                            ? 'Settlement transfer'
                            : bill.splitType === 'equal'
                              ? `Equal (${Object.keys(bill.shares).length} people)`
                              : 'Exact split'}{' '}
                          · {formatDisplayDate(bill.date)} ·{' '}
                          <span
                            className={
                              bill.isSettled ? 'text-emerald-700 font-medium' : 'text-slate-600'
                            }
                          >
                            {bill.isSettled ? 'Archived settled' : 'Active'}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <p className="text-sm font-mono font-semibold text-slate-900">
                            {formatCurrency(bill.totalCents, currency)}
                          </p>
                          {bill.splitType !== 'settlement' && (
                            <p className="text-xs font-mono text-slate-500">
                              Your share {formatCurrency(yourShare, currency)}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          {!bill.isSettled && (
                            <button
                              type="button"
                              onClick={() => void onMarkBillSettled(bill.id)}
                              title="Mark this bill as settled and lock it"
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                            >
                              Mark Settled
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onDeleteBill(bill.id)}
                            aria-label={`Delete ${bill.title}`}
                            className="p-2 text-slate-500 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {groupModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="group-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2
                id="group-modal-title"
                className="text-lg font-bold text-slate-900 font-display"
              >
                New Split Group
              </h2>
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGroup} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Group name
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.GROUP_NAME_MAX}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g., Lisbon Trip or Apartment 4B"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Members ({membersDraft.length}/{LIMITS.GROUP_MAX_MEMBERS})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={LIMITS.MEMBER_NAME_MAX}
                    value={memberInput}
                    onChange={(e) => setMemberInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addMemberChip();
                      }
                    }}
                    placeholder="Add member name"
                    className="flex-1 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={addMemberChip}
                    className="px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200"
                  >
                    Add
                  </button>
                </div>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg mt-3">
                  {membersDraft.map((m) => (
                    <div
                      key={m}
                      className="px-3 py-2 flex items-center justify-between text-sm"
                    >
                      <span className="text-slate-800 font-medium">{m}</span>
                      <button
                        type="button"
                        onClick={() => removeMember(m)}
                        aria-label={`Remove ${m}`}
                        className="text-xs text-slate-500 hover:text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {groupError && (
                <p role="alert" className="text-xs text-red-600 font-medium">
                  {groupError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
                >
                  {savingGroup ? 'Creating...' : 'Create Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {billModalOpen && activeGroup && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bill-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2
                id="bill-modal-title"
                className="text-lg font-bold text-slate-900 font-display"
              >
                Add Shared Bill
              </h2>
              <button
                type="button"
                onClick={() => setBillModalOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBill} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Bill description
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.BILL_TITLE_MAX}
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  placeholder="e.g., Airbnb booking or Utilities"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Total ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={billTotalInput}
                    onChange={(e) => setBillTotalInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Paid by
                  </label>
                  <select
                    value={billPaidBy}
                    onChange={(e) => setBillPaidBy(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {activeGroup.members.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    Split mode
                  </span>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setBillSplitMode('equal')}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        billSplitMode === 'equal'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Equal
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillSplitMode('exact')}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        billSplitMode === 'exact'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Exact
                    </button>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <p className="text-xs font-semibold text-slate-700">Member shares</p>
                {activeGroup.members.map((m) => (
                  <div key={m} className="flex items-center justify-between gap-3">
                    <span className="text-sm text-slate-700">{m}</span>
                    {billSplitMode === 'equal' ? (
                      <span className="text-sm font-mono font-medium text-slate-900">
                        {formatCurrency(equalPreviewShares[m] ?? 0, currency)}
                      </span>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={exactInputs[m] ?? ''}
                        onChange={(e) =>
                          setExactInputs((prev) => ({ ...prev, [m]: e.target.value }))
                        }
                        placeholder="0.00"
                        className="w-28 px-2.5 py-1.5 text-sm font-mono text-right bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    )}
                  </div>
                ))}
              </div>

              {billError && (
                <p role="alert" className="text-xs text-red-600 font-medium">
                  {billError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBillModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBill}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
                >
                  {savingBill ? 'Saving...' : 'Save Shared Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
