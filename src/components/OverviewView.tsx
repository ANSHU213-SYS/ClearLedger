import { ArrowUpRight, Plus, Sparkles } from 'lucide-react';
import {
  calculateAnnualEquivalentCents,
  calculateMonthlyEquivalentCents,
  computeGroupBalances,
  currentMonthKey,
  daysUntilDate,
  describeRenewalCountdown,
  formatCurrency,
  formatDisplayDate,
  formatSignedCurrency,
} from '../lib/ledgerMath';
import type {
  CurrencyCode,
  ExpenseItem,
  SplitBill,
  SplitGroup,
  SubscriptionItem,
  WorkspaceTab,
} from '../types/ledger';

interface OverviewViewProps {
  currency: CurrencyCode;
  monthlyBudgetCents: number;
  expenses: ExpenseItem[];
  groups: SplitGroup[];
  bills: SplitBill[];
  subscriptions: SubscriptionItem[];
  seededSample: boolean;
  seeding: boolean;
  onSeedSample: () => Promise<void>;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenAddExpense: () => void;
}

export function OverviewView({
  currency,
  monthlyBudgetCents,
  expenses,
  groups,
  bills,
  subscriptions,
  seededSample,
  seeding,
  onSeedSample,
  onNavigate,
  onOpenAddExpense,
}: OverviewViewProps) {
  const monthKey = currentMonthKey();
  const thisMonthExpenses = expenses.filter((e) => e.date.startsWith(monthKey));
  const thisMonthSpendCents = thisMonthExpenses.reduce((sum, e) => sum + e.amountCents, 0);

  const budgetRatio =
    monthlyBudgetCents > 0 ? Math.min(100, Math.round((thisMonthSpendCents / monthlyBudgetCents) * 100)) : 0;

  // Net split position for "You" across all groups
  let netSplitYouCents = 0;
  for (const group of groups) {
    const groupBills = bills.filter((b) => b.groupId === group.id);
    const { netByMember } = computeGroupBalances(group.members, groupBills);
    netSplitYouCents += netByMember['You'] ?? 0;
  }

  const activeSubs = subscriptions.filter((s) => s.status === 'active');
  const monthlySubBurnCents = activeSubs.reduce(
    (sum, s) => sum + calculateMonthlyEquivalentCents(s.amountCents, s.cadence),
    0
  );
  const annualSubBurnCents = activeSubs.reduce(
    (sum, s) => sum + calculateAnnualEquivalentCents(s.amountCents, s.cadence),
    0
  );

  const upcomingRenewals = activeSubs
    .filter((s) => daysUntilDate(s.nextRenewalDate) <= 14)
    .sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));

  const dueSoonCount = activeSubs.filter((s) => daysUntilDate(s.nextRenewalDate) <= 7).length;

  // Category spend breakdown for this month (or all if this month empty)
  const sourceExpenses = thisMonthExpenses.length > 0 ? thisMonthExpenses : expenses;
  const totalCategoryCents = sourceExpenses.reduce((sum, e) => sum + e.amountCents, 0);
  const categoryMap = new Map<string, number>();
  for (const e of sourceExpenses) {
    categoryMap.set(e.category, (categoryMap.get(e.category) ?? 0) + e.amountCents);
  }
  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, cents]) => ({
      category,
      cents,
      pct: totalCategoryCents > 0 ? Math.round((cents / totalCategoryCents) * 100) : 0,
    }))
    .sort((a, b) => b.cents - a.cents)
    .slice(0, 6);

  const isEmptyWorkspace =
    expenses.length === 0 && groups.length === 0 && subscriptions.length === 0;

  if (isEmptyWorkspace) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl">
        <h2 className="text-xl font-bold text-slate-900 font-display text-balance">
          Your ledger is ready for your first entry
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed mt-2">
          Start logging personal expenses, create a shared bill-splitting group, or add your recurring subscriptions to track upcoming renewals. You can also load a sample dataset to explore the workspace immediately.
        </p>
        <div className="flex flex-wrap items-center gap-3 mt-6">
          <button
            type="button"
            onClick={onOpenAddExpense}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Log First Expense
          </button>
          {!seededSample && (
            <button
              type="button"
              onClick={() => void onSeedSample()}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 text-emerald-700" />
              {seeding ? 'Loading sample...' : 'Load Sample Ledger'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">This Month Expenses</p>
            <p className="text-2xl font-bold text-slate-900 font-mono mt-1.5">
              {formatCurrency(thisMonthSpendCents, currency)}
            </p>
          </div>
          {monthlyBudgetCents > 0 ? (
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Budget {formatCurrency(monthlyBudgetCents, currency)}</span>
                <span className="font-mono font-medium text-slate-700">{budgetRatio}%</span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    budgetRatio >= 95
                      ? 'bg-red-600'
                      : budgetRatio >= 75
                        ? 'bg-amber-600'
                        : 'bg-emerald-600'
                  }`}
                  style={{ width: `${budgetRatio}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 mt-4">
              {thisMonthExpenses.length} entries recorded this month
            </p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Net Split Balance</p>
            <p
              className={`text-2xl font-bold font-mono mt-1.5 ${
                netSplitYouCents > 0
                  ? 'text-emerald-700'
                  : netSplitYouCents < 0
                    ? 'text-red-600'
                    : 'text-slate-900'
              }`}
            >
              {formatSignedCurrency(netSplitYouCents, currency)}
            </p>
          </div>
          <p className="text-xs text-slate-500 mt-4">
            {netSplitYouCents > 0
              ? 'Owed back to you across groups'
              : netSplitYouCents < 0
                ? 'Total you owe across groups'
                : 'All group balances settled'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Monthly Subscriptions</p>
            <p className="text-2xl font-bold text-slate-900 font-mono mt-1.5">
              {formatCurrency(monthlySubBurnCents, currency)}
            </p>
          </div>
          <p className="text-xs text-slate-500 mt-4 font-mono">
            {formatCurrency(annualSubBurnCents, currency)} / yr · {activeSubs.length} active
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Renewing Within 7 Days</p>
            <p className="text-2xl font-bold text-slate-900 font-mono mt-1.5">
              {dueSoonCount}
            </p>
          </div>
          <p className="text-xs text-slate-500 mt-4">
            {dueSoonCount > 0 ? 'Review charges before auto-renew' : 'No renewals due this week'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Recent Expenses
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest recorded purchases and bills
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
            >
              <span>View all</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {expenses.length === 0 ? (
            <div className="py-8 text-center border-t border-slate-200">
              <p className="text-sm text-slate-500">No personal expenses logged yet.</p>
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Add Expense
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {expenses.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.category} · {item.paymentMethod} · {formatDisplayDate(item.date)}
                    </p>
                  </div>
                  <span className="text-sm font-mono font-semibold text-slate-900 shrink-0">
                    {formatCurrency(item.amountCents, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {categoryBreakdown.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700">
                  Category Breakdown ({thisMonthExpenses.length > 0 ? 'This Month' : 'All Time'})
                </h3>
                <span className="text-xs font-mono text-slate-500">
                  {formatCurrency(totalCategoryCents, currency)}
                </span>
              </div>
              <div className="space-y-2.5">
                {categoryBreakdown.map((row) => (
                  <div key={row.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">{row.category}</span>
                      <span className="font-mono text-slate-600">
                        {formatCurrency(row.cents, currency)} · {row.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-800 rounded-full"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 font-display">
                  Upcoming Renewals
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Charges scheduled in the next 14 days
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('subscriptions')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
              >
                <span>Manage</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcomingRenewals.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 border-t border-slate-200">
                No active subscriptions renewing in the next 14 days.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {upcomingRenewals.slice(0, 5).map((sub) => {
                  const countdown = describeRenewalCountdown(sub.nextRenewalDate);
                  return (
                    <div
                      key={sub.id}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {sub.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {sub.category} · {sub.cadence}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-mono font-semibold text-slate-900">
                          {formatCurrency(sub.amountCents, currency)}
                        </p>
                        <p
                          className={`text-xs font-medium mt-0.5 ${
                            countdown.urgency === 'overdue'
                              ? 'text-red-600'
                              : countdown.urgency === 'soon'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {countdown.label}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 font-display">
                  Split Group Balances
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unsettled shared expenses by group
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('splits')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
              >
                <span>Split Bills</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {groups.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 border-t border-slate-200">
                No split groups created yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {groups.map((group) => {
                  const groupBills = bills.filter((b) => b.groupId === group.id);
                  const { netByMember } = computeGroupBalances(group.members, groupBills);
                  const yourNet = netByMember['You'] ?? 0;
                  const unsettledCount = groupBills.filter((b) => !b.isSettled).length;
                  return (
                    <div
                      key={group.id}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {group.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {group.members.length} members · {unsettledCount} active bills
                        </p>
                      </div>
                      <span
                        className={`text-sm font-mono font-semibold shrink-0 ${
                          yourNet > 0
                            ? 'text-emerald-700'
                            : yourNet < 0
                              ? 'text-red-600'
                              : 'text-slate-600'
                        }`}
                      >
                        {formatSignedCurrency(yourNet, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
