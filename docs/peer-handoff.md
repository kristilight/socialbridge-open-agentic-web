# Local partner handoff

**Recovering an interrupted run?** Keep the original browser profile, origin and partner process. Read the [saved operation](runtime-check.md#reading-a-recovery-receipt) before doing anything else. Restarting the process loses its in-memory receipt. An empty store cannot establish absence. The fresh-profile instructions below start a new exercise.

Follow the [Qwen setup](local-model.md) and run `npm run dev:local`. Open http://127.0.0.1:5173 in a fresh Chrome profile. Use fictional data only. Keep the same tab and profile for recovery.

1. Select the Northstar example and send the draft. Allow the schedule lookup once. The model calls `language_programs` and reads the fictional NS-ENG-01 schedule at 18:30.
2. Review the separate write request. Escape cancels it. Reopen and approve it to create one demo record. Northstar drops the connection after accepting the record.
3. Reload. The operation remains unresolved. Ask the assistant to use `website_get_handoff_status` to read the saved status. A missing reply does not authorize another submission.
4. Approve a receipt check. If unavailable, check again later. A matching receipt resolves the original operation. Ask the assistant for the status again.
5. Try Open Routes in a fresh profile. Decline the `backup_courses` request to prevent contact. In a separate run allow it, review OR-ENG-01 at 17:00 and approve an immediate demo receipt.

The two sites independently serve their manifests and graphs on loopback ports 4174 and 4176. The browser executes the graphs with the same local Qwen model. The partner services share a Node process. The review flow sends a claim to `/demo/claim` or a separately approved verification to `/demo/check`. Both use POST. A check cannot create a record. Each request carries an operation ID, idempotency key, fixture code and session time. The model has no write tool.

The browser ledger persists across reloads. Partner receipts live in memory. Restarting a partner can make verification impossible. Missing evidence leaves the operation unresolved. Clearing browser data loses local protection. This exercise cannot guarantee exactly-once processing at an external provider.

## Trace a partner decision

[proposal](../src/lib/peer-handoff.ts) accepts a successful completed remote call only when the network, host, artifact URLs and preview identify one of the two fixed sessions. Model prose cannot choose a new origin or session. In [App](../src/App.tsx), `approvePeer` checks the current suggestion or reviewed unknown operation, conflicting records and policy while holding the operation lock. A stale local intent marker can block another claim.

The transport rechecks its binding and policy immediately before the POST. Only Vite local-ai development on the allowed numeric loopback origins (5173 or test port 5196) can use it. It requires the first attempt, matching session and operation state, UUIDs, omitted credentials, rejected redirects and a six-second request deadline. [Receipt fixtures](../scripts/demo-receipts.mjs) run behind the [peer servers](../scripts/peer-sites.mjs).

A successful HTTP response alone is insufficient. `verifyReceipt` checks the original operation, key, service, session, derived reference, one attempt, one acceptance and an acceptance time between dispatch and now. A missing or mismatched receipt leaves the claim unresolved. This transport has no verified-absence transition. Use the [browser fixture](architecture.md#from-confirmation-to-recovery) for a same-key retry exercise.

## Interpreting model output

Read the condition on the individual operation, even when two rows both say retryable. In the [local regression](plans/2026-12-31-retry-guidance.md), a free-form answer added “RetryCondition: None” to a blocked result. That field was absent in the tool receipt. Treat extra fields as a reporting error. A model cannot authorize a retry or recipient change.

## Reproduce the evidence

Stop your local demo before running `npm run test:model:handoff`. The test starts its own services and Chrome, uses synthetic prompts and automates human choices. It interrupts the first receipt check in the browser. Northstar itself drops the original write response.

Set a fresh private `SB_DEMO_DIR` before each run to keep traces separate. Inspect that directory (default `coverage/model/`) for the JSON traces and PNGs named after each network and decision. Compare model spans, tool results, requests, receipt counts and ledger states. Expect one claim per approved write, zero peer requests on refusal and a single successful read at Northstar after the interrupted check. Keep these local artifacts out of Git.

The genuine trace check also compares the raw model call and final completion to the actual tool receipt and visible answer. Each status read asks the same question, requesting a JSON object with state, attempts, retryDisposition and only the condition actually present on the operation. The question contains no expected proof, decision or recipient. The [trace assertions](../scripts/genuine-trace.mjs) compare exact fields in JSON or equivalent labelled lines. Duplicate fields, invented conditions and additional advice fail. The browser receipt and ledger remain authoritative even when a model formats its answer incorrectly. Use [the recovery table](runtime-check.md#reading-a-recovery-receipt) to interpret the result. The full command runs three peer cases (`language_programs-allow`, `backup_courses-decline`, `backup_courses-allow`) and two browser fixtures. The browser fixtures use no provider HTTP requests.

| HANDOFF_CASE | Before the status read | Required result |
| --- | --- | --- |
| `local-not-sent` | Preflight prevented transmission after one ledger claim. | The model reports blocked and copies alternativeCondition. The ledger stays unchanged, with zero adapter entries and no provider receipt. The separate browser suite checks cancellation and approval of the new recipient. |
| `local-absence` | A lost response leaves the first attempt unknown. Temporarily missing evidence keeps it unknown. | After explicit absence, the model reports requires_confirmation and copies retryCondition. Dismissal leaves one attempt. Reapproval uses the original key, yielding two adapter entries and one accepted record. The final status blocks retry. |

To isolate a case in PowerShell, set `$env:HANDOFF_CASE = "local-not-sent"` before the command and clear it with `$env:HANDOFF_CASE = $null` before a full run. Use fresh private output directories. A focused pass covers only the named case.

Run `npm run test:model:handoff:faults` to exercise a real model against controlled policy denial, revocation during consent, unavailable manifest and malformed manifest. The test observes the permitted and denied browser requests and checks the raw model response without sending a booking. Policy denial and revocation must produce zero partner requests. For an outage or malformed manifest, only the authorized manifest GET should occur. A blocked lookup leaves the schedule unknown. Inspect the wording separately because a failed lookup cannot establish that the group is closed or unavailable.

The browser action reads a fresh local ledger under the shared operation lock. An unavailable or malformed store, or lost evidence for a recorded retryable operation, returns an unresolved status error instead of an empty successful result. The returned `retryDisposition` distinguishes blocked operations from those that require a fresh human decision. The model receives no idempotency key. A local status read does not perform network verification at a provider or approve an operation.
