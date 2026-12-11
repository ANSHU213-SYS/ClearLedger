export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD' | 'JPY';

export const CURRENCY_OPTIONS: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: 'USD', label: 'USD ($)', symbol: '$' },
  { code: 'EUR', label: 'EUR (€)', symbol: '€' },
  { code: 'GBP', label: 'GBP (£)', symbol: '£' },
  { code: 'INR', label: 'INR (₹)', symbol: '₹' },
  { code: 'CAD', label: 'CAD (C$)', symbol: 'C$' },
  { code: 'AUD', label: 'AUD (A$)', symbol: 'A$' },
  { code: 'JPY', label: 'JPY (¥)', symbol: '¥' },
];

export const EXPENSE_CATEGORIES = [
  'Groceries',
  'Dining',
  'Transport',
  'Housing',
  'Utilities',
  'Entertainment',
  'Shopping',
  'Health',
  'Travel',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const PAYMENT_METHODS = ['Card', 'Cash', 'Bank', 'Wallet'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const SPLIT_TYPES = ['equal', 'exact', 'settlement'] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

export const SUBSCRIPTION_CADENCES = ['weekly', 'monthly', 'yearly'] as const;
export type SubscriptionCadence = (typeof SUBSCRIPTION_CADENCES)[number];

export const SUBSCRIPTION_CATEGORIES = [
  'Streaming',
  'Software',
  'Cloud',
  'Fitness',
  'News',
  'Utilities',
  'Other',
] as const;
export type SubscriptionCategory = (typeof SUBSCRIPTION_CATEGORIES)[number];

export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

// Validation boundaries synced verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  DISPLAY_NAME_MAX: 80,
  EMAIL_MAX: 160,
  EXPENSE_TITLE_MAX: 100,
  EXPENSE_NOTES_MAX: 300,
  GROUP_NAME_MAX: 80,
  GROUP_MIN_MEMBERS: 2,
  GROUP_MAX_MEMBERS: 12,
  MEMBER_NAME_MAX: 40,
  BILL_TITLE_MAX: 100,
  SUB_NAME_MAX: 80,
  SUB_NOTES_MAX: 200,
  MAX_AMOUNT_CENTS: 100_000_000,
  MAX_BUDGET_CENTS: 1_000_000_000,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  currency: CurrencyCode;
  monthlyBudgetCents: number;
  seededSample: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseItem {
  id: string;
  ownerId: string;
  title: string;
  amountCents: number;
  category: ExpenseCategory;
  date: string;
  paymentMethod: PaymentMethod;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SplitGroup {
  id: string;
  ownerId: string;
  name: string;
  members: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SplitBill {
  id: string;
  ownerId: string;
  groupId: string;
  title: string;
  totalCents: number;
  paidBy: string;
  splitType: SplitType;
  shares: Record<string, number>;
  date: string;
  isSettled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionItem {
  id: string;
  ownerId: string;
  name: string;
  amountCents: number;
  cadence: SubscriptionCadence;
  category: SubscriptionCategory;
  nextRenewalDate: string;
  status: SubscriptionStatus;
  autoRenew: boolean;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WorkspaceTab = 'overview' | 'expenses' | 'splits' | 'subscriptions';
