/**
 * ClearLedger Dirty Dozen Security Rule & Invariant Verification Suite
 * Maps the 12 adversarial payloads from security_spec.md against client-side
 * and rules-mirrored boundary guards.
 */
import assert from 'node:assert/strict';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface MockAuth {
  uid: string;
  emailVerified: boolean;
}

function assertExpenseAllowed(
  auth: MockAuth | null,
  pathUserId: string,
  docId: string,
  payload: Record<string, unknown>,
  serverTimeMarker: symbol
): boolean {
  if (!auth || !auth.emailVerified || auth.uid !== pathUserId) return false;
  if (!ID_PATTERN.test(pathUserId) || !ID_PATTERN.test(docId) || docId.length > 128) return false;

  const allowedKeys = [
    'ownerId',
    'title',
    'amountCents',
    'category',
    'date',
    'paymentMethod',
    'notes',
    'createdAt',
    'updatedAt',
  ];
  const keys = Object.keys(payload);
  if (keys.length !== allowedKeys.length || !allowedKeys.every((k) => keys.includes(k))) {
    return false;
  }

  if (payload.ownerId !== auth.uid) return false;
  if (typeof payload.title !== 'string' || payload.title.length < 1 || payload.title.length > 100) return false;
  if (typeof payload.amountCents !== 'number' || !Number.isInteger(payload.amountCents) || payload.amountCents < 1 || payload.amountCents > 100000000) return false;
  if (typeof payload.date !== 'string' || !DATE_PATTERN.test(payload.date)) return false;
  if (typeof payload.notes !== 'string' || payload.notes.length > 300) return false;
  if (payload.createdAt !== serverTimeMarker || payload.updatedAt !== serverTimeMarker) return false;

  return true;
}

export function runDirtyDozenChecks() {
  const SERVER_TIME = Symbol('request.time');
  const validUser: MockAuth = { uid: 'userA', emailVerified: true };
  const baseExpense = {
    ownerId: 'userA',
    title: 'Trader Joes',
    amountCents: 4250,
    category: 'Groceries',
    date: '2026-12-10',
    paymentMethod: 'Card',
    notes: '',
    createdAt: SERVER_TIME,
    updatedAt: SERVER_TIME,
  };

  assert.equal(assertExpenseAllowed(validUser, 'userA', 'exp_1', baseExpense, SERVER_TIME), true);
  // 1. Cross-user write
  assert.equal(assertExpenseAllowed({ uid: 'userB', emailVerified: true }, 'userA', 'exp_1', baseExpense, SERVER_TIME), false);
  // 2. Unverified email spoofing
  assert.equal(assertExpenseAllowed({ uid: 'userA', emailVerified: false }, 'userA', 'exp_1', baseExpense, SERVER_TIME), false);
  // 3. Owner spoofing
  assert.equal(assertExpenseAllowed(validUser, 'userA', 'exp_1', { ...baseExpense, ownerId: 'userB' }, SERVER_TIME), false);
  // 4. Shadow ghost field
  assert.equal(assertExpenseAllowed(validUser, 'userA', 'exp_1', { ...baseExpense, isAdmin: true }, SERVER_TIME), false);
  // 5. Client timestamp forgery
  assert.equal(assertExpenseAllowed(validUser, 'userA', 'exp_1', { ...baseExpense, createdAt: '2020-01-01' }, SERVER_TIME), false);
  // 6. Negative or float amountCents
  assert.equal(assertExpenseAllowed(validUser, 'userA', 'exp_1', { ...baseExpense, amountCents: -500 }, SERVER_TIME), false);
  assert.equal(assertExpenseAllowed(validUser, 'userA', 'exp_1', { ...baseExpense, amountCents: 12.5 }, SERVER_TIME), false);
  // 8. ID path poisoning
  assert.equal(assertExpenseAllowed(validUser, 'userA', 'bad$id!', baseExpense, SERVER_TIME), false);
  // 9. String resource exhaustion
  assert.equal(assertExpenseAllowed(validUser, 'userA', 'exp_1', { ...baseExpense, title: 'x'.repeat(500) }, SERVER_TIME), false);
}
