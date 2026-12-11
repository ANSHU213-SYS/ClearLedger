import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { addDaysIsoDate, splitEvenlyInCents, todayIsoDate } from './ledgerMath';
import type {
  CurrencyCode,
  ExpenseCategory,
  PaymentMethod,
  SplitType,
  SubscriptionCadence,
  SubscriptionCategory,
  UserProfile,
} from '../types/ledger';
import { LIMITS } from '../types/ledger';

function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampCents(value: number, max: number = LIMITS.MAX_AMOUNT_CENTS): number {
  return Math.min(max, Math.max(1, Math.round(value)));
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const fallbackName = user.email ? user.email.split('@')[0] : 'Account Holder';
    const profile: UserProfile = {
      uid: user.uid,
      displayName: clampText(user.displayName || fallbackName || 'Account Holder', LIMITS.DISPLAY_NAME_MAX),
      email: clampText(user.email || 'user@example.com', LIMITS.EMAIL_MAX),
      currency: 'USD',
      monthlyBudgetCents: 250000,
      seededSample: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: {
    displayName: string;
    currency: CurrencyCode;
    monthlyBudgetCents: number;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: clampText(updates.displayName || 'Account Holder', LIMITS.DISPLAY_NAME_MAX),
      currency: updates.currency,
      monthlyBudgetCents: Math.min(
        LIMITS.MAX_BUDGET_CENTS,
        Math.max(0, Math.round(updates.monthlyBudgetCents))
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createExpense(
  uid: string,
  input: {
    title: string;
    amountCents: number;
    category: ExpenseCategory;
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }
): Promise<void> {
  const path = `users/${uid}/expenses`;
  try {
    await addDoc(collection(db, 'users', uid, 'expenses'), {
      ownerId: uid,
      title: clampText(input.title, LIMITS.EXPENSE_TITLE_MAX),
      amountCents: clampCents(input.amountCents),
      category: input.category,
      date: input.date,
      paymentMethod: input.paymentMethod,
      notes: clampText(input.notes, LIMITS.EXPENSE_NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpense(
  uid: string,
  expenseId: string,
  input: {
    title: string;
    amountCents: number;
    category: ExpenseCategory;
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
  }
): Promise<void> {
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'expenses', expenseId), {
      title: clampText(input.title, LIMITS.EXPENSE_TITLE_MAX),
      amountCents: clampCents(input.amountCents),
      category: input.category,
      date: input.date,
      paymentMethod: input.paymentMethod,
      notes: clampText(input.notes, LIMITS.EXPENSE_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpense(uid: string, expenseId: string): Promise<void> {
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSplitGroup(
  uid: string,
  input: { name: string; members: string[] }
): Promise<string> {
  const path = `users/${uid}/splitGroups`;
  const cleanMembers = input.members
    .map((m) => clampText(m, LIMITS.MEMBER_NAME_MAX))
    .filter((m) => m.length > 0)
    .slice(0, LIMITS.GROUP_MAX_MEMBERS);

  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'splitGroups'), {
      ownerId: uid,
      name: clampText(input.name, LIMITS.GROUP_NAME_MAX),
      members: cleanMembers,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSplitGroup(
  uid: string,
  groupId: string,
  input: { name: string; members: string[] }
): Promise<void> {
  const path = `users/${uid}/splitGroups/${groupId}`;
  const cleanMembers = input.members
    .map((m) => clampText(m, LIMITS.MEMBER_NAME_MAX))
    .filter((m) => m.length > 0)
    .slice(0, LIMITS.GROUP_MAX_MEMBERS);
  try {
    await updateDoc(doc(db, 'users', uid, 'splitGroups', groupId), {
      name: clampText(input.name, LIMITS.GROUP_NAME_MAX),
      members: cleanMembers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSplitGroup(uid: string, groupId: string): Promise<void> {
  const path = `users/${uid}/splitGroups/${groupId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'splitGroups', groupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSplitBill(
  uid: string,
  input: {
    groupId: string;
    title: string;
    totalCents: number;
    paidBy: string;
    splitType: SplitType;
    shares: Record<string, number>;
    date: string;
  }
): Promise<void> {
  const path = `users/${uid}/splitBills`;
  try {
    await addDoc(collection(db, 'users', uid, 'splitBills'), {
      ownerId: uid,
      groupId: input.groupId,
      title: clampText(input.title, LIMITS.BILL_TITLE_MAX),
      totalCents: clampCents(input.totalCents),
      paidBy: clampText(input.paidBy, LIMITS.MEMBER_NAME_MAX),
      splitType: input.splitType,
      shares: input.shares,
      date: input.date,
      isSettled: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markSplitBillSettled(uid: string, billId: string): Promise<void> {
  const path = `users/${uid}/splitBills/${billId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'splitBills', billId), {
      isSettled: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSplitBill(uid: string, billId: string): Promise<void> {
  const path = `users/${uid}/splitBills/${billId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'splitBills', billId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSubscription(
  uid: string,
  input: {
    name: string;
    amountCents: number;
    cadence: SubscriptionCadence;
    category: SubscriptionCategory;
    nextRenewalDate: string;
    autoRenew: boolean;
    notes: string;
  }
): Promise<void> {
  const path = `users/${uid}/subscriptions`;
  try {
    await addDoc(collection(db, 'users', uid, 'subscriptions'), {
      ownerId: uid,
      name: clampText(input.name, LIMITS.SUB_NAME_MAX),
      amountCents: clampCents(input.amountCents),
      cadence: input.cadence,
      category: input.category,
      nextRenewalDate: input.nextRenewalDate,
      status: 'active',
      autoRenew: input.autoRenew,
      notes: clampText(input.notes, LIMITS.SUB_NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubscription(
  uid: string,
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
): Promise<void> {
  const path = `users/${uid}/subscriptions/${subId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'subscriptions', subId), {
      name: clampText(input.name, LIMITS.SUB_NAME_MAX),
      amountCents: clampCents(input.amountCents),
      cadence: input.cadence,
      category: input.category,
      nextRenewalDate: input.nextRenewalDate,
      autoRenew: input.autoRenew,
      notes: clampText(input.notes, LIMITS.SUB_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setSubscriptionStatus(
  uid: string,
  subId: string,
  status: 'active' | 'paused' | 'cancelled',
  autoRenew: boolean
): Promise<void> {
  const path = `users/${uid}/subscriptions/${subId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'subscriptions', subId), {
      status,
      autoRenew: status === 'cancelled' ? false : autoRenew,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function advanceSubscriptionRenewal(
  uid: string,
  subId: string,
  nextRenewalDate: string
): Promise<void> {
  const path = `users/${uid}/subscriptions/${subId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'subscriptions', subId), {
      nextRenewalDate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubscription(uid: string, subId: string): Promise<void> {
  const path = `users/${uid}/subscriptions/${subId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'subscriptions', subId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedSampleLedger(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const today = todayIsoDate();

    const sampleExpenses = [
      {
        title: 'Whole Foods Market',
        amountCents: 8460,
        category: 'Groceries',
        date: today,
        paymentMethod: 'Card',
        notes: 'Weekly produce and pantry restock',
      },
      {
        title: 'Metro Transit Pass',
        amountCents: 3400,
        category: 'Transport',
        date: addDaysIsoDate(-2),
        paymentMethod: 'Wallet',
        notes: 'Commuter card auto-reload',
      },
      {
        title: 'Bistro Marais Dinner',
        amountCents: 6250,
        category: 'Dining',
        date: addDaysIsoDate(-4),
        paymentMethod: 'Card',
        notes: 'Thursday dinner with coworkers',
      },
      {
        title: 'City Power & Fiber',
        amountCents: 11800,
        category: 'Utilities',
        date: addDaysIsoDate(-6),
        paymentMethod: 'Bank',
        notes: 'Monthly electric and internet bill',
      },
    ];

    for (const exp of sampleExpenses) {
      const expRef = doc(collection(db, 'users', uid, 'expenses'));
      batch.set(expRef, {
        ownerId: uid,
        ...exp,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const groupRef = doc(collection(db, 'users', uid, 'splitGroups'));
    const members = ['You', 'Alex', 'Maya'];
    batch.set(groupRef, {
      ownerId: uid,
      name: 'Apartment & Weekend Splits',
      members,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const bill1Ref = doc(collection(db, 'users', uid, 'splitBills'));
    batch.set(bill1Ref, {
      ownerId: uid,
      groupId: groupRef.id,
      title: 'Shared Household Groceries',
      totalCents: 12600,
      paidBy: 'You',
      splitType: 'equal',
      shares: splitEvenlyInCents(12600, members),
      date: addDaysIsoDate(-3),
      isSettled: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const bill2Ref = doc(collection(db, 'users', uid, 'splitBills'));
    batch.set(bill2Ref, {
      ownerId: uid,
      groupId: groupRef.id,
      title: 'Friday Pizza & Drinks',
      totalCents: 5400,
      paidBy: 'Alex',
      splitType: 'equal',
      shares: splitEvenlyInCents(5400, members),
      date: addDaysIsoDate(-1),
      isSettled: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const sampleSubs = [
      {
        name: 'Cloud Drive 2TB',
        amountCents: 999,
        cadence: 'monthly',
        category: 'Cloud',
        nextRenewalDate: addDaysIsoDate(3),
        status: 'active',
        autoRenew: true,
        notes: 'Family photo backup plan',
      },
      {
        name: 'Streaming Cinema Plus',
        amountCents: 1599,
        cadence: 'monthly',
        category: 'Streaming',
        nextRenewalDate: addDaysIsoDate(6),
        status: 'active',
        autoRenew: true,
        notes: '4K plan — review before next cycle',
      },
      {
        name: 'Design & Notes Pro',
        amountCents: 9600,
        cadence: 'yearly',
        category: 'Software',
        nextRenewalDate: addDaysIsoDate(22),
        status: 'active',
        autoRenew: true,
        notes: 'Annual workspace license',
      },
    ];

    for (const sub of sampleSubs) {
      const subRef = doc(collection(db, 'users', uid, 'subscriptions'));
      batch.set(subRef, {
        ownerId: uid,
        ...sub,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'users', uid), {
      seededSample: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
