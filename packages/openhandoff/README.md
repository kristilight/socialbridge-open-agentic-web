# OpenHandoff

A dependency-free ESM ledger for user-approved writes. It separates permission to send from evidence that a provider accepted a request. Bring your own UI, transport and trusted verifier. The library never contacts a provider.

## Install from a local archive

With Node.js 22 and npm 10, run the first command in the repository root. Copy the resulting archive into your own project and run the next two commands there.

```sh
npm pack --workspace @socialbridge/openhandoff --ignore-scripts
# In the consuming project
npm install --ignore-scripts ./socialbridge-openhandoff-0.1.0.tgz
node node_modules/@socialbridge/openhandoff/example.mjs
```

The [example](example.mjs) simulates two competing submissions, a lost response and a reload. Expect `succeeded` with one claim, one send and one accepted record. It uses a shared in-memory test store. The browser integration below uses IndexedDB. Use a modern browser with structuredClone and IndexedDB, and an ESM bundler or import map for the package name. There is no CommonJS entry. The package is [MIT licensed](LICENSE) and marked private to prevent accidental registry publication.

## Public API

Import from `@socialbridge/openhandoff`. The [declarations](index.d.mts) describe the method signatures and the types `CreateOperation`, `Operation`, `OperationState`, `Proof` and `AtomicStorage`.

| Export | Responsibility |
| --- | --- |
| `OperationLedger` | Prepare, confirm, claim and reconcile operations. Methods return promises except `get`, `all` and `safeToRetry`. |
| `createIndexedDbStorage(name?, storeName?)` | Coordinate tabs on the same origin. Give each application a stable, dedicated database name. The default remains `socialbridge-openhandoff` with store `operations` for existing users. |
| `HandoffError` | Inspect `code` for rejected transitions, invalid evidence or stale state. Storage errors can also propagate. On failure stop dispatch and refresh before deciding what to do. |

```js
import { OperationLedger, createIndexedDbStorage } from "@socialbridge/openhandoff";
const ledger = new OperationLedger(createIndexedDbStorage("bookings"));
await ledger.ready();
const op = await ledger.create({
  provider: "example-school", serviceId: "conversation-club",
  idempotencyKey: "one-stable-intent-id", request: { slot: "morning" }
});
// After the visitor reviews the request and explicitly agrees:
await ledger.confirm(op.id);
const claimed = await ledger.begin(op.id);
// Only this successful caller may dispatch claimed.request with claimed.idempotencyKey.
```

The example shows the first attempt for a fictional intent. If `create()` returns an existing operation, inspect its state and approval history before proceeding. Reusing the same provider and key with a different service, request or replacement source raises `IDEMPOTENCY_CONFLICT`.

## Storage and consent

Reuse a stable, opaque key for each intent across tabs and sessions. Use a new key for a distinct intent. Store only non-sensitive information. Each IndexedDB transition validates the persisted state and event count, changes one record and resolves after commit. If the database cannot be opened or a transaction fails, stop. There is no automatic switch to a different database. Reconcile any records from older localStorage fallbacks with the provider before resuming.

Call `ready()` on startup and `refresh()` after another tab changes data. Synchronous getters are cached snapshots. Only a successful `begin()` authorizes dispatch. A rejected claim requires reviewing updated state. Independent devices, browser profiles, cleared storage and external side effects require provider-side idempotency.

## Recovery

Before showing a retry button, distinguish what the application observed from what the provider proved.

| Evidence | Safe next action |
| --- | --- |
| Matching acceptance receipt | Resolve the original operation. Send nothing further. |
| Timeout, missing journal, unreadable storage or an inconclusive lookup | Preserve the identifiers and block both retry and replacement. Seek authoritative verification. |
| Proven non-transmission or verified absence for the exact request | Revalidate the evidence and collect fresh consent before a same-key retry. |

