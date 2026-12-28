import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import cases from "./qwen-search.json" with {type:"json"};
import old from "./search-stress.json" with {type:"json"};
import {model} from "./local-model.mjs";
const dir="coverage/q100/";
const hash=createHash("sha256").update(JSON.stringify(cases)).digest("hex");
const ids=new Set(),calls=new Set();
const rows=[];
function unique(set,key){assert(key&&!set.has(key),key);set.add(key)}
function read(path){return JSON.parse(readFileSync(dir+path+".json","utf8"))}
function inspect(c,phase){
 const r=read(phase+"/"+c.id);
 assert.equal(r.hash,hash);
 assert.equal(r.query,c.query);
 for(const t of [r.first,r.retry,r.final].filter(Boolean)){
  assert.equal(t.model,model);
  assert(t.usage.completion_tokens>0);
  unique(ids,t.id);
 }
 if(!r.receipt){assert(r.error);return {phase,executed:false}}
 const call=(r.retry??r.first).message.tool_calls[0];
 unique(calls,call.id);
 assert.equal(call.function.name,"search_verified_opportunities");
 assert.equal(r.receipt.name,call.function.name);
 assert.equal(call.id,r.receipt.tool_call_id);
 assert.equal(JSON.parse(call.function.arguments).query,r.args.query);
 assert.equal(r.args.language,c.language);
 assert.equal(r.result.simulated,false);
 assert.equal(r.result.liveWebSearch,false);
 const top=r.result.results.slice(0,3);
 assert.deepEqual(JSON.parse(r.receipt.content),top.map(({title,provider,match},i)=>({number:i+1,title,provider,match})));
 assert(top.every(x=>x.checkedAt&&x.sourceUrl.startsWith("https://")));
 const hit=c.target?top.some(x=>x.id===c.target):!top.length;
 const pick=a=>/^[0-3]$/.test(a)&&(c.target?top[+a-1]?.id===c.target:a==="0");
 assert.equal(hit,r.hit);
 const selected=pick(r.final.message.content.trim());
 assert.equal(selected,r.correct);
 const result={phase,executed:true,call:call.id,verbatim:r.args.query===c.query,hit,selected,top:top.map(x=>x.id),answer:r.final.message.content};
 if(phase!=="before"){
  const v=read("review/"+c.id);
  assert.equal(v.callId,call.id);
  assert.equal(v.model,model);
  unique(ids,v.response);
  assert.deepEqual(JSON.parse(v.messages[1].content),{query:c.query,entries:JSON.parse(r.receipt.content)});
  result.reviewed=pick(v.answer);
  result.choice=v.answer;
  const rank=read("rank/"+c.id);
  assert.equal(rank.callId,call.id);
  assert.equal(rank.model,model);
  assert(rank.usage.completion_tokens>0);
  unique(ids,rank.response);
  const entries=top.map(({title,provider},i)=>"ABC"[i]+". "+title+" ("+provider+")");
  assert.deepEqual(JSON.parse(rank.messages[1].content),{query:c.query,entries});
  assert(/^[ABCX]$/.test(rank.answer));
  const bounded=read("bounded/"+c.id);
  assert.equal(bounded.callId,call.id);
  if(!entries.length){
    assert.equal(bounded.empty,true);
    assert.equal(bounded.answer,"X");
    assert(!bounded.response);
  } else {
    assert.equal(bounded.model,model);
    assert(bounded.usage.completion_tokens>0);
    unique(ids,bounded.response);
    assert.deepEqual(bounded.messages,rank.messages);
    assert([...("ABC".slice(0,entries.length)+"X")].includes(bounded.answer));
  }
  result.bounded=pick(String("XABC".indexOf(bounded.answer)));
  result.boundedAnswer=bounded.answer;
  result.rankAnswer=rank.answer;
  result.ranked=pick(String("XABC".indexOf(rank.answer)));
 }
 return result;
}
assert.equal(new Set(cases.map(c=>c.query.toLowerCase())).size,100);
for(const c of cases){
 assert(!old.some(x=>x.query.toLowerCase()===c.query.toLowerCase()));
 const before=inspect(c,"before"),after=inspect(c,"after");
 const final=after.executed?after:inspect(c,"recover");
 rows.push({...c,before,after,final});
}
const stats={};
for(const lang of ["all","en","ru"]){
 const subset=rows.filter(r=>lang==="all"||r.language===lang);
 for(const phase of ["before","after","final"]){
  const count=k=>subset.filter(r=>r[phase][k]).length;
  stats[lang+"-"+phase]=Object.fromEntries(["executed","verbatim","hit","selected","reviewed","ranked","bounded"].map(k=>[k,phase==="before"&&["reviewed","ranked","bounded"].includes(k)?null:count(k)]));
 }
}
console.table(stats);
console.log("Unique model responses",ids.size,"tool calls",calls.size);
console.log("Review failures",rows.filter(r=>!r.final.reviewed).map(x=>x.id));
writeFileSync(dir+"verified.json",JSON.stringify({hash,stats,responses:ids.size,calls:calls.size,rows},null,2));
console.log("Rank failures",rows.filter(r=>!r.final.ranked).map(x=>x.id));
console.log("Bounded failures",rows.filter(r=>!r.final.bounded).map(x=>x.id));
if(rows.some(r=>!r.final.reviewed||!r.final.ranked||!r.final.bounded))process.exitCode=1;
