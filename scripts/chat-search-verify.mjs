// Recalculate the score from captured Chrome traffic, action output and DOM.
// Do not use the test runner's chosen ID to determine the model's selection.
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {model,digest} from "./local-model.mjs";
import cases from "./qwen-search.json" with {type:"json"};
import catalog from "../data/verified-opportunities.json" with {type:"json"};
const phase=process.argv[2]??"final";
assert(/^[a-z0-9_-]+$/i.test(phase));
const dir="coverage/chat100/"+phase+"/";
const action="website_search_verified_opportunities";
const ids=new Set(),responses=new Set(),rows=[];
const unique=(set,key)=>{assert(key&&!set.has(key),"Missing or reused ID");set.add(key)};
assert.equal(new Set(cases.map(c=>c.id)).size,100);
assert.equal(new Set(cases.map(c=>c.query)).size,100);
const sources=new Map(catalog.opportunities.map(o=>[o.id,o]));
for(const c of cases){
  const path=dir+c.id+".json";
  const row={...c};
  rows.push(row);
  if(!existsSync(path)){row.error="Missing record";continue}
  try{
    const r=JSON.parse(readFileSync(path,"utf8"));
    for(const k of Object.keys(c))assert.equal(r[k],c[k]);
    assert.deepEqual(r.blocked,[]);
    assert.deepEqual(r.errors,[]);
    assert.equal(r.model,model);
    assert.equal(r.digest,digest);
    assert.equal(r.calls.length,2);
    const [first,rank]=r.calls;
    for(const turn of r.calls){
      unique(responses,turn.response);
      assert.equal(turn.model,model);
      assert(turn.usage.prompt_tokens>0&&turn.usage.completion_tokens>0);
    }
    assert.equal(r.spans.length,2);
    assert(r.spans.every(s=>s.verifiedReal===true&&!s.mock&&s.respModel===model));
    assert.deepEqual(r.spans[0].toolCalls,[action]);
    assert.deepEqual(r.spans[1].toolCalls,[]);
    assert.deepEqual(first.tools,[action]);
    assert.equal(first.message.tool_calls.length,1);
    const call=first.message.tool_calls[0];
    unique(ids,call.id);
    row.callId=call.id;
    assert.equal(call.function.name,action);
    assert(first.messages.at(-1).content.endsWith(c.query));
    assert.equal(r.executions.length,1);
    const {args,result}=r.executions[0];
    assert.deepEqual(args,JSON.parse(call.function.arguments));
    assert.equal(args.city,"Vilnius");
    assert.equal(args.interest,"all");
    row.verbatim=args.query===c.query;
    assert.equal(result.simulated,false);
    assert.equal(result.liveWebSearch,false);
    assert.equal(rank.metadata.tool_call_id,call.id);
    const top=result.results.slice(0,3);
    const entries=top.map(({title,provider},i)=>"ABC"[i]+". "+title+" ("+provider+")");
    assert.deepEqual(JSON.parse(rank.messages.at(-1).content),{query:c.query,entries});
    assert.equal(rank.grammar,"root ::= ["+"ABC".slice(0,top.length)+"X]");
    assert.equal(new Set(top.map(x=>x.id)).size,top.length);
    row.top=top.map(t=>t.id);
    row.hit=c.target?row.top.includes(c.target):!top.length;
    const letter=rank.message.content.trim();
    const picked=top["ABC".indexOf(letter)];
    row.selected=picked?.id??null;
    assert(letter==="X"||(/^[ABC]$/.test(letter)&&picked));
    assert(r.answer.includes("· "+letter));
    if(picked){
      const source=sources.get(picked.id);
      assert.equal(picked.sourceUrl,source.sourceUrl);
      assert.equal(picked.checkedAt,source.checkedAt);
      assert(picked.sourceUrl.startsWith("https://"));
      assert(r.answer.includes(picked.title)&&r.answer.includes(picked.checkedAt));
      assert(r.links.includes(picked.sourceUrl)||r.answer.includes(picked.sourceUrl));
      if(picked.matchReason)assert(r.answer.includes(picked.matchReason));
    }
    if(!c.target)assert(!top.length&&letter==="X"&&r.answer.includes(result.summary));
    if(c.id==="ru14")assert(r.answer.includes("Участие работодателя не подтверждено"));
    row.evidence=true;
    assert.equal(row.selected,c.target);
    assert(!r.error,r.error);
    row.pass=true;
  }catch(e){row.error=e.message.slice(0,180)}
}
const stats={};
for(const language of ["all","en","ru"]){
  const group=rows.filter(r=>language==="all"||r.language===language);
  stats[language]=Object.fromEntries(["verbatim","hit","evidence","pass"].map(k=>[k,group.filter(r=>r[k]).length]));
}
const sha256=createHash("sha256").update(JSON.stringify(cases)).digest("hex");
console.table(stats);
console.log("Distinct model responses",responses.size,"tool calls",ids.size);
const failures=rows.filter(r=>!r.pass);
console.log("Failures",failures.filter(r=>r.error!=="Missing record").map(r=>[r.id,r.error]).slice(0,8));
if(!failures.some(r=>r.error==="Missing record"))writeFileSync(dir+"verified.json",JSON.stringify({sha256,stats,responses:responses.size,tools:ids.size,rows},null,2));
if(failures.length)process.exitCode=1;
