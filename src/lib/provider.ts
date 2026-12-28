import type { Operation } from "../../packages/openhandoff/index.mjs";

const key = "socialbridge:simulated-provider:v1";
type RecordRow = Pick<Operation, "provider" | "serviceId" | "idempotencyKey"> &
  { operationId: string; at: string; reference: string; absent?: true; attempt?: number };
type Failure = "unavailable" | "damaged" | "missing" | "mismatch" | "unsupported";
type Lookup = { kind: Failure } | { kind: "receipt"; reference: string } | { kind: "absence" };

function read(): RecordRow[] | Failure {
  let raw;
  try { raw = localStorage.getItem(key); }
  catch { return "unavailable"; }
  if (raw === null) return [];
  let rows;
  try { rows = JSON.parse(raw); }
  catch { return "damaged"; }
  if (!Array.isArray(rows) || !rows.every(row => row &&
    ["provider","serviceId","operationId","idempotencyKey","at"].every(field => typeof row[field]==="string" && row[field].trim()) &&
    Number.isFinite(Date.parse(row.at)) && new Date(row.at).toISOString() === row.at &&
    (row.attempt === undefined || (Number.isSafeInteger(row.attempt) && row.attempt > 0)) &&
    (row.absent === true ? row.reference === "" && row.attempt === 1 :
      row.absent === undefined && typeof row.reference === "string" && row.reference.trim()))) {
    return "damaged";
  }
  return rows;
}

function lookup(rows:RecordRow[], op:Operation): Lookup {
  const related = rows.filter(r=>r.operationId===op.id || r.idempotencyKey===op.idempotencyKey);
  const row=related[0];
  if (!row) return {kind:"missing"};
  const started = op.events.filter(e=>e.type==="write_started").at(-1)?.at;
  if (related.length!==1 || row.operationId!==op.id || row.provider!==op.provider ||
      row.serviceId!==op.serviceId || row.idempotencyKey!==op.idempotencyKey ||
      (row.attempt ?? 1)!==op.attempts || !started || Date.parse(row.at)<Date.parse(started) ||
      Date.parse(row.at)>Date.now()) return {kind:"mismatch"};
  if (row.absent) return { kind: op.metadata?.demoScenario==="lost-before-commit" ? "absence" : "mismatch" };
  if (row.reference!=="SB-"+op.id.slice(0,8).toUpperCase()) return {kind:"mismatch"};
  return {kind:"receipt", reference:row.reference};
}

export function evidence(op:Operation): Lookup {
  if (op.metadata?.demoScenario==="no-verifier") return {kind:"unsupported"};
  const rows=read();
  return Array.isArray(rows) ? lookup(rows,op) : {kind:rows};
}

// The app holds its exclusive Web Lock from claim through the committed ledger update.
export function recordOutcome(op:Operation, reference:string) {
  const rows=read();
  if (!Array.isArray(rows)) throw Error(rows);
  const previous = lookup(rows,op);
  if (previous.kind==="receipt") return previous.reference;
  const prior = rows.find(row=>row.operationId===op.id);
  if (op.attempts===1 ? previous.kind!=="missing" :
      lookup(rows,{...op,attempts:op.attempts-1,events:op.events.slice(0,-1)}).kind!=="absence") {
    throw Error("Provider evidence changed");
  }
  const absent=op.metadata?.demoScenario==="lost-before-commit" && op.attempts===1;
  const row:RecordRow={operationId:op.id,provider:op.provider,serviceId:op.serviceId,
    idempotencyKey:op.idempotencyKey,at:new Date().toISOString(),attempt:op.attempts,
    reference:absent?"":reference,...(absent?{absent:true}:{})};
  localStorage.setItem(key,JSON.stringify([...rows.filter(r=>r!==prior),row]));
  return row.reference;
}
