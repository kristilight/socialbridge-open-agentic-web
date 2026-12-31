import { createIndexedDbStorage, OperationLedger, type Operation, type Proof } from "../../packages/openhandoff/index.mjs";
import { evidence } from "./provider";

export function stamp(kind: Proof["kind"], operation: Operation, evidence: string, reference?: string): Proof { return { kind, attempt: operation.attempts, provider: operation.provider, serviceId: operation.serviceId, idempotencyKey: operation.idempotencyKey, checkedAt: new Date().toISOString(), evidence, reference }; }
export const demoLock = 'socialbridge:demo-write';
export function checkLegacyJournal() {
  const raw = localStorage.getItem("socialbridge-openhandoff:operations");
  if (raw === null) return;
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.length) throw Error("Legacy journal needs reconciliation");
}
export async function readHandoffStatus(signal?: AbortSignal) {
  try {
    return await navigator.locks.request(demoLock, { mode: "shared", signal }, async () => {
      checkLegacyJournal();
      // Use a fresh ledger instance: a previous cache may survive storage loss or another tab's changes.
      const snapshot = new OperationLedger(createIndexedDbStorage());
      await snapshot.ready();
      signal?.throwIfAborted();
      const operations = snapshot.all();
      if (operations.some(op => op.state === "retryable" && (!snapshot.safeToRetry(op.id) ||
          (op.proof?.kind !== "not_sent" && evidence(op).kind !== "absence")))) {
        throw new Error("Recorded retry evidence is no longer available.");
      }
      return {
        simulated: true,
        notice: "Local records only. Missing records do not establish non-submission. Unknown outcomes block retry or recipient changes. Report only fields present on each operation. Omit missing fields. Never guess or display the idempotency key. This read does not authorize or verify a submission.",
        operations: operations.map(({ id, provider, serviceId, state, attempts, updatedAt, proof }) => ({
          state, attempts, retryDisposition: state === "retryable" && proof?.kind === "absence" ? "requires_confirmation" : "blocked",
          ...(state === "retryable" && proof?.kind === "absence" ? { retryCondition: "Fresh human consent and the same original idempotency key, after UI revalidation." } : {}),
          ...(state === "retryable" && proof?.kind === "not_sent" ? { alternativeCondition: "A separately confirmed new operation and key for an alternate recipient, after UI revalidation." } : {}),
          id, provider, serviceId, updatedAt,
          ...(proof ? { proofKind: proof.kind, evidence: proof.evidence } : {}),
        })),
      };
    });
  } catch {
    throw new Error("Local handoff status unavailable. The outcome is unknown; do not retry or change the recipient until the original operation is verified.");
  }
}
