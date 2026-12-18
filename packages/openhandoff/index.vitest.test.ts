import { describe, expect, it } from "vitest";
import { HandoffError, OperationLedger } from "./index.mjs";

const date = new Date("2026-12-18T12:00:00.000Z");
async function newLedger() { const ledger = new OperationLedger(undefined, () => date); const operation = await ledger.create({ id: "vitest-op", idempotencyKey: "same-key", provider: "fixture:school", serviceId: "english-1", request: { session: "Tuesday" } }); return { ledger, operation }; }

describe("OpenHandoff reliability boundary", () => {
  it("keeps a write unknown until provider verification; never retries on timeout alone", async () => {
    const { ledger, operation } = await newLedger(); await ledger.confirm(operation.id); await ledger.begin(operation.id); await ledger.markUnknown(operation.id);
    expect(ledger.safeToRetry(operation.id)).toBe(false);
    await expect(ledger.begin(operation.id)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    await ledger.startVerification(operation.id); await ledger.verifyAbsent(operation.id, { kind: "absence", provider: operation.provider, serviceId: operation.serviceId, idempotencyKey: operation.idempotencyKey, checkedAt: date.toISOString(), evidence: "No record found for exact idempotency key and service ID." });
    expect(ledger.safeToRetry(operation.id)).toBe(true);
  });
  it("stores a verified receipt as success and prevents a duplicate", async () => {
    const { ledger, operation } = await newLedger(); await ledger.confirm(operation.id); await ledger.begin(operation.id); await ledger.markUnknown(operation.id); await ledger.verifyPresent(operation.id, { kind: "receipt", provider: operation.provider, serviceId: operation.serviceId, idempotencyKey: operation.idempotencyKey, checkedAt: date.toISOString(), evidence: "Receipt returned for exact idempotency key.", reference: "SB-1234" });
    expect(ledger.get(operation.id)?.state).toBe("succeeded");
    expect(ledger.safeToRetry(operation.id)).toBe(false);
  });
  it("requires user approval before the safe same-key retry", async () => {
    const { ledger, operation } = await newLedger(); await ledger.confirm(operation.id); await ledger.begin(operation.id); await ledger.markUnknown(operation.id); await ledger.startVerification(operation.id); await ledger.verifyAbsent(operation.id, { kind: "absence", provider: operation.provider, serviceId: operation.serviceId, idempotencyKey: operation.idempotencyKey, checkedAt: date.toISOString(), evidence: "No record found for exact idempotency key and service ID." });
    await expect(ledger.begin(operation.id)).rejects.toBeInstanceOf(HandoffError);
    await ledger.approveRetry(operation.id); expect((await ledger.begin(operation.id)).attempts).toBe(2);
  });
});
