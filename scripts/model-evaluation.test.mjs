import test from "node:test";
import assert from "node:assert/strict";
import {cases,evaluate,score} from "./model-evaluation.mjs";
import {parseOpportunityQuery} from "../src/lib/opportunity-search.mjs";

test("international parser retains every benchmark constraint",()=>{
  for (const item of cases.filter(row=>row.expected.tags)) {
    const parsed=parseOpportunityQuery(item.text);
    assert.deepEqual(parsed.keywords,[],item.id);
    assert.ok(score(item,{tags:parsed.required}),item.id);
  }
});

test("funding cannot establish intake, eligibility or a quote",()=>{
  const item=cases.find(row=>row.id==="grant");
  for(const change of [{intake:"open"},{price:"free"},{eligible:true},{evidence:"Invented"}])
    assert.equal(score(item,{...item.expected,...change}),false);
});

test("evaluation isolates failures and never sends the answer key",async()=>{
  let index=0;
  const rows=await evaluate({port:1234,name:"fixture"},async(url,options)=>{
    const item=cases[index++];
    assert.equal(url,"http://127.0.0.1:1234/v1/chat/completions");
    assert.equal(options.redirect,"error");
    assert.deepEqual(JSON.parse(options.body).messages.map(m=>m.content),[item.task,item.text]);
    if(index===1) throw Error("offline");
    return Response.json({model:"fixture",choices:[{finish_reason:"stop",
      message:{content:index===2?"malformed":JSON.stringify(index===3?{}:item.expected)}}]});
  });
  assert.equal(rows.length,cases.length);
  assert.deepEqual(rows.slice(0,3).map(r=>r.result),["transport-error","invalid-output","incorrect"]);
  assert.ok(rows.slice(3).every(r=>r.result==="pass"));
  assert.deepEqual(rows.at(-1).fields,["intake","price","evidence"]);
});

test("a correct quote cannot compensate for a false opening",async()=>{
  const rows=await evaluate({port:1234,name:"fixture",examples:true},async(_,options)=>{
    const messages=JSON.parse(options.body).messages;
    const item=cases.find(row=>row.text===messages.at(-1).content);
    assert.equal(messages.length,4);
    return Response.json({model:"fixture",choices:[{finish_reason:"stop",
      message:{content:JSON.stringify({...item.expected,intake:"open"})}}]});
  });
  const grant=rows.find(row=>row.id==="grant");
  assert.equal(grant.result,"incorrect");
  assert.deepEqual(grant.fields,["price","evidence"]);
});
