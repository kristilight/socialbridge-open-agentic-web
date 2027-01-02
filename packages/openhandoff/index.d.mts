export type OperationState = "awaiting_confirmation" | "in_progress" | "outcome_unknown" | "verifying" | "retryable" | "succeeded" | "failed";
export type Proof = { kind: "receipt" | "absence" | "not_sent"; provider: string; serviceId: string; idempotencyKey: string; checkedAt: string; attempt?: number; reference?: string; evidence: string };
export type Operation = { id: string; idempotencyKey: string; idempotencyScope: string; provider: string; serviceId: string; request: Record<string, unknown>; metadata?: Record<string, unknown>; state: OperationState; createdAt: string; updatedAt: string; attempts: number; approvedIntent?: string; proof?: Proof; events: Array<{ at: string; type: string; detail: string; replacementId?: string }> };
export class HandoffError extends Error { constructor(code: string, message: string); code: string }
export type CreateOperation = { id?: string; idempotencyKey?: string; provider: string; serviceId: string; request: Record<string, unknown>; metadata?: Record<string, unknown> };
export interface AtomicStorage {
  atomicReplacement?: boolean;
  load(): Promise<Operation[]>;
  transact(selector: { opId: string; scope?: string; sourceId?: string }, change: (item?: Operation, source?: Operation) => Operation): Promise<Operation>;
}
export class OperationLedger {
  constructor(storage?: AtomicStorage | { load(): Promise<Operation[]>; create?(item: Operation): Promise<Operation>; save(items: Operation[]): Promise<void> }, clock?: () => Date);
  refresh(): Promise<void>;
  revokeRetry(id: string, reason?: string): Promise<Operation>;
  recoverInterrupted(id: string): Promise<Operation>;
  ready(): Promise<void>;
  all(): Operation[];
  get(id: string): Operation | undefined;
  create(input: CreateOperation): Promise<Operation>;
  confirm(id: string): Promise<Operation>;
  approveRetry(id: string): Promise<Operation>;
  begin(id: string, replacementFor?: Operation): Promise<Operation>;
  markUnknown(id: string, reason?: string): Promise<Operation>;
  startVerification(id: string): Promise<Operation>;
  verifyPresent(id: string, proof: Proof): Promise<Operation>;
  verifyAbsent(id: string, proof: Proof): Promise<Operation>;
  markSucceeded(id: string, proof: Proof): Promise<Operation>;
  markNotStarted(id: string, proof: Proof): Promise<Operation>;
  verificationUnavailable(id: string, reason?: string): Promise<Operation>;
  markFailed(id: string, reason: string): Promise<Operation>;
  safeToRetry(id: string): boolean;
}
export function createIndexedDbStorage(name?: string, storeName?: string): AtomicStorage;
