import { useState } from 'react';
import { ArrowRight, Check, Receipt, Repeat, Users } from 'lucide-react';
import { formatCurrency, splitEvenlyInCents } from '../lib/ledgerMath';

interface LandingAuthViewProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

type PreviewMode = 'expenses' | 'splits' | 'subscriptions';

export function LandingAuthView({
  onSignIn,
  signingIn,
  authError,
}: LandingAuthViewProps) {
  const [previewMode, setPreviewMode] = useState<PreviewMode>('splits');
  const [billAmountInput, setBillAmountInput] = useState('126.00');
  const [peopleCount, setPeopleCount] = useState(3);

  const parsedCents = Math.max(
    100,
    Math.min(1000000, Math.round((Number(billAmountInput) || 0) * 100))
  );
  const sampleNames = ['You', 'Alex', 'Maya', 'Sam', 'Priya'].slice(0, peopleCount);
  const previewShares = splitEvenlyInCents(parsedCents, sampleNames);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            ClearLedger
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#expenses"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Expenses
            </a>
            <a
              href="#splits"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Bill Splitter
            </a>
            <a
              href="#subscriptions"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Subscriptions
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              {signingIn ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        <section className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-emerald-700">
              Personal Finance &amp; Group Accounting
            </p>
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] text-balance font-display">
              One calm ledger for daily spend, shared bills, and renewals.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Log everyday purchases in seconds, split group dinners and rent without spreadsheet math, and spot recurring subscriptions days before they charge your card.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
              >
                <span>{signingIn ? 'Connecting account...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500">
                Free personal workspace · Synced privately to your account
              </span>
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"
              >
                {authError}
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 grid grid-cols-3 gap-6">
              <div>
                <p className="text-xs text-slate-500">Precision</p>
                <p className="text-base font-semibold text-slate-900 font-mono mt-1">
                  Exact cents
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Settlements</p>
                <p className="text-base font-semibold text-slate-900 font-mono mt-1">
                  Auto-simplified
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Exports</p>
                <p className="text-base font-semibold text-slate-900 font-mono mt-1">
                  1-click CSV
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col">
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex-1 flex flex-col justify-between space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 font-display">
                    Interactive Ledger Preview
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Try the live bill splitter or inspect workspace views
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('splits')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      previewMode === 'splits'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Split Calculator
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('expenses')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      previewMode === 'expenses'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Daily Ledger
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('subscriptions')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      previewMode === 'subscriptions'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Renewals
                  </button>
                </div>
              </div>

              {previewMode === 'splits' && (
                <div className="space-y-5 flex-1 flex flex-col justify-between">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="preview-bill-amount"
                        className="block text-xs font-medium text-slate-600 mb-1.5"
                      >
                        Shared bill amount ($)
                      </label>
                      <input
                        id="preview-bill-amount"
                        type="number"
                        min="1"
                        step="0.01"
                        value={billAmountInput}
                        onChange={(e) => setBillAmountInput(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-600 mb-1.5">
                        People in group
                      </span>
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        {[2, 3, 4, 5].map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setPeopleCount(count)}
                            className={`flex-1 py-1.5 text-xs font-mono font-medium rounded-md transition-colors ${
                              peopleCount === count
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {count}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                    {sampleNames.map((name) => (
                      <div
                        key={name}
                        className="py-3 flex items-center justify-between text-sm"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-md bg-slate-100 text-slate-700 font-semibold text-xs flex items-center justify-center">
                            {name.slice(0, 1)}
                          </span>
                          <div>
                            <p className="font-medium text-slate-900">{name}</p>
                            <p className="text-xs text-slate-500">
                              {name === 'You' ? 'Paid upfront · Net owed to you' : 'Equal share owed'}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatCurrency(previewShares[name] ?? 0, 'USD')}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Penny-exact remainder allocation</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      Total {formatCurrency(parsedCents, 'USD')}
                    </span>
                  </div>
                </div>
              )}

              {previewMode === 'expenses' && (
                <div className="divide-y divide-slate-200 border-t border-b border-slate-200 flex-1">
                  {[
                    { title: 'Whole Foods Market', meta: 'Groceries · Card · Today', amount: 8460 },
                    { title: 'Metro Transit Pass', meta: 'Transport · Wallet · Dec 8', amount: 3400 },
                    { title: 'Bistro Marais Dinner', meta: 'Dining · Card · Dec 6', amount: 6250 },
                    { title: 'City Power & Fiber', meta: 'Utilities · Bank · Dec 4', amount: 11800 },
                  ].map((row) => (
                    <div key={row.title} className="py-3.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{row.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{row.meta}</p>
                      </div>
                      <span className="text-sm font-mono font-semibold text-slate-900">
                        {formatCurrency(row.amount, 'USD')}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {previewMode === 'subscriptions' && (
                <div className="divide-y divide-slate-200 border-t border-b border-slate-200 flex-1">
                  {[
                    { name: 'Cloud Drive 2TB', meta: 'Cloud · Monthly · Auto-renew', due: 'In 3 days', amount: 999, urgent: true },
                    { name: 'Streaming Cinema Plus', meta: 'Streaming · Monthly · Auto-renew', due: 'In 6 days', amount: 1599, urgent: true },
                    { name: 'Design & Notes Pro', meta: 'Software · Yearly · Auto-renew', due: 'Jan 2', amount: 9600, urgent: false },
                  ].map((sub) => (
                    <div key={sub.name} className="py-3.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{sub.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{sub.meta}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-mono font-semibold text-slate-900">
                          {formatCurrency(sub.amount, 'USD')}
                        </p>
                        <p
                          className={`text-xs mt-0.5 font-medium ${
                            sub.urgent ? 'text-amber-700' : 'text-slate-500'
                          }`}
                        >
                          {sub.due}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="bg-white border-t border-slate-200 py-14"
        >
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div id="expenses" className="space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <Receipt className="w-4 h-4" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 font-display">
                01. Everyday Expense Ledger
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Capture purchases by category and payment method, track against your monthly budget target, and export clean CSV sheets anytime.
              </p>
              <ul className="pt-1 space-y-1 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Filter by month, category, or merchant</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Live category distribution breakdown</span>
                </li>
              </ul>
            </div>

            <div id="splits" className="space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 font-display">
                02. Smart Group Bill Splitter
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Split trips, roommate rent, or shared dinners equally or by exact amounts. ClearLedger calculates minimal settlement transfers automatically.
              </p>
              <ul className="pt-1 space-y-1 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Integer-cent precision with zero penny drift</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>One-click settle up &amp; immutable settlement log</span>
                </li>
              </ul>
            </div>

            <div id="subscriptions" className="space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <Repeat className="w-4 h-4" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 font-display">
                03. Subscription Renewal Radar
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                See your true monthly and annualized recurring burn across weekly, monthly, and yearly plans—and pause or cancel unused tools before renewal.
              </p>
              <ul className="pt-1 space-y-1 text-xs text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>7-day upcoming renewal countdowns</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>One-click cycle advance when paid</span>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
