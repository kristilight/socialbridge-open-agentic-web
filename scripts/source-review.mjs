import {mkdir,readFile,open,rename,unlink,realpath,lstat} from "node:fs/promises";
import {resolve,join,relative,isAbsolute,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {randomUUID} from "node:crypto";
import {binding,source,observe,fingerprint,classify} from "./refresh-scout.mjs";
import {searchOpportunities} from "../src/lib/opportunity-search.mjs";
import {freshness,day} from "../src/lib/freshness.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const file=join(root,"data","verified-opportunities.json");
const safe=new Set(["baseline","unchanged","same-facts"]);

function canonical(url) {
  const u=new URL(url);
  if(u.protocol!=="https:" || u.username || u.password) throw Error("unsafe-source");
  u.hash="";
  for(const key of [...u.searchParams.keys()]) if(/^utm_|^(gclid|fbclid)$/i.test(key)) u.searchParams.delete(key);
  return u.href;
}

export function inspect(catalog,state,now=Date.now(),index=state.samples.length-1) {
  const sample=state.samples[index];
  if (!sample) return null;
  const previous=state.samples.slice(0,index).reverse().find(x=>x.facts && x.version===sample.version && x.binding===sample.binding);
  const assessment=classify(binding(catalog),sample,previous,now);
  const token=fingerprint(sample);
  const accepted=state.approvals.find(x=>x.token===token);
  const last=state.approvals.at(-1);
  const anchor=last ? state.samples.findIndex(s=>fingerprint(s)===last.token) : -1;
  // Do not renew a manual review when identical evidence is observed again.
  const covered=anchor>=0 && anchor<=index && safe.has(assessment.state) &&
    state.samples.slice(anchor,index+1).every(s=>s.version===sample.version && s.binding===sample.binding &&
      s.pageHash===sample.pageHash && s.factsHash===sample.factsHash);

  return {token,sample,...assessment,covered,approvedAt:accepted?.at??null};
}

// A proposed restriction is visible in an isolated review, never pushed to a live user.
export function preview(catalog,state) {
  const latest=inspect(catalog,state);
  if (!latest) throw Error("missing-sample");
  const row=structuredClone(binding(catalog));
  if(!safe.has(latest.state)) row.reviewRequired=true;
  const {match,matchReason,status,enrollment,reviewDue}=searchOpportunities([row],"").results[0];
  return {id:row.id,checkedAt:row.checkedAt,match,matchReason,status,enrollment,reviewDue,observation:latest.state};
}

export function approve(catalog,state,token,now=Date.now()) {
  const current=inspect(catalog,state,now);
  if (!current || current.token!==token) throw Error("stale-proposal");
  if (current.approvedAt || current.covered) return;
  const time=Date.parse(current.sample.fetchedAt);
  if (!safe.has(current.state) || !(time<=now && now-time<day)) throw Error("manual-review-required");
  state.approvals.push({token,at:new Date(now).toISOString(),scope:"FAQ facts only"});
}

export function queue(catalog,signals,state,now=Date.now(),reviewers={}) {
  if (!reviewers || typeof reviewers!=="object" || Array.isArray(reviewers))
    throw Error("invalid-reviewers");
  for (const [url,alias] of Object.entries(reviewers)) {
    let normalized;
    try { normalized=canonical(url); } catch { throw Error("invalid-reviewers"); }
    if (normalized!==url || typeof alias!=="string" || !/^[a-z][a-z0-9_-]{0,31}$/.test(alias))
      throw Error("invalid-reviewers");
  }
  const tasks=new Map(), latest=inspect(catalog,state,now);
  const ids=new Set();
  const lastFetch=state.samples.findLast(s=>s.fetchedAt);
  const lastApproval=state.approvals.at(-1);
  const lastFactChange=state.samples.findLast((s,i)=>{
    if(!s.facts) return false;
    const prev=state.samples.slice(0,i).findLast(x=>x.facts && x.version===s.version && x.binding===s.binding);
    return prev && prev.factsHash!==s.factsHash;
  });
  for(const [kind,rows] of [["directory",catalog.opportunities],["scout",signals]]) {
    for(const row of rows) {
      const key=kind+":"+row.id;
      if (!row.id || ids.has(key)) throw Error("duplicate-id");
      ids.add(key);
      const urls=kind==="scout"?row.evidence.map(e=>e.url):[row.sourceUrl,row.relatedUrl].filter(Boolean);
      const policy=freshness(row,now);
      for(const url of new Set(urls.map(canonical))) {
        const task=tasks.get(url)??{url,host:new URL(url).hostname,owner:url===source.url?source.owner:null,
          reviewer:Object.hasOwn(reviewers,url)?reviewers[url]:null,
          priority:3,records:[],reasons:[],status:"scheduled",action:"Recheck on due date"};
        task.records.push({key,title:row.title.en??row.title,provider:row.provider??row.executor??null,
          catalogId:row.catalogId??null,checkedAt:row.checkedAt,...policy});
        if(policy.reason) {
          task.priority=Math.min(task.priority,policy.reason==="review-due"?2:1);
          task.reasons.push(policy.reason);
        }
        tasks.set(url,task);
      }
    }
  }
  for(const task of tasks.values()) {
    if(task.url===source.url && latest) {
      task.observation=latest;
      task.lastFetchedAt=lastFetch?.fetchedAt??null;
      task.lastDetectedFactChange=lastFactChange?.fetchedAt??null;
      task.lastManualApproval=lastApproval??null;
      const failed=!safe.has(latest.state);
      const prior=state.samples.at(-2);
      if(failed || !latest.covered) {
        task.priority=Math.min(task.priority,failed && (!latest.sample.error || prior?.error)?1:2);
        task.reasons.push(failed?latest.state:"awaiting-fact-review");
      }
    }
    task.reasons=[...new Set(task.reasons)];
    task.firstDueAt=task.records.map(r=>r.dueAt).sort()[0];
    if(task.reasons.length) {
      task.status="pending";
      task.action=task.reasons.includes("unavailable")?"Retry later. Keep previous evidence":
        "Inspect each claim and deadline against its official source";
    }
  }
  const list=[...tasks.values()].sort((a,b)=>a.priority-b.priority || String(a.firstDueAt).localeCompare(String(b.firstDueAt)) || a.url.localeCompare(b.url));
  return {records:ids.size,uniqueSources:list.length,pending:list.filter(t=>t.status==="pending").length,tasks:list};
}

async function read(path) {
  try {
    if (!(await lstat(path)).isFile()) throw Error("not-a-file");
    return await readFile(path,"utf8");
  } catch(e) { if(e.code==="ENOENT") return null; throw e; }
}

export function decode(raw) {
  if(raw===null) return {samples:[],approvals:[]};
  const {data,checksum}=JSON.parse(raw);
  if(!data || fingerprint(data)!==checksum || !Array.isArray(data.samples) || !Array.isArray(data.approvals))
    throw Error("invalid-state");
  for(const s of data.samples) {
    if(s.id!==source.id || s.url!==source.url || !Number.isFinite(Date.parse(s.attemptAt)) ||
      (s.facts ? s.factsHash!==fingerprint(s.facts) || !Number.isFinite(Date.parse(s.fetchedAt)) : !s.error))
      throw Error("invalid-sample");
  }
  return data;
}

// One private, checksummed ledger. No writes to the catalog, including on approval.
export async function transact(dir,change,sourceFile=file) {
  const path=join(dir,"review.json"), lock=path+".lock", tmp=path+"."+randomUUID()+".tmp";
  const guard=await open(lock,"wx",0o600);
  try {
    const raw=await read(path), original=await readFile(sourceFile,"utf8");
    const catalog=JSON.parse(original), state=decode(raw), before=fingerprint(state);
    const result=await change(catalog,state);
    if(before!==fingerprint(state)) {
      const handle=await open(tmp,"wx",0o600);
      try {
        await handle.writeFile(JSON.stringify({data:state,checksum:fingerprint(state)}));
        await handle.sync();
      } finally {await handle.close()}
      if(await read(path)!==raw || await readFile(sourceFile,"utf8")!==original) throw Error("inputs-changed");
      await rename(tmp,path);
    }
    return result;
  } finally {await guard.close();await unlink(lock)}
}

async function privateDir() {
  const dir=process.env.SB_REVIEW_DIR;
  if(!dir || !isAbsolute(dir)) throw Error("Set SB_REVIEW_DIR to an absolute private directory outside the project");
  const outside=target=>{
    const rel=relative(root,target);
    if(!isAbsolute(rel) && rel!==".." && !rel.startsWith(".."+sep)) throw Error("Review state must stay outside the project");
  };
  outside(resolve(dir));
  await mkdir(dir,{recursive:true});
  const real=await realpath(dir);
  outside(real);
  return real;
}

export async function main(args) {
  const start=performance.now();
  const [mode="--observe",id]=args;
  if(args.length>2 || !["--observe","--queue","--replay","--approve","--preview"].includes(mode) ||
    (id && mode!=="--approve" && mode!=="--replay") || (mode==="--approve" && !id))
    throw Error("Expected --observe | --queue | --preview | --replay [token] | --approve token");
  const dir=await privateDir();
  let result;
  if(mode==="--queue" || mode==="--replay" || mode==="--preview") {
    const catalog=JSON.parse(await readFile(file,"utf8"));
    const state=decode(await read(join(dir,"review.json")));
    if(mode==="--preview") result=preview(catalog,state);
    else if(mode==="--queue") {
      const raw=await read(join(dir,"reviewers.json"));
      let reviewers={};
      try { if(raw!==null) reviewers=JSON.parse(raw.replace(/^\uFEFF/,"")); }
      catch { throw Error("invalid-reviewers"); }
      result=queue(catalog,JSON.parse(await readFile(join(root,"data/scout-signals.json"),"utf8")),state,Date.now(),reviewers);
    }
    else {
      const index=id?state.samples.findIndex(s=>fingerprint(s)===id):state.samples.length-1;
      if(index<0) throw Error("missing-sample");
      result=inspect(catalog,state,Date.now(),index);
    }
  } else result=await transact(dir,async(catalog,state)=>{
    if(mode==="--approve") approve(catalog,state,id);
    else {
      const sample=await observe(catalog);
      if(fingerprint(sample)!==fingerprint(state.samples.at(-1)??null)) state.samples.push(sample);
    }
    return inspect(catalog,state);
  });
  console.log(JSON.stringify({mode,requests:Number(mode==="--observe"),elapsedMs:Math.round(performance.now()-start),...result},null,2));
  if(mode==="--observe" && !safe.has(result.state)) process.exitCode=2;
}
