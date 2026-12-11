import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  exportExpensesToCsv,
  formatCurrency,
  formatDisplayDate,
  parseCurrencyToCents,
  todayIsoDate,
} from '../lib/ledgerMath';
import type {
  CurrencyCode,
  ExpenseCategory,
  ExpenseItem,
  PaymentMethod,
} from '../types/ledger';
import { EXPENSE_CATEGORIES, LIMITS, PAYMENT_METHODS } from '../types/ledger';

interface ExpensesViewProps {
  currency: CurrencyCode;
  expenses: ExpenseItem[];
  onCreateExpense: (input: {
    title: string;
    amountCents: number;
    category: ExpenseCategory;
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<void>;
  onUpdateExpense: (
    expenseId: string,
    input: {
      title: string;
      amountCents: number;
      category: ExpenseCategory;
      date: string;
      paymentMethod: PaymentMethod;
      notes: string;
    }
  ) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  externalModalOpen: boolean;
  onCloseExternalModal: () => void;
  onOpenExternalModal: () => void;
}

export function ExpensesView({
  currency,
  expenses,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
  externalModalOpen,
  onCloseExternalModal,
  onOpenExternalModal,
}: ExpensesViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ExpenseCategory>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');

  const [editingItem, setEditingItem] = useState<ExpenseItem | null>(null);
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Groceries');
  const [date, setDate] = useState(todayIsoDate());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Card');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const e of expenses) {
      months.add(e.date.slice(0, 7));
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
      if (monthFilter !== 'ALL' && !e.date.startsWith(monthFilter)) return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.notes.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [expenses, categoryFilter, monthFilter, search]);

  const totalFilteredCents = filteredExpenses.reduce((sum, e) => sum + e.amountCents, 0);
  const avgFilteredCents =
    filteredExpenses.length > 0 ? Math.round(totalFilteredCents / filteredExpenses.length) : 0;

  const isModalOpen = externalModalOpen || editingItem !== null;

  function openNewModal() {
    setEditingItem(null);
    setTitle('');
    setAmountInput('');
    setCategory('Groceries');
    setDate(todayIsoDate());
    setPaymentMethod('Card');
    setNotes('');
    setFormError(null);
    onOpenExternalModal();
  }

  function openEditModal(item: ExpenseItem) {
    setEditingItem(item);
    setTitle(item.title);
    setAmountInput((item.amountCents / 100).toFixed(2));
    setCategory(item.category);
    setDate(item.date);
    setPaymentMethod(item.paymentMethod);
    setNotes(item.notes);
    setFormError(null);
  }

  function closeModal() {
    setEditingItem(null);
    setFormError(null);
    onCloseExternalModal();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const cleanTitle = title.trim();
    if (!cleanTitle || cleanTitle.length > LIMITS.EXPENSE_TITLE_MAX) {
      setFormError(`Title must be 1 to ${LIMITS.EXPENSE_TITLE_MAX} characters.`);
      return;
    }
    const amountCents = parseCurrencyToCents(amountInput);
    if (!amountCents) {
      setFormError('Enter a valid amount greater than 0.');
      return;
    }
    if (!LIMITS.DATE_PATTERN.test(date)) {
      setFormError('Choose a valid calendar date.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: cleanTitle,
        amountCents,
        category,
        date,
        paymentMethod,
        notes: notes.trim().slice(0, LIMITS.EXPENSE_NOTES_MAX),
      };
      if (editingItem) {
        await onUpdateExpense(editingItem.id, payload);
      } else {
        await onCreateExpense(payload);
      }
      closeModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save expense.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant or memo..."
              aria-label="Search expenses"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | ExpenseCategory)}
            aria-label="Filter by category"
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="ALL">All categories</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter by month"
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
          >
            <option value="ALL">All months</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportExpensesToCsv(filteredExpenses, currency)}
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Expense
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Filtered Total</span>
          <span className="text-base font-bold font-mono text-slate-900">
            {formatCurrency(totalFilteredCents, currency)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Transactions</span>
          <span className="text-base font-bold font-mono text-slate-900">
            {filteredExpenses.length}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Average Entry</span>
          <span className="text-base font-bold font-mono text-slate-900">
            {formatCurrency(avgFilteredCents, currency)}
          </span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredExpenses.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              {expenses.length === 0
                ? 'No expenses recorded yet'
                : 'No expenses match your current filters'}
            </p>
            <p className="text-xs text-slate-500">
              {expenses.length === 0
                ? 'Log your first daily purchase to track spending trends.'
                : 'Try clearing the search query or selecting another month.'}
            </p>
            {expenses.length === 0 && (
              <button
                type="button"
                onClick={openNewModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Log First Expense
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-5">Description</th>
                  <th className="py-3 px-4">Category &amp; Method</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredExpenses.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900">{item.title}</p>
                      {item.notes && (
                        <p className="text-xs text-slate-500 truncate max-w-xs mt-0.5">
                          {item.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {item.category} · {item.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600 whitespace-nowrap">
                      {formatDisplayDate(item.date)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(item.amountCents, currency)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.title}`}
                          className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteExpense(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="p-2 text-slate-500 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2
                id="expense-modal-title"
                className="text-lg font-bold text-slate-900 font-display"
              >
                {editingItem ? 'Edit Expense' : 'Add Expense'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close dialog"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Merchant or description
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.EXPENSE_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Trader Joe's groceries"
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
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={LIMITS.EXPENSE_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional receipt reference or memo"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 resize-none"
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
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
