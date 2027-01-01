import { permitsPeer } from "./peer-policy";
import type { Operation } from "../../packages/openhandoff/index.mjs";

// Only these two synthetic sessions exist in the local receipt demo.
// Neither model prose nor partner files can set the recipient, path or request.
export const sessions = [
  {network:"language_programs", binding:"language_partner", origin:"http://127.0.0.1:4174",
    provider:"Northstar", serviceId:"NS-ENG-01", session:"18:30"},
  {network:"backup_courses", binding:"backup_partner", origin:"http://127.0.0.1:4176",
    provider:"Open Routes", serviceId:"OR-ENG-01", session:"17:00"},
] as const;
export type DemoSession = typeof sessions[number];

export function proposal(event: Record<string,unknown>) {
  if (event.kind!=="remote_call" || event.phase!=="end" || event.status!=="ok" ||
      event.method!=="fetch-and-run-locally" || typeof event.responsePreview!=="string") return;
  const files=event.fetchedUrls as {manifest?:string; hocon?:string}|undefined;
  const text=event.responsePreview;
  return sessions.find(s=>event.network===s.network && event.peerOrigin===new URL(s.origin).host &&
    files?.manifest===s.origin+"/agent-manifest.json" && ["/","/./"].some(prefix=>files.hocon===s.origin+prefix+s.network+".network.json") &&
    text.includes(s.serviceId) && text.includes(s.session));
}

export function intent(s:DemoSession) {
  return {provider:s.provider,serviceId:s.serviceId,
    request:{origin:s.origin,path:"/demo/claim",session:s.session}};
}

export function sessionFor(op:Operation) {
  return sessions.find(s=>s.serviceId===op.serviceId && s.provider===op.provider &&
    JSON.stringify(op.request)===JSON.stringify(intent(s).request));
}

export function isPeerOperation(op:Operation) {
  return sessions.some(s=>s.serviceId===op.serviceId || s.provider===op.provider) ||
    op.request?.path==="/demo/claim";
}

export async function allowed(s:DemoSession) {
  if (!sessions.includes(s) || !["http://127.0.0.1:5173","http://127.0.0.1:5196"].includes(location.origin)) return false;
  const read=async(path:string)=>{
    const r=await fetch(path,{credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(4000)});
    if(!r.ok) throw Error("Policy unavailable");
    return r.json();
  };
  const [links,manifest]=await Promise.all([read("/links.json"),read("/agent-manifest.json")]);
  return links.version===1 && links.networks?.social_helper?.[s.binding]===s.origin+"/"+s.network &&
    permitsPeer(manifest,s.origin);
}

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
// Dedicated application transport. The model and runtime have no write tool.
const transport=globalThis.fetch.bind(globalThis);
export async function exchange(op:Operation,action:"claim"|"check") {
  const s=sessionFor(op);
  if(!import.meta.env.DEV || import.meta.env.MODE!=="local-ai" || !s ||
    op.state!==(action==="claim"?"in_progress":"verifying") || op.attempts!==1 ||
    !uuid.test(op.id) || !uuid.test(op.idempotencyKey) || !(await allowed(s))) throw Error("Invalid demo operation");
  const body={operationId:op.id,key:op.idempotencyKey,serviceId:s.serviceId,session:s.session};
  const response=await transport(s.origin+"/demo/"+action,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
    redirect:"error",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(6000),
  });
  if(response.status!==200 || !response.headers.get("content-type")?.startsWith("application/json") ||
    !/^[1-9]\d{0,3}$/.test(response.headers.get("content-length")??"")) throw Error("Unverified result");
  return verifyReceipt(op,await response.json());
}

export function verifyReceipt(op:Operation,row:Record<string,unknown>) {
  const s=sessionFor(op);
  const started=Date.parse(op.events.find(e=>e.type==="write_started")?.at??"");
  const accepted=Date.parse(String(row.acceptedAt));
  const reference="SB-"+op.id.slice(0,8).toUpperCase();
  if(!s || row.operationId!==op.id || row.key!==op.idempotencyKey || row.serviceId!==s.serviceId ||
    row.session!==s.session || row.reference!==reference || row.accepted!==1 || row.attempts!==1 ||
    !Number.isFinite(started) || !Number.isFinite(accepted) || accepted<started || accepted>Date.now() ||
    new Date(accepted).toISOString()!==row.acceptedAt) throw Error("Mismatched receipt");
  return reference;
}
