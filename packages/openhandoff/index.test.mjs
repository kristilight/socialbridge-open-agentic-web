import test from "node:test";
import assert from "node:assert/strict";
import { OperationLedger, HandoffError, createIndexedDbStorage } from "@socialbridge/openhandoff";

function sharedStore() {
  let rows = [];
  return {
    async load() { return structuredClone(rows); },
    async save(items) { rows = structuredClone(items); },
  };
}
const request = { provider: "peer", serviceId: "course", request: {}, idempotencyKey: "shared" };
test("replacement claim rechecks original inside the transaction", async () => {
  const store = sharedStore();
  const ledger = new OperationLedger(store);
  const op = await ledger.create(request);
  await ledger.confirm(op.id);
  await ledger.begin(op.id);
  const original = await ledger.markNotStarted(op.id, {...request, kind:"not_sent",
    checkedAt:new Date().toISOString(), evidence:"Transmission never started"});
  const next = await ledger.create({...request, provider:"backup",idempotencyKey:"new",
    metadata:{replacementFor:op.id}});
  await ledger.confirm(next.id);
  await assert.rejects(ledger.begin(next.id), {code:"STALE_OPERATION"});
  const other = new OperationLedger(store);
  await other.ready();
  await other.revokeRetry(op.id);
  await assert.rejects(ledger.begin(next.id,original), {code:"STALE_OPERATION"});
  assert.equal(ledger.get(next.id).attempts,0);
});
test("losing the replacement link after consent cannot authorize an independent dispatch", async () => {
  const store = sharedStore();
  const ledger = new OperationLedger(store);
  const source = await ledger.create(request);
  await ledger.confirm(source.id);
  await ledger.begin(source.id);
  await ledger.markUnknown(source.id);
  const backup = await ledger.create({...request, provider:"backup", idempotencyKey:"new",
    metadata:{replacementFor:source.id}});
  await ledger.confirm(backup.id);
  const rows = await store.load();
  delete rows.find(row => row.id === backup.id).metadata;
  await store.save(rows);
  const restored = new OperationLedger(store);
  await assert.rejects(restored.begin(backup.id), {code:"CONFIRMATION_REQUIRED"});
  assert.equal(restored.get(backup.id).attempts, 0);
  assert.equal(restored.get(source.id).state, "outcome_unknown");
});
test("a fresh claim cannot reuse an unrelated operation as a replacement", async () => {
  const ledger = new OperationLedger();
  await ledger.create(request);
  await assert.rejects(ledger.create({...request, metadata:{replacementFor:"other"}}),
    {code:"IDEMPOTENCY_CONFLICT"});
});
test("a replacement can retry with fresh approval and its retired source after reload", async () => {
  const store = sharedStore();
  const ledger = new OperationLedger(store);
  const source = await ledger.create(request);
  await ledger.confirm(source.id);
  await ledger.begin(source.id);
  const notSent = op => ledger.markNotStarted(op.id, {provider:op.provider, serviceId:op.serviceId,
    idempotencyKey:op.idempotencyKey, kind:"not_sent", checkedAt:new Date().toISOString(),
    evidence:"Transmission never started"});
  const reviewed = await notSent(source);
  const backup = await ledger.create({...request, provider:"backup", idempotencyKey:"new",
    metadata:{replacementFor:source.id}});
  await ledger.confirm(backup.id);
  await ledger.begin(backup.id, reviewed);
  await notSent(backup);
  const restored = new OperationLedger(store);
  await restored.ready();
  const retired = restored.get(source.id);
  await assert.rejects(restored.begin(backup.id, retired), {code:"CONFIRMATION_REQUIRED"});
  await restored.approveRetry(backup.id);
  await assert.rejects(restored.begin(backup.id), {code:"STALE_OPERATION"});
  const retry = await restored.begin(backup.id, retired);
  assert.equal(retry.attempts, 2);
  assert.equal(retry.idempotencyKey, backup.idempotencyKey);
  assert.deepEqual(restored.get(source.id), retired);
});
test("refresh drops disappeared rows and rejects a fabricated success", async () => {
  const store = sharedStore();
  const ledger = new OperationLedger(store);
  const row = await ledger.create(request);
  await store.save([]);
  await ledger.refresh();
  assert.deepEqual(ledger.all(), []);
  await store.save([{...row, state:"succeeded"}]);
  await assert.rejects(ledger.refresh(), {code:"INVALID_HISTORY"});
  assert.deepEqual(ledger.all(), []);
});
test("a restored receipt must still match the completed attempt", async () => {
  const store = sharedStore();
  const ledger = new OperationLedger(store);
  const op = await ledger.create(request);
  await ledger.confirm(op.id);
  await ledger.begin(op.id);
  const row = await ledger.markSucceeded(op.id, {...request, kind:"receipt", reference:"R1",
    checkedAt:new Date().toISOString(), evidence:"Matching record"});
  await new OperationLedger(store).ready();
  row.proof.idempotencyKey = "other";
  await store.save([row]);
  await assert.rejects(ledger.refresh());
  assert.deepEqual(ledger.all(), []);
});
test("snapshot the request before waiting for storage and reject an empty intent key", async () => {
  const ledger = new OperationLedger();
  const input = { ...request, request: { slot: "11:00" } };
  const created = ledger.create(input);
  input.request.slot = "22:00";
  assert.equal((await created).request.slot, "11:00");
  await assert.rejects(ledger.create({ ...input, idempotencyKey: "" }), {code:"INVALID_REQUEST"});
});

