// Fictional booking. Both consent decisions and the provider are local test doubles.
import assert from "node:assert/strict";
import { OperationLedger } from "@socialbridge/openhandoff";

let rows = [];
const storage = {
  async load() { return structuredClone(rows); },
  async save(next) { rows = structuredClone(next); },
};
const ledger = new OperationLedger(storage);
const booking = await ledger.create({
  provider: "example-studio", serviceId: "workshop",
  idempotencyKey: "booking-42", request: { slot: "morning" },
});

// Simulate explicit approval, then two competing submit handlers.
await ledger.confirm(booking.id);
const results = await Promise.allSettled([ledger.begin(booking.id), ledger.begin(booking.id)]);
const claims = results.filter(result => result.status === "fulfilled");
assert.equal(claims.length, 1);

const records = new Map();
let sends = 0;
function submit(operation) {
  sends++;
  const { provider, serviceId, idempotencyKey, attempts } = operation;
  records.set(idempotencyKey, { provider, serviceId, idempotencyKey,
    attempt: attempts, reference: "receipt-42" });
  throw new Error("Response lost after acceptance");
}
try {
  submit(claims[0].value);
} catch {
  await ledger.markUnknown(booking.id);
}

const restored = new OperationLedger(storage);
await restored.ready();
assert.equal(restored.get(booking.id).state, "outcome_unknown");
await assert.rejects(restored.begin(booking.id), { code: "INVALID_TRANSITION" });

// Simulate separate permission for a read-only check. Never resubmit here.
const lookup = await restored.startVerification(booking.id);
const receipt = records.get(lookup.idempotencyKey);
if (!receipt) {
  await restored.verificationUnavailable(booking.id);
  throw new Error("No reliable evidence. Leave the outcome unknown.");
}
const done = await restored.verifyPresent(booking.id, {
  ...receipt, kind: "receipt", checkedAt: new Date().toISOString(),
  evidence: "Studio confirmed the original booking",
});
await assert.rejects(restored.begin(done.id), { code: "INVALID_TRANSITION" });
assert.deepEqual([done.state, done.attempts, sends, records.size], ["succeeded", 1, 1, 1]);
console.log(done.state, { claims: claims.length, sends, accepted: records.size });
