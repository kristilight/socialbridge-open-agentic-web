# Local partner handoff

Follow the [Qwen setup](local-model.md) and run `npm run dev:local`. Open http://127.0.0.1:5173 in a fresh Chrome profile. Use fictional data only. Keep the same tab and profile for recovery.

1. Select the Northstar example and send the draft. Allow the schedule lookup once. The model calls `language_programs` and reads the fictional NS-ENG-01 schedule at 18:30.
2. Review the separate write request. Escape cancels it. Reopen and approve it to create one demo record. Northstar drops the connection after accepting the record.
3. Reload. The operation remains unresolved. Ask the assistant to use `website_get_handoff_status` to read the saved status. A missing reply does not authorize another submission.
4. Approve a receipt check. If unavailable, check again later. A matching receipt resolves the original operation. Ask the assistant for the status again.
5. Try Open Routes in a fresh profile. Decline the `backup_courses` request to prevent contact. In a separate run allow it, review OR-ENG-01 at 17:00 and approve an immediate demo receipt.

The two sites independently serve their manifests and graphs on loopback ports 4174 and 4176. The browser executes the graphs with the same local Qwen model. The partner services share a Node process. Only the human review flow can send a claim or check. Each request carries an operation ID, idempotency key, fixture code and session time. The model has no write tool.

The browser ledger persists across reloads. Partner receipts live in memory. Restarting a partner can make verification impossible. Missing evidence leaves the operation unresolved. Clearing browser data loses local protection. This exercise cannot guarantee exactly-once processing at an external provider.

## Reproduce the evidence

Stop your local demo before running `npm run test:model:handoff`. The test starts its own services and Chrome, uses synthetic prompts and automates human choices. It interrupts the first receipt check in the browser. Northstar itself drops the original write response.

Inspect `coverage/model/` for the JSON traces and PNGs named after each network and decision. Compare model spans, tool results, requests, receipt counts and ledger states. Expect one claim per approved write, zero peer requests on refusal and a single successful read at Northstar after the interrupted check. Keep these local artifacts out of Git.