test("absence evidence must be meaningful, current and specific to the attempt", async () => {
  const ledger = new OperationLedger(undefined, fixedClock);
  const op = await ledger.create(request);
  await ledger.confirm(op.id);
  for (const attempt of [1,2]) {
    await ledger.begin(op.id);
    await ledger.markUnknown(op.id);
    await ledger.startVerification(op.id);
    for (const invalid of [{evidence:"        "},{checkedAt:"2100-01-01T00:00:00Z"},{checkedAt:"1998-01-01T00:00:00Z"},{attempt:attempt-1}]) {
      await assert.rejects(ledger.verifyAbsent(op.id, proof("absence",op,{attempt,...invalid})),{code:"INVALID_PROOF"});
    }
    if(attempt===1){
      await ledger.verifyAbsent(op.id, proof("absence",op,{attempt}));
      await ledger.approveRetry(op.id);
    }else{
      await assert.rejects(ledger.verifyAbsent(op.id, proof("absence",op)),{code:"INVALID_PROOF"});
    }
  }
});
for (const concurrent of [true, false]) {
  test(`H3: only one sender, concurrent=${concurrent}`, async () => {
    const store = sharedStore();
    const a = new OperationLedger(store, fixedClock);
    const b = new OperationLedger(store, fixedClock);
    const op = await a.create(request);
    await a.confirm(op.id);
    await b.ready();
    assert.deepEqual(a.get(op.id), b.get(op.id));
    const sends = [];
    async function send(ledger) {
      const claimed = await ledger.begin(op.id);
      sends.push(claimed.id);
      await ledger.markSucceeded(op.id, proof("receipt", claimed));
    }
    const first = send(a);
    if (!concurrent) await first;
    const outcomes = await Promise.allSettled([first, send(b)]);
    assert.deepEqual(sends, [op.id]);
    assert.equal(outcomes.filter(entry => entry.status === "fulfilled").length, 1);
    await b.create({ ...request, idempotencyKey: "other" });
    const restored = new OperationLedger(store);
    await restored.ready();
    assert.equal(restored.all().length, 2);
    assert.equal(restored.get(op.id).state, "succeeded");
  });
}
test("H3: no ephemeral claim on IndexedDB failure", async () => {
  const ledger = new OperationLedger(createIndexedDbStorage());
  await assert.rejects(ledger.create(request), /IndexedDB/);
  assert.deepEqual(ledger.all(), []);
});

test("racing creates reuse one intent and reject divergent requests", async () => {
  const store = sharedStore();
  const a = new OperationLedger(store);
  const b = new OperationLedger(store);
  const [first, second] = await Promise.all([a.create(request), b.create(request)]);
  assert.equal(first.id, second.id);
  await assert.rejects(b.create({ ...request, serviceId: "other" }), { code: "IDEMPOTENCY_CONFLICT" });
});

test("failure to commit grants no send and preserves the previous snapshot", async () => {
  const store = sharedStore();
  const ledger = new OperationLedger(store);
  const op = await ledger.create(request);
  const confirmed = await ledger.confirm(op.id);
  store.save = async () => { throw new Error("storage full"); };
  await assert.rejects(ledger.begin(op.id), /storage full/);
  assert.deepEqual(ledger.get(op.id), confirmed);
});

