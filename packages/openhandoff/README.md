# OpenHandoff

A browser ledger for confirmed writes with uncertain outcomes. Import directly from the package directory or install the local package with `npm install ./packages/openhandoff`. There are no runtime dependencies.

```js
import { OperationLedger, createIndexedDbStorage } from "@socialbridge/openhandoff";
const ledger = new OperationLedger(createIndexedDbStorage("bookings"));
const op = await ledger.create({
  provider: "example-school", serviceId: "conversation-club",
  idempotencyKey: "one-stable-intent-id", request: { slot: "morning" }
});
// After the visitor reviews the request and explicitly agrees:
await ledger.confirm(op.id);
const claimed = await ledger.begin(op.id);
// Only this successful caller may dispatch claimed.request with claimed.idempotencyKey.
```

Reuse a stable, opaque key for each intent across tabs and sessions. Use a new key for a distinct intent. Store only non-sensitive information. Each IndexedDB transition validates the persisted state and event count, changes one record and resolves after commit. If the database cannot be opened or a transaction fails, stop. There is no automatic switch to a different database. Reconcile any records from older localStorage fallbacks with the provider before resuming.

Call `ready()` on startup and `refresh()` after another tab changes data. Synchronous getters are cached snapshots. Only a successful `begin()` authorizes dispatch. A rejected claim requires reviewing updated state. Independent devices, browser profiles, cleared storage and external side effects require provider-side idempotency.

Record a receipt with `markSucceeded`, or use `markUnknown` after loss of contact. On reload, establish that any previous adapter has stopped (for example via a Web Lock covering the whole adapter call) before using `recoverInterrupted` for an interrupted send or lookup. It returns the operation to unknown. Never infer absence from a timeout, missing local data or a pending provider write.

Use `startVerification`, followed by `verifyPresent`, `verifyAbsent` or `verificationUnavailable`. Evidence must identify the provider, service, idempotency key, ISO check time (`checkedAt`), kind and descriptive `evidence`. Use the ledger clock for the check time, between the latest event and now. Include `attempt` for the current attempt, mandatory for repeat absence or non-transmission evidence. If the evidence no longer holds, call `revokeRetry` to return to unknown. Receipts require a nonempty `reference`. The adapter must authenticate evidence and establish final absence before supplying it. After confirmed absence or proven non-transmission, collect fresh consent via `approveRetry` before calling `begin` again. `markFailed` is limited to pre-confirmation state.

The default memory adapter is ephemeral. Legacy load/save adapters serialize only within a single JavaScript realm and shared adapter instance. For custom multi-tab adapters, implement the AtomicStorage interface. Run the callback synchronously on the latest isolated row inside a write transaction, abort on exceptions, and atomically enforce unique IDs and provider scopes. Resolve after commit.

Run `node --test index.test.mjs` from this directory. The host project also runs Vitest coverage.

Confirmation temporarily stores an approved JSON snapshot of the request, provider, service, key and attempt. The atomic claim compares it with the current row even after a reload. A changed or legacy pending request without this snapshot requires review and fresh confirmation. The snapshot is removed on claim or revocation. Keep request data minimal and JSON-compatible. This consistency check cannot authenticate storage against an actor who can rewrite the entire record.
