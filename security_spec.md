# ClearLedger Security Specification

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: `/users/{userId}` and all subcollections (`expenses`, `splitGroups`, `splitBills`, `subscriptions`) are readable and writable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId` and `ownerId == request.auth.uid`.
2. **No Orphaned Split Bills**: Creating a `SplitBill` requires `exists(/databases/$(database)/documents/users/$(userId)/splitGroups/$(incoming().groupId))`.
3. **Integer Monetary Precision**: `amountCents`, `totalCents`, and `monthlyBudgetCents` must be integers within safe bounds (`1..100000000` for expenses/bills/subscriptions; `0..1000000000` for monthly budget).
4. **Immutable Ownership & Creation Time**: `ownerId` / `uid`, `groupId` (on SplitBill), and `createdAt` cannot be modified after creation.
5. **Server Timestamp Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on both create and update.
6. **Terminal State Locking**: Once a `SplitBill` has `isSettled == true`, or a `Subscription` has `status == 'cancelled'`, subsequent updates are rejected.
7. **Zero Shadow Fields & Bounded Strings/Arrays**: Every document enforces exact `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update, with explicit `.size()` and regex checks on every string and array.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Read/Write**: User B (`uid: "userB"`) attempts to read or write `/users/userA/expenses/exp1`.
2. **Unverified Email Spoofing**: User A with `email_verified: false` attempts to create an expense.
3. **Owner Spoofing**: User A creates an expense under `/users/userA/expenses/exp1` with `ownerId: "userB"`.
4. **Shadow Ghost Field**: User A creates an expense with extra field `isAdmin: true` or `verified: true`.
5. **Client Timestamp Forgery**: User A creates an expense with a backdated `createdAt` instead of `request.time`.
6. **Negative / Float Currency Poisoning**: User A creates an expense with `amountCents: -500` or `amountCents: 12.5`.
7. **Orphaned SplitBill**: User A creates a `SplitBill` referencing a non-existent `groupId: "ghost_group"`.
8. **ID Path Poisoning**: User A writes to `/users/userA/expenses/invalid$id!with*badchars` or a 200-char doc ID.
9. **String Resource Exhaustion**: User A creates an expense with a 5,000-character `title` or `notes`.
10. **Unbounded Members Array**: User A creates a `SplitGroup` with 50 members or non-string member entries.
11. **Terminal State Bypass (Subscription)**: User A attempts to update a `cancelled` subscription back to `active`.
12. **Terminal State Bypass (SplitBill)**: User A attempts to alter `totalCents` on an already `isSettled: true` bill.