test("reload and delayed evidence from a previous verification cycle", async () => {
  const store = sharedStore();
  const a = new OperationLedger(store, fixedClock);
  const op = await a.create(request);
  await a.confirm(op.id);
  await a.begin(op.id);
  const b = new OperationLedger(store, fixedClock);
  await b.ready();
  await assert.rejects(b.begin(op.id), { code: "INVALID_TRANSITION" });
  assert.equal((await b.recoverInterrupted(op.id)).state, "outcome_unknown");
  await b.startVerification(op.id);
  await a.refresh();
  await b.recoverInterrupted(op.id);
  await b.startVerification(op.id);
  await assert.rejects(a.verifyAbsent(op.id, proof("absence", op)), { code: "STALE_OPERATION" });
  await b.verifyPresent(op.id, proof("receipt", op));
  await a.refresh();
  assert.equal(a.get(op.id).attempts, 1);
  assert.equal(a.get(op.id).state, "succeeded");
});

test("receipt needs a reference and verification cannot be discarded as failed", async () => {
  const { ledger, op } = await prepared();
  await ledger.confirm(op.id);
  await ledger.begin(op.id);
  await ledger.markUnknown(op.id);
  await ledger.startVerification(op.id);
  await assert.rejects(ledger.verifyPresent(op.id, proof("receipt", op, { reference: " " })), { code: "INVALID_PROOF" });
  await assert.rejects(ledger.markFailed(op.id, "lookup failed"), { code: "INVALID_TRANSITION" });
  await ledger.verificationUnavailable(op.id);
  assert.equal(ledger.get(op.id).state, "outcome_unknown");
});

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

test("revoked absence blocks even a previously approved retry", async () => {
  const {ledger,op}=await prepared();
  await ledger.confirm(op.id);
  await ledger.begin(op.id);
  await ledger.markUnknown(op.id);
  await ledger.startVerification(op.id);
  await ledger.verifyAbsent(op.id,proof("absence",op));
  await ledger.approveRetry(op.id);
  assert.equal((await ledger.revokeRetry(op.id)).state,"outcome_unknown");
  await assert.rejects(ledger.begin(op.id),{code:"INVALID_TRANSITION"});
  await assert.rejects(ledger.approveRetry(op.id),{code:"INVALID_TRANSITION"});
});

test("each retry requires fresh consent after the latest absence check", async () => {
  const { ledger, op } = await prepared();
  await ledger.confirm(op.id);
  const sends = [];
  const dispatch = async () => {
    const claimed = await ledger.begin(op.id);
    sends.push([claimed.idempotencyKey, claimed.attempts]);
  };
  await dispatch();
  for (const attempt of [2, 3]) {
    await ledger.markUnknown(op.id);
    await ledger.startVerification(op.id);
    await ledger.verifyAbsent(op.id, proof("absence", op, { attempt: attempt - 1 }));
    await assert.rejects(dispatch(), { code: "CONFIRMATION_REQUIRED" });
    assert.equal(ledger.get(op.id).attempts, attempt - 1);
    await ledger.approveRetry(op.id);
    await dispatch();
    await assert.rejects(dispatch(), { code: "INVALID_TRANSITION" });
    assert.equal(sends.length, attempt);
    assert.deepEqual(sends.at(-1), [op.idempotencyKey, attempt]);
  }
});

for (const stage of ["approve","claim"]) {
  for (const kind of ["not_sent","absence"]) {
    test("reject damaged " + kind + " evidence at " + stage, async () => {
      const storage = sharedStore();
      const ledger = new OperationLedger(storage, fixedClock);
      const op = await ledger.create(request);
      await ledger.confirm(op.id);
      await ledger.begin(op.id);
      if (kind === "absence") {
        await ledger.markUnknown(op.id);
        await ledger.startVerification(op.id);
        await ledger.verifyAbsent(op.id,proof(kind,op));
      } else await ledger.markNotStarted(op.id,proof(kind,op));
      if (stage === "claim") await ledger.approveRetry(op.id);
      const [original] = await storage.load();
      for (const patch of [null,{provider:"other"},{serviceId:"other"},{attempt:0},{idempotencyKey:"other"},{checkedAt:"2026-01-01T00:00:00Z"}]) {
        await storage.save([{...original,proof:patch && {...original.proof,...patch}}]);
        const restored = new OperationLedger(storage, fixedClock);
        await restored.ready();
        assert.equal(restored.safeToRetry(op.id), false);
        await assert.rejects(stage === "approve" ? restored.approveRetry(op.id) : ledger.begin(op.id),{code:"INVALID_PROOF"});
        assert.equal((await storage.load())[0].attempts,1);
      }
    });
  }
}

