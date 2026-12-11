import type {
  CurrencyCode,
  ExpenseItem,
  SplitBill,
  SubscriptionCadence,
} from '../types/ledger';
import { LIMITS } from '../types/ledger';

export function formatCurrency(cents: number, currency: CurrencyCode = 'USD'): string {
  const isZeroDecimal = currency === 'JPY';
  const major = isZeroDecimal ? Math.round(cents / 100) : cents / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: isZeroDecimal ? 0 : 2,
    maximumFractionDigits: isZeroDecimal ? 0 : 2,
  }).format(major);
}

export function formatSignedCurrency(cents: number, currency: CurrencyCode = 'USD'): string {
  if (cents === 0) return formatCurrency(0, currency);
  const absFormatted = formatCurrency(Math.abs(cents), currency);
  return cents > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

export function parseCurrencyToCents(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const cents = Math.round(parsed * 100);
  if (cents < 1 || cents > LIMITS.MAX_AMOUNT_CENTS) return null;
  return cents;
}

export function parseBudgetToCents(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (cleaned === '') return 0;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const cents = Math.round(parsed * 100);
  if (cents > LIMITS.MAX_BUDGET_CENTS) return null;
  return cents;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIsoDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayIsoDate().slice(0, 7);
}

export function formatDisplayDate(isoDate: string): string {
  if (!LIMITS.DATE_PATTERN.test(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split('-').map(Number);
  const dt = new Date(year, month - 1, day);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function daysUntilDate(isoDate: string): number {
  if (!LIMITS.DATE_PATTERN.test(isoDate)) return 999;
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function describeRenewalCountdown(isoDate: string): {
  label: string;
  urgency: 'overdue' | 'soon' | 'normal';
} {
  const days = daysUntilDate(isoDate);
  if (days < 0) {
    return {
      label: `Overdue ${Math.abs(days)}d`,
      urgency: 'overdue',
    };
  }
  if (days === 0) {
    return { label: 'Due today', urgency: 'soon' };
  }
  if (days === 1) {
    return { label: 'Tomorrow', urgency: 'soon' };
  }
  if (days <= 7) {
    return { label: `In ${days} days`, urgency: 'soon' };
  }
  return { label: formatDisplayDate(isoDate), urgency: 'normal' };
}

export function advanceRenewalDate(isoDate: string, cadence: SubscriptionCadence): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (cadence === 'weekly') {
    dt.setDate(dt.getDate() + 7);
  } else if (cadence === 'monthly') {
    dt.setMonth(dt.getMonth() + 1);
  } else {
    dt.setFullYear(dt.getFullYear() + 1);
  }
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function calculateMonthlyEquivalentCents(
  amountCents: number,
  cadence: SubscriptionCadence
): number {
  if (cadence === 'monthly') return amountCents;
  if (cadence === 'yearly') return Math.round(amountCents / 12);
  return Math.round((amountCents * 52) / 12);
}

export function calculateAnnualEquivalentCents(
  amountCents: number,
  cadence: SubscriptionCadence
): number {
  if (cadence === 'yearly') return amountCents;
  if (cadence === 'monthly') return amountCents * 12;
  return amountCents * 52;
}

export function splitEvenlyInCents(totalCents: number, members: string[]): Record<string, number> {
  if (members.length === 0) return {};
  const base = Math.floor(totalCents / members.length);
  let remainder = totalCents - base * members.length;
  const shares: Record<string, number> = {};
  for (const member of members) {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    shares[member] = base + extra;
  }
  return shares;
}

export interface SettlementTransfer {
  from: string;
  to: string;
  amountCents: number;
}

export function computeGroupBalances(
  members: string[],
  bills: SplitBill[]
): {
  netByMember: Record<string, number>;
  transfers: SettlementTransfer[];
} {
  const netByMember: Record<string, number> = {};
  for (const m of members) {
    netByMember[m] = 0;
  }

  for (const bill of bills) {
    if (bill.isSettled) continue;
    netByMember[bill.paidBy] = (netByMember[bill.paidBy] ?? 0) + bill.totalCents;
    for (const [member, shareCents] of Object.entries(bill.shares)) {
      netByMember[member] = (netByMember[member] ?? 0) - shareCents;
    }
  }

  const creditors: { name: string; amount: number }[] = [];
  const debtors: { name: string; amount: number }[] = [];

  for (const [name, balance] of Object.entries(netByMember)) {
    if (balance > 0) creditors.push({ name, amount: balance });
    else if (balance < 0) debtors.push({ name, amount: -balance });
  }

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const transferCents = Math.min(debtors[i].amount, creditors[j].amount);
    if (transferCents > 0) {
      transfers.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amountCents: transferCents,
      });
    }
    debtors[i].amount -= transferCents;
    creditors[j].amount -= transferCents;
    if (debtors[i].amount === 0) i += 1;
    if (creditors[j].amount === 0) j += 1;
  }

  return { netByMember, transfers };
}

export function exportExpensesToCsv(expenses: ExpenseItem[], currency: CurrencyCode): void {
  const header = ['Date', 'Title', 'Category', 'Payment Method', `Amount (${currency})`, 'Notes'];
  const rows = expenses.map((e) => [
    e.date,
    `"${e.title.replace(/"/g, '""')}"`,
    e.category,
    e.paymentMethod,
    (e.amountCents / 100).toFixed(2),
    `"${e.notes.replace(/"/g, '""')}"`,
  ]);
  const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `clearledger-expenses-${todayIsoDate()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
