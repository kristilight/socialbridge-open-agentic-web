import test from "node:test";
import assert from "node:assert/strict";
import { OperationLedger, HandoffError } from "./index.mjs";

const fixedClock = () => new Date("2026-12-18T12:00:00.000Z");
const proof = (kind, operation, overrides = {}) => ({ kind, provider: operation.provider, serviceId: operation.serviceId, idempotencyKey: operation.idempotencyKey, checkedAt: fixedClock().toISOString(), reference: "SB-TEST-1", evidence: kind === "receipt" ? "Exact idempotency key returned the stored simulation receipt." : "Provider lookup confirmed no reservation for the exact idempotency key.", ...overrides });
async function prepared() { const ledger = new OperationLedger(undefined, fixedClock); await ledger.ready(); const op = await ledger.create({ id: "test-op", idempotencyKey: "same-key", provider: "simulation:community-desk", serviceId: "english-circle", request: { slot: "2027-01-08" } }); return { ledger, op }; }

test("confirmation gates writes and duplicate preparation reuses one operation", async () => {
  const { ledger, op } = await prepared();
  await assert.rejects(ledger.begin(op.id), (error) => error instanceof HandoffError && error.code === "CONFIRMATION_REQUIRED");
  const duplicate = await ledger.create({ idempotencyKey: op.idempotencyKey, provider: op.provider, serviceId: op.serviceId, request: op.request });
  assert.equal(duplicate.id, op.id);
  await ledger.confirm(op.id);
  assert.equal((await ledger.begin(op.id)).attempts, 1);
});

test("unknown write cannot be retried until the provider proves absence", async () => {
  const { ledger, op } = await prepared(); await ledger.confirm(op.id); await ledger.begin(op.id); await ledger.markUnknown(op.id);
  assert.equal(ledger.safeToRetry(op.id), false);
  await assert.rejects(ledger.begin(op.id), (error) => error.code === "INVALID_TRANSITION");
  await ledger.startVerification(op.id); await ledger.verifyAbsent(op.id, proof("absence", op));
  assert.equal(ledger.safeToRetry(op.id), true);
  await ledger.approveRetry(op.id);
  assert.equal((await ledger.begin(op.id)).attempts, 2);
});

test("a matching receipt resolves unknown to success and never retries", async () => {
  const { ledger, op } = await prepared(); await ledger.confirm(op.id); await ledger.begin(op.id); await ledger.markUnknown(op.id); await ledger.verifyPresent(op.id, proof("receipt", op));
  assert.equal(ledger.get(op.id).state, "succeeded"); assert.equal(ledger.safeToRetry(op.id), false);
  await assert.rejects(ledger.begin(op.id), (error) => error.code === "INVALID_TRANSITION");
});

test("absence proof must be explicit and timestamped", async () => {
  const { ledger, op } = await prepared(); await ledger.confirm(op.id); await ledger.begin(op.id); await ledger.markUnknown(op.id); await ledger.startVerification(op.id);
  await assert.rejects(ledger.verifyAbsent(op.id, proof("absence", op, { provider: "peer", checkedAt: "yesterday", evidence: "not found" })), (error) => error.code === "INVALID_PROOF");
  await assert.rejects(ledger.verifyAbsent(op.id, proof("absence", op, { idempotencyKey: "someone-else-key" })), (error) => error.code === "INVALID_PROOF");
});

test("known pre-send failure allows an alternative provider without calling it a retry", async () => {
  const { ledger, op } = await prepared(); await ledger.confirm(op.id); await ledger.begin(op.id);
  await ledger.markNotStarted(op.id, proof("not_sent", op, { evidence: "Transport adapter confirms the request body was never sent." }));
  assert.equal(ledger.safeToRetry(op.id), true);
  assert.equal(ledger.get(op.id).proof.kind, "not_sent");
});

test("an idempotency key cannot be reused for a different request", async () => {
  const { ledger, op } = await prepared();
  await assert.rejects(ledger.create({ idempotencyKey: op.idempotencyKey, provider: op.provider, serviceId: op.serviceId, request: { slot: "different" } }), (error) => error.code === "IDEMPOTENCY_CONFLICT");
});

test("persisted operation history can be restored after interruption", async () => {
  const storage = (() => { let data = []; return { async load() { return structuredClone(data); }, async save(value) { data = structuredClone(value); } }; })();
  const first = new OperationLedger(storage, fixedClock); await first.create({ id: "persisted", provider: "peer", serviceId: "course", request: { slot: "morning" } });
  const second = new OperationLedger(storage, fixedClock); assert.equal((await second.get("persisted"))?.state, undefined);
  await second.ready(); assert.equal(second.get("persisted").state, "awaiting_confirmation");
});

test("each retry requires fresh consent after the latest absence check", async () => {
  const { ledger, op } = await prepared();
  await ledger.confirm(op.id);
  await ledger.begin(op.id);
  for (const attempt of [2, 3]) {
    await ledger.markUnknown(op.id);
    await ledger.startVerification(op.id);
    await ledger.verifyAbsent(op.id, proof("absence", op));
    await assert.rejects(ledger.begin(op.id), { code: "CONFIRMATION_REQUIRED" });
    assert.equal(ledger.get(op.id).attempts, attempt - 1);
    await ledger.approveRetry(op.id);
    assert.equal((await ledger.begin(op.id)).attempts, attempt);
  }
});