A provider change requires a separate operation and approval. See [replacement constraints](#restoring-a-journal-and-changing-providers) before implementing that path. Browser coordination alone cannot guarantee exactly-once delivery across providers.

Keep network calls outside the storage transaction. Count claims, dispatches and accepted records separately. If the adapter proves that nothing was sent, use `markNotStarted` with a `not_sent` proof. The built-in replacement path accepts only proven non-transmission. Verified absence permits a same-key retry.

Record a receipt with `markSucceeded`, or use `markUnknown` after loss of contact. On reload, establish that any previous adapter has stopped (for example via a Web Lock covering the whole adapter call) before using `recoverInterrupted` for an interrupted send or lookup. It returns the operation to unknown. Never infer absence from a timeout, missing local data or a pending provider write.

Use `startVerification`, followed by `verifyPresent`, `verifyAbsent` or `verificationUnavailable`. Evidence must identify the provider, service, idempotency key, ISO check time (`checkedAt`), kind and descriptive `evidence`. Use the ledger clock for the check time, between the latest event and now. Include `attempt` for the current attempt, mandatory for repeat absence or non-transmission evidence. If the evidence no longer holds, call `revokeRetry` to return to unknown. Receipts require a nonempty `reference`. The adapter must authenticate evidence and establish final absence before supplying it. After confirmed absence or proven non-transmission, collect fresh consent via `approveRetry` before calling `begin` again. `markFailed` is limited to the awaiting_confirmation state before the first claim.

The default memory adapter is ephemeral. Legacy load/save adapters serialize only within a single JavaScript realm and shared adapter instance. For custom multi-tab adapters, implement the AtomicStorage interface. Run the callback synchronously on the latest isolated row inside a write transaction, abort on exceptions, and atomically enforce unique IDs and provider scopes. Resolve after commit.

Confirmation temporarily stores an approved JSON snapshot of the request, provider, service, key and attempt. The atomic claim compares it with the current row even after a reload. A changed or legacy pending request without this snapshot requires review and fresh confirmation. The snapshot is removed on claim or revocation. Keep request data minimal and JSON-compatible. This consistency check cannot authenticate storage against an actor who can rewrite the entire record.

## Adapter integration

The operation ID identifies a row. The provider plus key identifies an intent. If no key is supplied, creation generates one. Repeating creation without preserving the original key can produce another intent. Persist the original identifiers and keep request serialization stable. The conflict check compares JSON strings, so even changed property order can matter.

A confirmation event leaves the state unchanged until `begin` succeeds. Count the resulting attempt separately from transport dispatch and provider acceptance. A preflight failure can consume an attempt without sending. `safeToRetry` checks ledger evidence. Revalidate it against the adapter before collecting a new approval. Closing a dialog is an application decision and does not automatically call `markFailed`.

## Cancellation and retention

Before dispatch, use `markFailed(id, "Cancelled")` while the operation is still
`awaiting_confirmation`. If a competing claim won, stop and inspect the latest
state. Aborting a connection cannot undo a provider write. After interruption,
use `recoverInterrupted(id)` for a stopped worker and verify the outcome before
considering another attempt.

The host controls retention. Keep unresolved records and the original intent
keys available for reconciliation. The ledger has no automatic expiry. Before
retiring a database, reconcile open operations and preserve any identifiers
needed for provider-side deduplication. Never use a cleared store as evidence
that a write failed.

## Migration to the workspace

Replace relative source imports with `@socialbridge/openhandoff`. Keep the same
database name, store and intent keys. The IndexedDB version remains 2. If an
older journal fails the stricter scope checks, reconcile it before resuming.

## Checks

From a source checkout, run `node --test index.test.mjs` in the package directory. From the repository root after installing development dependencies, run `npm run check:openhandoff` to test the ledger, pack and install an archive offline, repeat the ledger suite against the installed package, run the external example and check TypeScript resolution.

## Restoring a journal and changing providers

Each refresh replaces the cached snapshot. A damaged or duplicate provider/key scope invalidates the load. The built-in adapters also scan scopes on creation to avoid duplicating a hidden operation. Budget for a linear scan of a small local journal. Custom adapters must enforce the same checks. Inconsistent event sequences, attempt counts and unsubstantiated success receipts invalidate the snapshot. Handle a rejected read as an unknown outcome. Retry evidence is revalidated separately before approval and claim.

For a separately authorized replacement after proven non-transmission, set `metadata.replacementFor` to the original ID on the new operation and call `begin(newId, reviewedOriginal)`. The original must still match the reviewed snapshot. The transaction retires it in terminal state `failed` with a `superseded` event pointing to the replacement. For an approved retry of that replacement, pass the retired source as the second argument.

Replacement approvals bind the source ID. If this link changes or disappears after consent, stop and reconcile the original operation before requesting fresh consent. Pending replacement approvals saved by older versions require a new review. Ordinary approvals keep their existing format.

Custom transactional adapters must declare `atomicReplacement: true`, read both rows under the same lock using `selector.sourceId`, pass the mutable source as the second callback argument, and commit both rows together or roll back both on any error. Missing support blocks replacement. Devices with separate stores need a shared authority for claims. Integrators must coordinate idempotency across providers and devices.
