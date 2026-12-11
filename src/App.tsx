import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  LogOut,
  Plus,
  Receipt,
  Repeat,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpensesView } from './components/ExpensesView';
import { LandingAuthView } from './components/LandingAuthView';
import { OverviewView } from './components/OverviewView';
import { SettingsModal } from './components/SettingsModal';
import { SplitBillsView } from './components/SplitBillsView';
import { SubscriptionsView } from './components/SubscriptionsView';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  advanceSubscriptionRenewal,
  createExpense,
  createSplitBill,
  createSplitGroup,
  createSubscription,
  deleteExpense,
  deleteSplitBill,
  deleteSplitGroup,
  deleteSubscription,
  ensureUserProfile,
  markSplitBillSettled,
  seedSampleLedger,
  setSubscriptionStatus,
  updateExpense,
  updateSubscription,
  updateUserPreferences,
} from './lib/firestoreService';
import type {
  ExpenseItem,
  SplitBill,
  SplitGroup,
  SubscriptionItem,
  UserProfile,
  WorkspaceTab,
} from './types/ledger';

const NAV_ITEMS: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'splits', label: 'Split Bills', icon: Users },
  { id: 'subscriptions', label: 'Subscriptions', icon: Repeat },
];

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [groups, setGroups] = useState<SplitGroup[]>([]);
  const [bills, setBills] = useState<SplitBill[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  if (asyncError) {
    throw asyncError;
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setExpenses([]);
        setGroups([]);
        setBills([]);
        setSubscriptions([]);
        setDataLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid || !user) return;
    let active = true;
    setDataLoading(true);

    void ensureUserProfile(user)
      .then((initialProfile) => {
        if (active) setProfile(initialProfile);
      })
      .catch((err) => {
        if (active) setAsyncError(err instanceof Error ? err : new Error(String(err)));
      });

    const profilePath = `users/${uid}`;
    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, profilePath);
        } catch (wrapped) {
          setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const expensesPath = `users/${uid}/expenses`;
    const expensesQuery = query(
      collection(db, 'users', uid, 'expenses'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubExpenses = onSnapshot(
      expensesQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ExpenseItem, 'id'>),
          }))
          .sort((a, b) => b.date.localeCompare(a.date));
        setExpenses(list);
        setDataLoading(false);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, expensesPath);
        } catch (wrapped) {
          setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const groupsPath = `users/${uid}/splitGroups`;
    const groupsQuery = query(
      collection(db, 'users', uid, 'splitGroups'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubGroups = onSnapshot(
      groupsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SplitGroup, 'id'>),
        }));
        setGroups(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, groupsPath);
        } catch (wrapped) {
          setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const billsPath = `users/${uid}/splitBills`;
    const billsQuery = query(
      collection(db, 'users', uid, 'splitBills'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubBills = onSnapshot(
      billsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SplitBill, 'id'>),
          }))
          .sort((a, b) => b.date.localeCompare(a.date));
        setBills(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, billsPath);
        } catch (wrapped) {
          setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const subsPath = `users/${uid}/subscriptions`;
    const subsQuery = query(
      collection(db, 'users', uid, 'subscriptions'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubSubs = onSnapshot(
      subsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SubscriptionItem, 'id'>),
        }));
        setSubscriptions(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, subsPath);
        } catch (wrapped) {
          setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => {
      active = false;
      unsubProfile();
      unsubExpenses();
      unsubGroups();
      unsubBills();
      unsubSubs();
    };
  }, [authReady, uid, user]);

  async function handleSignIn() {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleSeedSample() {
    if (!uid || profile?.seededSample) return;
    setSeeding(true);
    try {
      await seedSampleLedger(uid);
    } finally {
      setSeeding(false);
    }
  }

  function handleQuickAddExpense() {
    setActiveTab('expenses');
    setAddExpenseOpen(true);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="h-5 w-32 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-48 bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user || !uid) {
    return (
      <LandingAuthView
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  const currency = profile?.currency ?? 'USD';
  const monthlyBudgetCents = profile?.monthlyBudgetCents ?? 250000;
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="px-6 py-5 border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            ClearLedger
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Workspace sections">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="px-2">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {profile?.displayName ?? user.displayName ?? 'Account Holder'}
            </p>
            <p className="text-xs text-slate-500 truncate font-mono">
              {currency} · {user.email}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Preferences
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              title="Sign out"
              className="p-2 text-slate-600 bg-slate-100 rounded-lg hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 lg:pl-60 flex flex-col min-w-0 pb-16 lg:pb-0">
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="lg:hidden font-bold text-slate-900 font-display whitespace-nowrap">
                ClearLedger
              </span>
              <span className="hidden lg:inline text-slate-500 whitespace-nowrap">
                ClearLedger
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate font-display">
                {activeNav.label}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="lg:hidden p-2 text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
                aria-label="Preferences"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="lg:hidden p-2 text-slate-600 border border-slate-200 rounded-lg hover:bg-red-50 hover:text-red-600"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleQuickAddExpense}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Expense</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {dataLoading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((slot) => (
                  <div
                    key={slot}
                    className="h-28 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                  >
                    <div className="h-3 w-24 bg-slate-200 rounded animate-pulse" />
                    <div className="h-7 w-32 bg-slate-100 rounded animate-pulse" />
                  </div>
                ))}
              </div>
              <div className="h-64 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="h-4 w-40 bg-slate-200 rounded animate-pulse" />
                <div className="h-10 w-full bg-slate-100 rounded animate-pulse" />
                <div className="h-10 w-full bg-slate-100 rounded animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  currency={currency}
                  monthlyBudgetCents={monthlyBudgetCents}
                  expenses={expenses}
                  groups={groups}
                  bills={bills}
                  subscriptions={subscriptions}
                  seededSample={profile?.seededSample ?? false}
                  seeding={seeding}
                  onSeedSample={handleSeedSample}
                  onNavigate={setActiveTab}
                  onOpenAddExpense={handleQuickAddExpense}
                />
              )}

              {activeTab === 'expenses' && (
                <ExpensesView
                  currency={currency}
                  expenses={expenses}
                  onCreateExpense={(input) => createExpense(uid, input)}
                  onUpdateExpense={(expenseId, input) =>
                    updateExpense(uid, expenseId, input)
                  }
                  onDeleteExpense={(expenseId) => deleteExpense(uid, expenseId)}
                  externalModalOpen={addExpenseOpen}
                  onCloseExternalModal={() => setAddExpenseOpen(false)}
                  onOpenExternalModal={() => setAddExpenseOpen(true)}
                />
              )}

              {activeTab === 'splits' && (
                <SplitBillsView
                  currency={currency}
                  groups={groups}
                  bills={bills}
                  onCreateGroup={(input) => createSplitGroup(uid, input)}
                  onDeleteGroup={(groupId) => deleteSplitGroup(uid, groupId)}
                  onCreateBill={(input) => createSplitBill(uid, input)}
                  onMarkBillSettled={(billId) => markSplitBillSettled(uid, billId)}
                  onDeleteBill={(billId) => deleteSplitBill(uid, billId)}
                />
              )}

              {activeTab === 'subscriptions' && (
                <SubscriptionsView
                  currency={currency}
                  subscriptions={subscriptions}
                  onCreateSubscription={(input) => createSubscription(uid, input)}
                  onUpdateSubscription={(subId, input) =>
                    updateSubscription(uid, subId, input)
                  }
                  onSetStatus={(subId, status, autoRenew) =>
                    setSubscriptionStatus(uid, subId, status, autoRenew)
                  }
                  onAdvanceRenewal={(subId, nextDate) =>
                    advanceSubscriptionRenewal(uid, subId, nextDate)
                  }
                  onDeleteSubscription={(subId) => deleteSubscription(uid, subId)}
                />
              )}
            </>
          )}
        </main>
      </div>

      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-4 h-14"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {settingsOpen && profile && (
        <SettingsModal
          profile={profile}
          onClose={() => setSettingsOpen(false)}
          onSave={(updates) => updateUserPreferences(uid, updates)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