test("do not claim a changed request under previous consent",async()=>{
  const storage = sharedStore();
  const ledger = new OperationLedger(storage);
  const op = await ledger.create({...request,request:{session:"morning"}});
  await ledger.confirm(op.id);
  const rows = await storage.load();
  rows[0].request.session="evening";
  await storage.save(rows);
  await assert.rejects(ledger.begin(op.id),{code:"STALE_OPERATION"});
  assert.equal((await storage.load())[0].attempts,0);
});

for (const retry of [false,true]) test("reload preserves consent scope, retry="+retry, async()=>{
  const storage=sharedStore();
  const ledger=new OperationLedger(storage,fixedClock);
  const op=await ledger.create({...request,request:{session:"morning"}});
  await ledger.confirm(op.id);
  if(retry){
    await ledger.begin(op.id);
    await ledger.markNotStarted(op.id,proof("not_sent",op));
    await ledger.approveRetry(op.id);
  }
  const original=await storage.load();
  for(const field of ["request","provider","serviceId","idempotencyKey","approvedIntent"]){
    const changed=structuredClone(original);
    if(field==="approvedIntent") delete changed[0][field];
    else changed[0][field]=field==="request"?{session:"evening"}:"different";
    await storage.save(changed);
    const restored=new OperationLedger(storage,fixedClock);
    if (field === "provider" || field === "idempotencyKey") {
      await assert.rejects(restored.ready(), {code:"INVALID_HISTORY"});
      await assert.rejects(restored.begin(op.id), {code:"INVALID_HISTORY"});
      continue;
    }
    await restored.ready();
    await assert.rejects(restored.begin(op.id),{code:"CONFIRMATION_REQUIRED"});
    assert.equal((await storage.load())[0].attempts,Number(retry));
  }
  await storage.save(original);
  const restored=new OperationLedger(storage,fixedClock);
  assert.equal((await restored.begin(op.id)).attempts,Number(retry)+1);
});
test("two ledgers can start only one replacement and retire the original", async () => {
  const store = sharedStore();
  const a = new OperationLedger(store);
  const op = await a.create(request);
  await a.confirm(op.id);
  await a.begin(op.id);
  const ids = [];
  for (const provider of ["B","C"]) {
    const row = await a.create({...request, provider, idempotencyKey:provider, metadata:{replacementFor:op.id}});
    await a.confirm(row.id);
    ids.push(row.id);
  }
  const unknown = await a.markUnknown(op.id);
  await assert.rejects(a.begin(ids[0], unknown), {code:"STALE_OPERATION"});
  const shared = sharedStore(); const safe = new OperationLedger(shared);
  // Use a separate history for the proven non-transmission path.
  const source = await safe.create(request);
  await safe.confirm(source.id);
  await safe.begin(source.id);
  const original = await safe.markNotStarted(source.id, {...request, kind:"not_sent",
    checkedAt:new Date().toISOString(), evidence:"Transmission never started"});
  const replacements = [];
  for (const provider of ["B","C"]) {
    const row = await safe.create({...request, provider, idempotencyKey:provider, metadata:{replacementFor:source.id}});
    await safe.confirm(row.id);
    replacements.push(row.id);
  }
  const other = new OperationLedger(shared);
  await other.ready();
  const results = await Promise.allSettled([safe.begin(replacements[0],original), other.begin(replacements[1],original)]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  await other.refresh();
  assert.equal(other.get(source.id).events.at(-1).type,"superseded");
  await assert.rejects(other.approveRetry(source.id), {code:"INVALID_TRANSITION"});
  assert.equal(other.all().filter(r=>r.state==="in_progress").length,1);
});

test("a damaged scope cannot hide an unknown operation during preparation", async () => {
  const storage = sharedStore();
  const ledger = new OperationLedger(storage);
  const op = await ledger.create(request);
  await ledger.confirm(op.id);
  await ledger.begin(op.id);
  await ledger.markUnknown(op.id);
  const [row] = await storage.load();
  await storage.save([{ ...row, idempotencyScope: "damaged" }]);
  await assert.rejects(ledger.create(request), { code: "INVALID_HISTORY" });
  await assert.rejects(new OperationLedger(storage).create(request), { code: "INVALID_HISTORY" });
  assert.equal((await storage.load()).length, 1);
  await storage.save([row, { ...row, id: "another" }]);
  await assert.rejects(new OperationLedger(storage).ready(), { code: "INVALID_HISTORY" });
});
