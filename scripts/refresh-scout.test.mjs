import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {observe,retrieve,source,extract,expected,fingerprint} from "./refresh-scout.mjs";
import {queue,decode,inspect,approve,transact,preview} from "./source-review.mjs";
import {freshness,day} from "../src/lib/freshness.mjs";
import catalog from "../data/verified-opportunities.json" with {type:"json"};
const now=Date.parse("2026-12-30T12:00:00Z");
const row=catalog.opportunities.find(r=>r.id===source.id);
const data={opportunities:[{...row,checkedAt:"2026-12-27",nextCheckAt:"2027-01-26"}]};
const page="LearnEnglish is for adult learners. Can I use LearnEnglish for free? Yes, all the learning materials on LearnEnglish are free of charge. You don't need to have a LearnEnglish account to access them. Can I sign up for a free LearnEnglish account? Yes, if you're aged 18 or over.";
const sample=(html=page,ms=now)=>observe(data,async()=>html,()=>ms);
const ledger=(...samples)=>({samples,approvals:[]});
test("baseline, markup and replay leave full-card verification untouched",async()=>{
  const base=await sample(), state=ledger(base);
  assert.deepEqual(base.facts,expected);
  assert.equal(inspect(data,state,now).state,"baseline");
  const token=inspect(data,state,now).token;
  approve(data,state,token,now);
  approve(data,state,token,now+1);
  assert.equal(state.approvals.length,1);
  assert.equal(data.opportunities[0].checkedAt,"2026-12-27");
  state.samples.push(await sample(page,now+2));
  assert.equal(inspect(data,state,now+2).state,"unchanged");
  assert.throws(()=>approve(data,state,token,now+2),/stale-proposal/);
  assert.equal(queue(data,[],state,now+2).pending,0);
  assert.equal(inspect(data,state,now+2).approvedAt,null);
  const wrapped=await sample("<nav>Menu</nav>"+page.replace("are free","<b>are</b>   free"),now+3);
  assert.equal(wrapped.factsHash,base.factsHash);
  assert.equal(inspect(data,ledger(base,wrapped),now+3).state,"same-facts");
  const copy=structuredClone(data);
  copy.opportunities[0].cost="Paid";
  assert.equal(inspect(copy,state,now).state,"stale-input");
  assert.throws(()=>approve(data,ledger(base),token,now+day),/manual-review/);
});
for(const [name,html,reason] of [
  ["limited trial",page.replace("of charge.","of charge for seven days."),"missing-fact"],
  ["different age context",page.replace("Yes, if you're","Ask us. Discounts if you're"),"missing-fact"],
  ["fee",page.replace("are free of charge","require payment"),"changed"],
  ["missing price",page.replace("free of charge","listed here"),"missing-fact"],
  ["age",page.replace("18","21"),"changed"],
  ["account",page.replace("You don't need to have a LearnEnglish account to access them","Account required for materials"),"changed"],
  ["contradiction",page+" Learning materials are no longer free.","conflict"],
  ["closed",page+" Registration is closed","conflict"],
  ["missing block","<html/>","missing-fact"],
  ["script and comments","<script>"+page+"</script><!--"+page+"-->","missing-fact"]
]) test("retain prior evidence on "+name,async()=>{
  const base=await sample(),state=ledger(base,await sample(html,now+1));
  const result=inspect(data,state,now+1);
  assert.equal(result.state,reason);
  assert(result.diff.length);
  assert.throws(()=>approve(data,state,result.token,now+1));
  assert.equal(state.samples[0].factsHash,fingerprint(expected));
  assert.equal(preview(data,state).reviewDue,true);
  assert.equal(preview(data,state).status,"UNKNOWN");
});
test("reject duplicate IDs and mismatched source before contact",async()=>{
  let calls=0;
  for(const rows of [[row,row],[{...row,sourceUrl:"https://example.org"}]])
    await assert.rejects(observe({opportunities:rows},()=>calls++));
  assert.equal(calls,0);
  assert.equal(extract(page.replace("18","19")).accountAge,19);
});
for(const [name,response] of [
  ...[302,304,403,404,429,500,503].map(status=>["http-"+status,()=>new Response(null,{status})]),
  ["invalid-mime",()=>new Response("x")],
  ["too-large",()=>new Response("x".repeat(1000001),{headers:{"Content-Type":"text/html"}})],
  ["empty",()=>new Response(" ",{headers:{"Content-Type":"text/html"}})],
  ["timeout",()=>{throw new DOMException("timeout","TimeoutError")}],
]) test("retain evidence and log outage "+name,async()=>{
  const failure=await observe(data,url=>retrieve(url,(_,options)=>{
    assert.equal(options.credentials,"omit");assert.equal(options.redirect,"error");return response();
  }),()=>now+1);
  assert.equal(failure.error,name);
  const state=ledger(await sample(),failure);
  assert.equal(inspect(data,state,now+1).state,"unavailable");
  assert.equal(queue(data,[],state,now+1).tasks[0].lastFetchedAt,new Date(now).toISOString());
  state.samples.push(await sample(page,now+2));
  assert.equal(inspect(data,state,now+2).state,"unchanged");
});
test("expiry boundaries and exact deadline during read",async()=>{
  const x={...data.opportunities[0],registrationDeadline:"2026-12-30T14:00:00+02:00"};
  const input={opportunities:[x]};
  let tick=now-1;
  const s=await observe(input,async()=>page,()=>tick++);
  assert.equal(inspect(input,ledger(s),now).state,"manual-review");
  assert.equal(freshness(x,now-1).reason,"deadline-near");
  assert.equal(freshness(x,now).reason,"deadline-passed");
  const boundary=Date.parse("2027-01-26");
  assert.equal(freshness(data.opportunities[0],boundary-1).reason,null);
  assert.equal(freshness(data.opportunities[0],boundary).reason,"review-due");
  for(const invalid of [{checkedAt:"2027-01-01"},{checkedAt:"2026-02-29"},{deadline:"2026-12-31"},{deadline:"2026-12-31T12:00"}])
    assert.equal(freshness({...x,...invalid},now).reason,"invalid-date");
});
test("one task retains all linked records with separate owners and due dates",()=>{
  const signal={id:"test",catalogId:row.id,title:{en:"Signal"},checkedAt:"2026-12-01",reviewBy:"2026-12-30",
    evidence:[{url:source.url+"?utm_source=x"},{url:source.url+"#FAQ"}]};
  const result=queue(data,[signal],ledger(),now);
  assert.deepEqual([result.uniqueSources,result.records,result.pending],[1,2,1]);
  assert.equal(result.tasks[0].records.length,2);
  assert.equal(result.tasks[0].reviewer,null);
});
test("reviewers are assigned only to matching sources and cannot approve evidence",async()=>{
  const state=ledger(await sample());
  const result=queue(data,[],state,now,{[source.url]:"scout-team"});
  assert.equal(result.tasks[0].reviewer,"scout-team");
  assert.equal(result.pending,1);
  assert.equal(state.approvals.length,0);
  assert.equal(queue(data,[],state,now,{"https://example.org/":"other"}).tasks[0].reviewer,null);
});
test("invalid reviewer maps cannot silently unassign a source",()=>{
  for(const bad of [null,[],{[source.url]:""},{[source.url]:"a@b.c"},{[source.url+"#faq"]:"lead"}])
    assert.throws(()=>queue(data,[],ledger(),now,bad),/invalid-reviewers/);
});
test("exclusive writer, interrupted refresh, conflict and corrupted snapshot",async t=>{
  const dir=await mkdtemp(join(tmpdir(),"sb-review-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=join(dir,"input.json"),path=join(dir,"review.json");
  await writeFile(file,JSON.stringify(data));
  const run=fn=>transact(dir,fn,file);
  await run(async(_,state)=>{
    await assert.rejects(run(()=>{}),{code:"EEXIST"});
    state.samples.push(await sample());
  });
  const before=await readFile(path,"utf8");
  await assert.rejects(run(async(_,state)=>{state.samples=[];throw Error("interrupted")}));
  await assert.rejects(run(async(_,state)=>{state.samples=[];await writeFile(file,JSON.stringify(data)+" ")}),/inputs-changed/);
  assert.equal(await readFile(path,"utf8"),before);
  await writeFile(path,before.replace("free","other"));
  await assert.rejects(run(()=>{}),/invalid-state/);
  await writeFile(path,before);
  assert.equal(decode(await readFile(path,"utf8")).samples.length,1);
});
