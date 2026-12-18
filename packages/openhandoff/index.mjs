const id = () => globalThis.crypto?.randomUUID?.() ?? `op_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export class HandoffError extends Error {
  constructor(code, message) { super(message); this.name = "HandoffError"; this.code = code; }
}

export class OperationLedger {
  #items = new Map();
  #storage;
  #clock;
  #ready = false;
  constructor(storage = memoryStorage(), clock = () => new Date()) { this.#storage = storage; this.#clock = clock; }
  async ready() {
    if (this.#ready) return;
    for (const item of await this.#storage.load()) this.#items.set(item.id, item);
    this.#ready = true;
  }
  all() { return [...this.#items.values()].map(copy).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
  get(opId) { const item = this.#items.get(opId); return item && copy(item); }
  async create(input) {
    await this.ready();
    if (!input || typeof input.provider !== "string" || !input.provider || input.provider.length > 200 || typeof input.serviceId !== "string" || !input.serviceId || input.serviceId.length > 200 || !input.request || typeof input.request !== "object" || Array.isArray(input.request)) throw new HandoffError("INVALID_REQUEST", "Provider, service and structured request are required.");
    if (Object.values(input.request).some((value) => typeof value === "string" && value.length > 500)) throw new HandoffError("INPUT_TOO_LONG", "A request field exceeds the 500 character limit.");
    const key = input.idempotencyKey || id();
    if (typeof key !== "string" || !key || key.length > 200) throw new HandoffError("INVALID_REQUEST", "The idempotency key must be a non-empty string of at most 200 characters.");
    let requestJson;
    try { requestJson = JSON.stringify(input.request); } catch { throw new HandoffError("INVALID_REQUEST", "The request must be JSON serializable."); }
    const scope = `${input.provider}\u001f${key}`;
    const duplicate = [...this.#items.values()].find((item) => item.idempotencyScope === scope || item.provider === input.provider && item.idempotencyKey === key);
    if (duplicate) {
      if (duplicate.serviceId !== input.serviceId || JSON.stringify(duplicate.request) !== requestJson) throw new HandoffError("IDEMPOTENCY_CONFLICT", "This provider and idempotency key already identify a different request.");
      return copy(duplicate);
    }
    const now = this.#now();
    const opId = input.id || id();
    if (this.#items.has(opId)) throw new HandoffError("ID_COLLISION", "That operation ID is already in use.");
    let item = { id: opId, idempotencyKey: key, idempotencyScope: scope, provider: input.provider, serviceId: input.serviceId, request: structuredClone(input.request), ...(input.metadata && typeof input.metadata === "object" ? { metadata: structuredClone(input.metadata) } : {}), state: "awaiting_confirmation", createdAt: now, updatedAt: now, attempts: 0, events: [{ at: now, type: "prepared", detail: "Request prepared locally. No information has been sent." }] };
    if (typeof this.#storage.create === "function") item = await this.#storage.create(item);
    this.#items.set(item.id, item); await this.#persist(); return copy(item);
  }
  async confirm(opId) { return this.#change(opId, ["awaiting_confirmation"], (item) => this.#event(item, "user_confirmed", "User approved this specific request.")); }
  async approveRetry(opId) { return this.#change(opId, ["retryable"], (item) => this.#event(item, "retry_confirmed", "User approved a new attempt after a safe-to-retry check.")); }
  async begin(opId) { return this.#change(opId, ["awaiting_confirmation", "retryable"], (item) => { const approval = item.state === "retryable" ? "retry_confirmed" : "user_confirmed"; if (!item.events.some((event) => event.type === approval)) throw new HandoffError("CONFIRMATION_REQUIRED", "User confirmation is required before sending."); item.state = "in_progress"; item.attempts += 1; this.#event(item, "write_started", `Attempt ${item.attempts} started. Do not retry until its result is known.`); }); }
  async markUnknown(opId, reason = "Connection ended after submission began.") { return this.#change(opId, ["in_progress"], (item) => { item.state = "outcome_unknown"; this.#event(item, "outcome_unknown", reason); }); }
  async startVerification(opId) { return this.#change(opId, ["outcome_unknown"], (item) => { item.state = "verifying"; this.#event(item, "verification_started", "Checking the provider using the original idempotency key or exact request reference."); }); }
  async verifyPresent(opId, proof) {
    return this.#change(opId, ["verifying", "outcome_unknown"], (item) => { validateProof(proof, "receipt", item); item.state = "succeeded"; item.proof = structuredClone(proof); this.#event(item, "verified_present", proof.evidence); });
  }
  async verifyAbsent(opId, proof) {
    return this.#change(opId, ["verifying"], (item) => { validateProof(proof, "absence", item); item.state = "retryable"; item.proof = structuredClone(proof); this.#event(item, "verified_absent", "Provider confirmed no matching operation. A new attempt is safe only with the same idempotency key."); });
  }
  async markSucceeded(opId, proof) {
    return this.#change(opId, ["in_progress"], (item) => { validateProof(proof, "receipt", item); item.state = "succeeded"; item.proof = structuredClone(proof); this.#event(item, "provider_receipt", proof.evidence); });
  }
  async markNotStarted(opId, proof) {
    return this.#change(opId, ["in_progress"], (item) => { validateProof(proof, "not_sent", item); item.state = "retryable"; item.proof = structuredClone(proof); this.#event(item, "not_sent", "Verified before transmission: no request reached the provider. A different provider may be considered after user approval."); });
  }
  async verificationUnavailable(opId, reason = "Provider does not expose a matching operation lookup.") {
    return this.#change(opId, ["verifying"], (item) => { item.state = "outcome_unknown"; this.#event(item, "verification_unavailable", reason); });
  }
  async markFailed(opId, reason) { return this.#change(opId, ["awaiting_confirmation", "in_progress", "verifying"], (item) => { item.state = "failed"; this.#event(item, "failed", reason); }); }
  safeToRetry(opId) { return this.#items.get(opId)?.state === "retryable"; }
  async #change(opId, allowed, mutate) {
    await this.ready(); const item = this.#items.get(opId);
    if (!item) throw new HandoffError("NOT_FOUND", "Operation not found.");
    if (!allowed.includes(item.state)) throw new HandoffError("INVALID_TRANSITION", `Cannot continue an operation in state '${item.state}'.`);
    mutate(item); item.updatedAt = this.#now(); await this.#persist(); return copy(item);
  }
  #event(item, type, detail) { const at = this.#now(); item.updatedAt = at; item.events.push({ at, type, detail }); if (type === "user_confirmed") item.state = "awaiting_confirmation"; }
  #now() { return this.#clock().toISOString(); }
  async #persist() { await this.#storage.save([...this.#items.values()].map(copy)); }
}

function validateProof(proof, kind, operation) {
  if (!proof || proof.kind !== kind || proof.provider !== operation.provider || proof.serviceId !== operation.serviceId || proof.idempotencyKey !== operation.idempotencyKey || typeof proof.evidence !== "string" || proof.evidence.length < 8 || !Number.isFinite(Date.parse(proof.checkedAt))) throw new HandoffError("INVALID_PROOF", "Evidence must identify the same provider, service and idempotency key, with a timestamp and specific details.");
}
function copy(value) { return structuredClone(value); }
function memoryStorage() {
  let rows = [];
  return {
    async load() { return copy(rows); },
    async create(item) {
      const existing = rows.find((row) => row.idempotencyScope === item.idempotencyScope);
      if (existing) {
        if (existing.serviceId !== item.serviceId || JSON.stringify(existing.request) !== JSON.stringify(item.request)) throw new HandoffError("IDEMPOTENCY_CONFLICT", "This provider and idempotency key already identify a different request.");
        return copy(existing);
      }
      rows.push(copy(item)); return copy(item);
    },
    async save(next) { const updated = new Map(rows.map((row) => [row.id, row])); for (const row of next) updated.set(row.id, copy(row)); rows = [...updated.values()]; },
  };
}

export function createIndexedDbStorage(name = "socialbridge-openhandoff", storeName = "operations") {
  const open = () => new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error("IndexedDB unavailable")); return; }
    const request = indexedDB.open(name, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.objectStoreNames.contains(storeName) ? request.transaction.objectStore(storeName) : db.createObjectStore(storeName, { keyPath: "id" });
      if (!store.indexNames.contains("idempotencyScope")) store.createIndex("idempotencyScope", "idempotencyScope", { unique: true });
      const cursor = store.openCursor();
      cursor.onsuccess = () => { const row = cursor.result; if (!row) return; if (!row.value.idempotencyScope) row.update({ ...row.value, idempotencyScope: `${row.value.provider}\u001f${row.value.idempotencyKey}` }); row.continue(); };
    };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
  return {
    async load() { try { const db = await open(); return await new Promise((resolve, reject) => { const tx = db.transaction(storeName, "readonly"); const req = tx.objectStore(storeName).getAll(); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); } catch { return readFallback(name); } },
    async create(item) {
      try {
        const db = await open();
        try {
          await new Promise((resolve, reject) => { const tx = db.transaction(storeName, "readwrite"); tx.objectStore(storeName).add(item); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
          return copy(item);
        } catch (error) {
          if (error?.name !== "ConstraintError") throw error;
          const existing = await new Promise((resolve, reject) => { const tx = db.transaction(storeName, "readonly"); const req = tx.objectStore(storeName).index("idempotencyScope").get(item.idempotencyScope); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
          if (!existing) throw error;
          if (existing.serviceId !== item.serviceId || JSON.stringify(existing.request) !== JSON.stringify(item.request)) throw new HandoffError("IDEMPOTENCY_CONFLICT", "This provider and idempotency key already identify a different request.");
          return existing;
        }
      } catch (error) {
        if (error instanceof HandoffError || error?.name === "ConstraintError") throw error;
        const rows = readFallback(name);
        const existing = rows.find((row) => row.idempotencyScope === item.idempotencyScope);
        if (existing) {
          if (existing.serviceId !== item.serviceId || JSON.stringify(existing.request) !== JSON.stringify(item.request)) throw new HandoffError("IDEMPOTENCY_CONFLICT", "This provider and idempotency key already identify a different request.");
          return existing;
        }
        writeFallback(name, [...rows, item]); return copy(item);
      }
    },
    async save(items) { try { const db = await open(); await new Promise((resolve, reject) => { const tx = db.transaction(storeName, "readwrite"); const store = tx.objectStore(storeName); for (const item of items) store.put(item); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); } catch { writeFallback(name, items); } },
  };
}
function readFallback(name) { try { return JSON.parse(localStorage.getItem(`${name}:operations`) || "[]"); } catch { return []; } }
function writeFallback(name, items) { try { localStorage.setItem(`${name}:operations`, JSON.stringify(items)); } catch { /* Ephemeral mode remains usable when storage is disabled. */ } }
