# Social Helper recovery instructions

Status — completed

Updated — 2026-12-31

Keep the [status action](../../src/App.tsx) decision fields and ledger transitions intact. Distinguish two retryable states in the configured graph and in model answers.

- [x] Compare the graph, receipt fields and browser decisions.
- [x] Correct the rule and check the published graph configuration.
- [x] Remove generic condition examples from the status notice after Qwen copied an inapplicable retry condition into unknown and successful reports. Require exact agreement with the operation.
- [x] Restrict status summaries to the three required fields and the operation-specific condition. Use one status prompt across all cases and reject extra fields.
- [x] Verify refusal, unknown, absence, non-send and success. Record actual coverage and limits.

## Evidence

The [configuration regression](../../scripts/release-config.test.mjs) failed on the original instructions and passed after the correction. The [trace validator](../../scripts/genuine-trace.test.mjs) also rejected a generic retry condition after the change. See the [decision table](../runtime-check.md#reading-a-recovery-receipt) and [reproduction steps](../peer-handoff.md#reproduce-the-evidence).

Local working tree based on 3990b8e, including unpublished changes. Compared 233 inputs in an isolated copy on Windows with Node 22.16.0 and Chrome 159. Vitest (129), Node (91), build, browser (29), scripted runtime (23), Qwen handoffs (5) and Qwen fault cases (4) exited 0.

- Nine structured status reads each used one model-selected status call. The browser receipt, raw model completion and visible answer agreed. A separate no-verifier probe after failed verification and reload returned outcome_unknown, one attempt and blocked, without extra fields or external requests.
- Northstar accepted one claim and lost the reply. A failed check kept the outcome unknown. A matching receipt resolved the original operation without a second claim. Declining Open Routes made zero partner requests.
- Browser preflight failure produced one claim, zero provider adapter calls and zero accepted records. Cancelling an alternative preserved the original. Approval created a separate operation and key. Confirmed absence instead led to two adapter calls on the original key and one accepted record. HTTP sends do not apply to those browser fixtures.
- Competing tabs produced one successful claim, one simulated send and one accepted record. A separate in-memory exercise with two successive absences required two fresh approvals and produced three adapter calls and one acceptance.
- The built app reported both retryable cases correctly in one ledger. Reopening chat preserved four distinct actions. Invalid status arguments were rejected.

## Limits

The earlier free-form request for three lines failed strict formatting because Qwen added an absent condition as “None” and extra prose. It still blocked retry. The structured check requests the same fields for every scenario and rejects additional fields. Free-form peer failure explanations can still confuse blocked access with service availability. Rely on the receipt and human confirmation.

Local scripted conformance and dist checks exited 0. The source run skipped P5, which passed on dist. Loopback HTTP triggered the HTTPS warning. Files-only exited 1 because it skips the required page check. No deployment, hosted model or real provider was tested.
