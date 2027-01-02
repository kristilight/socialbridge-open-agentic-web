const id = () => globalThis.crypto?.randomUUID?.() ?? `op_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export class HandoffError extends Error {
  constructor(code, message) { super(message); this.name = "HandoffError"; this.code = code; }
}

// Bind consent to the JSON request even when no previous in-memory copy survives.
function intentSnapshot(item) {
  const intent = [item.id, item.provider, item.serviceId, item.idempotencyKey,
    item.idempotencyScope, item.attempts, item.request];
  // Keep existing ordinary approvals compatible. A replacement must bind its source.
  if (item.metadata?.replacementFor !== undefined) intent.push(item.metadata.replacementFor);
  return JSON.stringify(intent);
}

export class OperationLedger {
  #items = new Map();
  #storage;
  #clock;
  #ready = false;
  #revision = 0;
  constructor(storage = memoryStorage(), clock = () => new Date()) { this.#storage = storage; this.#clock = clock; }
  async ready() {
    if (this.#ready) return;
    await this.refresh();
    this.#ready = true;
  }
  async refresh() {
    // A concurrent commit must not be overwritten by an older load.
    for (;;) {
      const revision = this.#revision;
      const snapshot = new Map();
      try {
        const rows = await this.#storage.load();
        if (revision !== this.#revision) continue;
        validateScopes(rows);
        for (const row of rows) {
          validateHistory(row);
          if (snapshot.has(row.id)) throw new HandoffError("INVALID_HISTORY", "Duplicate operation.");
          snapshot.set(row.id, copy(row));
        }
      } catch (error) {
        this.#items.clear();
        this.#ready = false;
        this.#revision++;
        throw error;
      }
      this.#items = snapshot;
      this.#revision++;
      return;
    }
  }
  #cache(row) {
    validateHistory(row);
    this.#revision++;
    const current = this.#items.get(row.id);
    if (!current || row.events.length >= current.events.length) this.#items.set(row.id, copy(row));
  }
  all() { return [...this.#items.values()].map(copy).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
  get(opId) { const item = this.#items.get(opId); return item && copy(item); }
  async create(input) {
    input = copy(input);
    await this.ready();
    if (!input || typeof input.provider !== "string" || !input.provider || input.provider.length > 200 || typeof input.serviceId !== "string" || !input.serviceId || input.serviceId.length > 200 || !input.request || typeof input.request !== "object" || Array.isArray(input.request)) throw new HandoffError("INVALID_REQUEST", "Provider, service and structured request are required.");
    if (Object.values(input.request).some((value) => typeof value === "string" && value.length > 500)) throw new HandoffError("INPUT_TOO_LONG", "A request field exceeds the 500 character limit.");
    const key = input.idempotencyKey === undefined ? id() : input.idempotencyKey;
    if (typeof key !== "string" || !key.trim() || key.length > 200 || /\u001f/.test(key + input.provider)) {
      throw new HandoffError("INVALID_REQUEST", "The idempotency key must be nonempty and scope fields must exclude the unit separator.");
    }
    const sourceId = input.metadata?.replacementFor;
    if (sourceId !== undefined && (typeof sourceId !== "string" || !sourceId.trim() || sourceId === input.id))
      throw new HandoffError("INVALID_REQUEST", "Expected a distinct source operation ID.");
    let requestJson;
    try { requestJson = JSON.stringify(input.request); } catch { throw new HandoffError("INVALID_REQUEST", "The request must be JSON serializable."); }
    const scope = `${input.provider}\u001f${key}`;
    const now = this.#now();
    const opId = input.id || id();
    if (typeof opId !== "string") throw new HandoffError("INVALID_REQUEST", "Expected an operation ID.");
    const item = { id: opId, idempotencyKey: key, idempotencyScope: scope, provider: input.provider, serviceId: input.serviceId, request: structuredClone(input.request), ...(input.metadata && typeof input.metadata === "object" ? { metadata: structuredClone(input.metadata) } : {}), state: "awaiting_confirmation", createdAt: now, updatedAt: now, attempts: 0, events: [{ at: now, type: "prepared", detail: "Request prepared locally. No information has been sent." }] };
    const stored = await transact(this.#storage, { scope, opId }, (existing) => {
      if (!existing) return item;
      if (existing.metadata?.replacementFor !== sourceId || existing.provider !== input.provider ||
          existing.idempotencyKey !== key || existing.serviceId !== input.serviceId || JSON.stringify(existing.request) !== requestJson) {
        throw new HandoffError("IDEMPOTENCY_CONFLICT", "The key already identifies another request.");
      }
      return existing;
    });
    this.#cache(stored);
    return copy(stored);
  }
  async confirm(opId) { return this.#change(opId, ["awaiting_confirmation"], item => {
    item.approvedIntent = intentSnapshot(item);
    this.#event(item, "user_confirmed", "User approved this specific request.");
  }); }
  async approveRetry(opId) { return this.#change(opId, ["retryable"], item => {
    validateRetry(item);
    item.approvedIntent = intentSnapshot(item);
    this.#event(item, "retry_confirmed", "User approved a new attempt after a safe-to-retry check.");
  }); }
  async begin(opId, replacementFor) {
    const original = copy(replacementFor);
    return this.#change(opId, ["awaiting_confirmation", "retryable"], (item, source) => {
      if (item.state === "retryable" && item.metadata?.replacementFor) {
        if (source?.events?.at(-1)?.type !== "superseded" ||
            source.events.at(-1).replacementId !== item.id || source.id !== item.metadata.replacementFor)
          throw new HandoffError("STALE_OPERATION", "Missing replacement claim.");
        validateHistory(source);
      } else if (original || item.metadata?.replacementFor) {
        if (!source || !original || item.metadata?.replacementFor !== original.id ||
            source.id !== original.id || source.state !== "retryable" || source.proof?.kind !== "not_sent" ||
            source.provider === item.provider || source.idempotencyKey === item.idempotencyKey ||
            JSON.stringify(source) !== JSON.stringify(original)) {
          throw new HandoffError("STALE_OPERATION", "Review the original operation before changing providers.");
        }
        validateHistory(source);
        validateRetry(source);
        delete source.proof;
        delete source.approvedIntent;
        source.state = "failed";
        this.#event(source, "superseded", "Retired before transmission in favor of a separately approved replacement.");
        source.events.at(-1).replacementId = item.id;
      }
      const approval = item.state === "retryable" ? "retry_confirmed" : "user_confirmed";
      if (item.events.at(-1)?.type !== approval || item.approvedIntent !== intentSnapshot(item)) {
        throw new HandoffError("CONFIRMATION_REQUIRED", "User confirmation is required before sending.");
      }
      if (item.state === "retryable") validateRetry(item);
      else if (item.attempts !== 0 || item.events.some(e => e.type === "write_started")) {
        throw new HandoffError("INVALID_PROOF", "An earlier attempt requires verification.");
      }
      delete item.approvedIntent;
      delete item.proof;
      item.state = "in_progress";
      item.attempts += 1;
      this.#event(item, "write_started", "Attempt " + item.attempts + " started. Do not retry until its result is known.");
    }, original?.id);
  }
  async markUnknown(opId, reason = "Connection ended after submission began.") { return this.#change(opId, ["in_progress"], (item) => { item.state = "outcome_unknown"; this.#event(item, "outcome_unknown", reason); }); }
  async startVerification(opId) { return this.#change(opId, ["outcome_unknown"], (item) => { item.state = "verifying"; this.#event(item, "verification_started", "Checking the provider using the original idempotency key or exact request reference."); }); }
  async verifyPresent(opId, proof) {
    return this.#change(opId, ["verifying", "outcome_unknown"], (item) => { validateProof(proof, "receipt", item, this.#now()); item.state = "succeeded"; item.proof = structuredClone(proof); this.#event(item, "verified_present", proof.evidence); });
  }
  async verifyAbsent(opId, proof) {
    return this.#change(opId, ["verifying"], (item) => { validateProof(proof, "absence", item, this.#now()); item.state = "retryable"; item.proof = structuredClone(proof); this.#event(item, "verified_absent", "Provider confirmed no matching operation. A new attempt is safe only with the same idempotency key."); });
  }
  async markSucceeded(opId, proof) {
    return this.#change(opId, ["in_progress"], (item) => { validateProof(proof, "receipt", item, this.#now()); item.state = "succeeded"; item.proof = structuredClone(proof); this.#event(item, "provider_receipt", proof.evidence); });
  }
  async markNotStarted(opId, proof) {
    return this.#change(opId, ["in_progress"], (item) => { validateProof(proof, "not_sent", item, this.#now()); item.state = "retryable"; item.proof = structuredClone(proof); this.#event(item, "not_sent", "Verified before transmission: no request reached the provider. A different provider may be considered after user approval."); });
  }
  async verificationUnavailable(opId, reason = "Provider does not expose a matching operation lookup.") {
    return this.#change(opId, ["verifying"], (item) => { item.state = "outcome_unknown"; this.#event(item, "verification_unavailable", reason); });
  }
  async markFailed(opId, reason) { return this.#change(opId, ["awaiting_confirmation"], (item) => { item.state = "failed"; this.#event(item, "failed", reason); }); }
  async revokeRetry(opId, reason = "The original evidence can no longer be verified.") {
    return this.#change(opId, ["retryable"], item => {
      delete item.approvedIntent;
      delete item.proof;
      item.state = "outcome_unknown";
      this.#event(item, "retry_revoked", reason);
    });
  }
  async recoverInterrupted(opId) {
    return this.#change(opId, ["in_progress", "verifying"], (item) => {
      item.state = "outcome_unknown";
      this.#event(item, "interrupted", "Execution stopped. Check with the provider before retrying.");
    });
  }
  safeToRetry(opId) {
    const item = this.#items.get(opId);
    if (item?.state !== "retryable") return false;
    try { validateRetry(item); return true; } catch { return false; }
  }
  async #change(opId, allowed, mutate, sourceId) {
    await this.ready();
    // Event count is monotonic even when the clock is frozen or the state cycles.
    const expected = this.#items.get(opId);
    let committedSource;
    if (sourceId && this.#storage.transact && this.#storage.atomicReplacement !== true)
      throw new HandoffError("STALE_OPERATION", "Storage cannot atomically retire the source.");
    const updated = await transact(this.#storage, { opId, sourceId }, (item, source) => {
      if (!item) throw new HandoffError("NOT_FOUND", "Operation not found.");
      this.#cache(item);
      if (!allowed.includes(item.state)) throw new HandoffError("INVALID_TRANSITION", `Cannot continue an operation in state '${item.state}'.`);
      if (!expected || expected.events.length !== item.events.length || expected.idempotencyScope !== item.idempotencyScope ||
          expected.metadata?.replacementFor !== item.metadata?.replacementFor ||
          expected.provider !== item.provider || expected.serviceId !== item.serviceId ||
          expected.idempotencyKey !== item.idempotencyKey || JSON.stringify(expected.request) !== JSON.stringify(item.request)) {
        throw new HandoffError("STALE_OPERATION", "Operation changed. Review the latest status.");
      }
      mutate(item, source);
      committedSource = source;
      item.updatedAt = this.#now();
      return item;
    });
    if (committedSource) this.#cache(committedSource);
    this.#cache(updated);
    return copy(updated);
  }
  #event(item, type, detail) { const at = this.#now(); item.updatedAt = at; item.events.push({ at, type, detail }); if (type === "user_confirmed") item.state = "awaiting_confirmation"; }
  #now() { return this.#clock().toISOString(); }
}

// Replay persisted transitions before exposing a state to a user or an agent.
const transitions = {
  empty: { prepared:"awaiting_confirmation" },
  awaiting_confirmation: { user_confirmed:"awaiting_confirmation", failed:"failed", write_started:"in_progress" },
  in_progress: { provider_receipt:"succeeded", not_sent:"retryable", outcome_unknown:"outcome_unknown", interrupted:"outcome_unknown" },
  outcome_unknown: { verification_started:"verifying", verified_present:"succeeded" },
  verifying: { verified_absent:"retryable", verified_present:"succeeded", interrupted:"outcome_unknown", verification_unavailable:"outcome_unknown" },
  retryable: { retry_confirmed:"retryable", retry_revoked:"outcome_unknown", superseded:"failed", write_started:"in_progress" },
  succeeded: {}, failed: {},
};
// A broken index entry must never make an existing intent look new.
function validateScope(row) {
  if (!row || row.idempotencyScope !== row.provider + "\u001f" + row.idempotencyKey ||
      /\u001f/.test(row.provider + row.idempotencyKey))
    throw new HandoffError("INVALID_HISTORY", "Invalid intent scope.");
}

function validateScopes(rows) {
  const seen = new Set();
  for (const row of rows) {
    validateScope(row);
    if (seen.has(row.idempotencyScope)) throw new HandoffError("INVALID_HISTORY", "Duplicate intent.");
    seen.add(row.idempotencyScope);
  }
}

function validateHistory(row) {
  validateScope(row);
  const invalid = () => { throw new HandoffError("INVALID_HISTORY", "Inconsistent operation history."); };
  if (!row || !Array.isArray(row.events) || !row.events.length ||
      ![row.id,row.provider,row.serviceId,row.idempotencyKey].every(x=>typeof x==="string" && x.length) ||
      !row.request || typeof row.request!=="object" || !Number.isFinite(Date.parse(row.updatedAt)) ||
      row.createdAt !== row.events[0]?.at) invalid();
  let state = "empty", attempts = 0, prior;
  for (const event of row.events) {
    if (!event || !Number.isFinite(Date.parse(event.at)) ||
        !Object.hasOwn(transitions[state],event.type)) invalid();
    if (event.type === "write_started") {
      if (prior !== (attempts ? "retry_confirmed" : "user_confirmed")) invalid();
      attempts++;
    }
    state = transitions[state][event.type];
    prior = event.type;
  }
  if (state !== row.state || attempts !== row.attempts) invalid();
  if (state === "succeeded") {
    const receipt = row.events.at(-1);
    validateProof(row.proof,"receipt",row,receipt.at,row.events.at(-2).at);
    if (row.proof.evidence !== receipt.detail) invalid();
  } else if (state !== "retryable" && row.proof != null) invalid();
}

// Recheck the persisted evidence on the row read inside the claim transaction.
function validateRetry(item) {
  const events = item.events;
  let index = events.length - 1;
  while (events[index]?.type === "retry_confirmed") index--;
  const decision = events[index];
  const start = events[index - 1];
  const absent = decision?.type === "verified_absent";
  if (!(absent || decision?.type === "not_sent") ||
      start?.type !== (absent ? "verification_started" : "write_started") ||
      !Number.isFinite(Date.parse(start.at)) || !Number.isFinite(Date.parse(decision.at)) ||
      item.attempts < 1 || item.attempts !== events.filter(e => e.type === "write_started").length) {
    throw new HandoffError("INVALID_PROOF", "Missing or inconsistent retry history.");
  }
  validateProof(item.proof, absent ? "absence" : "not_sent", item, decision.at, start.at);
}

function validateProof(proof, kind, operation, now, earliest = operation.events.at(-1)?.at) {
  const timestamp = proof?.checkedAt;
  const checked = Date.parse(timestamp);

  if (typeof timestamp !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(timestamp) ||
      !Number.isFinite(checked) || checked > Date.parse(now) || checked < Date.parse(earliest) ||
      (proof.attempt !== undefined && proof.attempt !== operation.attempts) ||
      (kind !== "receipt" && operation.attempts > 1 && proof.attempt === undefined)) {
    throw new HandoffError("INVALID_PROOF", "Use current evidence for this attempt with an ISO timestamp.");
  }
  if (kind === "receipt" && (typeof proof?.reference !== "string" || !proof.reference.trim())) {
    throw new HandoffError("INVALID_PROOF", "The receipt must include a provider reference.");
  }
  if (proof.kind !== kind || proof.provider !== operation.provider || proof.serviceId !== operation.serviceId ||
      proof.idempotencyKey !== operation.idempotencyKey || typeof proof.evidence !== "string" || proof.evidence.trim().length < 8) {
    throw new HandoffError("INVALID_PROOF", "Evidence must identify the same provider, service and idempotency key, with a timestamp and specific details.");
  }
}
function copy(value) { return structuredClone(value); }
function memoryStorage() {
  let rows = [];
  return { async load() { return copy(rows); }, async save(next) { rows = copy(next); } };
}

// Compatibility for single-realm load/save adapters sharing the same object.
// Cross-tab stores must supply an atomic transact implementation.
const queues = new WeakMap();
function transact(storage, selector, change) {
  if (storage.transact) return storage.transact(selector, change);
  const previous = queues.get(storage) ?? Promise.resolve();
  const work = previous.then(async () => {
    const rows = copy(await storage.load());
    const { scope, opId } = selector;
    if (scope) validateScopes(rows);
    const existing = rows.find(row => scope ? row.idempotencyScope === scope : row.id === opId);
    const next = change(existing, selector.sourceId ? rows.find(row=>row.id===selector.sourceId) : undefined);
    if (!existing) {
      if (rows.some(row => row.id === opId)) throw new HandoffError("ID_COLLISION", "Operation ID already in use.");
      rows.push(next);
    }
    await storage.save(rows);
    return next;
  });
  // An error rejects this caller without poisoning the queue for later work.
  queues.set(storage, work.then(() => undefined, () => undefined));
  return work;
}

export function createIndexedDbStorage(name = "socialbridge-openhandoff", storeName = "operations") {
  const open = () => new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error("IndexedDB unavailable")); return; }
    const request = indexedDB.open(name, 2);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error("IndexedDB upgrade blocked. Close older tabs and reload."));
    };
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.objectStoreNames.contains(storeName) ? request.transaction.objectStore(storeName) : db.createObjectStore(storeName, { keyPath: "id" });
      if (!store.indexNames.contains("idempotencyScope")) store.createIndex("idempotencyScope", "idempotencyScope", { unique: true });
      const cursor = store.openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        if (!row.value.idempotencyScope) row.update({ ...row.value, idempotencyScope: `${row.value.provider}\u001f${row.value.idempotencyKey}` });
        row.continue();
      };
    };
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  async function run(mode, start) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        let result, failure;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(failure ?? tx.error ?? new Error("IndexedDB transaction aborted."));
        const store = tx.objectStore(storeName);
        const { read, apply } = start(store);
        read.onsuccess = () => {
          try { result = apply(read.result); }
          catch (error) { failure = error; tx.abort(); }
        };
      });
    } finally { db.close(); }
  }

  return {
    atomicReplacement: true,
    load: () => run("readonly", store => ({ read: store.getAll(), apply: rows => rows })),
    // Read, validate and update one row under a single store write lock.
    // Never call a provider until the transaction's complete event fires.
    transact: ({ scope, opId, sourceId }, change) => run("readwrite", store => ({
      read: sourceId || scope ? store.getAll() : store.get(opId),
      apply(result) {
        if (scope) validateScopes(result);
        const existing = scope ? result.find(row => row.idempotencyScope === scope) : sourceId ? result.find(row=>row.id===opId) : result;
        const source = sourceId ? result.find(row=>row.id===sourceId) : undefined;
        const row = change(existing, source);
        if (source) store.put(source);
        if (!existing) store.add(row);
        else if (!scope) store.put(row);
        return row;
      },
    })),
  };
}
