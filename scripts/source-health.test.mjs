import test from "node:test";
import assert from "node:assert/strict";
import {searchPublications} from "../api/search.js";
import {sourceProof} from "../api/evidence.js";
import {failureCode} from "../src/lib/source-failure.mjs";

test("transient publication errors get one retry under the same deadline",async()=>{
  const seen=new Map();
  const result=await searchPublications("english",{fetchImpl:async(url,init)=>{
    if(!seen.has(url)){
      seen.set(url,init.signal);
      return new Response(null,{status:502});
    }
    if(seen.get(url)!==init.signal)throw Error("deadline changed");
    seen.delete(url);
    return new Response(null,{status:504});
  }});
  assert.equal(result.sources.length,6);
  assert.equal(seen.size,0);
  assert.ok(result.sources.every(s=>s.reason==="http_504"));
});

test("never retry access denial, rate limits or explicit publisher backoff",async()=>{
  for(const status of [403,429,503]){
    let calls=0;
    await searchPublications("english",{fetchImpl:async()=>{
      calls++;
      return new Response(null,{status,headers:status===503?{"Retry-After":"60"}:{}});
    }});
    assert.equal(calls,6);
  }
});

test("source diagnostics distinguish upstream rejection without exposing content",async()=>{
  const denied=async()=>new Response("private response",{status:403});
  const result=await searchPublications("english",{fetchImpl:denied});
  assert.equal(result.sources.length,6);
  assert.ok(result.sources.every(s=>s.status==="unavailable" && s.reason==="http_403"));
  await assert.rejects(sourceProof("british-council-free-english",denied),e=>failureCode(e)==="http_403");
  assert.equal(failureCode(Error("private response")),"network");
  assert.equal(failureCode(new DOMException("private","TimeoutError")),"timeout");
  assert.equal(failureCode(new SyntaxError("private")),"parse");
});

test("network diagnostics are bounded even with nested errors",()=>{
  for(const [code,expected] of [["ECONNRESET","connection_closed"],["EAI_AGAIN","dns"],["CERT_HAS_EXPIRED","tls"],["PRIVATE","network"]]){
    assert.equal(failureCode(new TypeError("fetch failed",{cause:{code}})),expected);
  }
});
import snapshot from "../data/publication-snapshot.json" with {type:"json"};
import {publicationBackup,evidenceBackup} from "../src/lib/publication-backup.mjs";

test("backup is scoped to the failed publisher, topic and time",()=>{
  const now=Date.parse(snapshot.retrievedAt);
  const sources=[{source:"Foreigners in Vilnius",status:"unavailable",reason:"http_403"},{source:"Vilnius",status:"ok"}];
  const saved=publicationBackup("support",sources,now);
  assert.ok(saved.results.length>0);
  assert.ok(saved.results.every(row=>row.source==="Foreigners in Vilnius"));
  assert.equal(publicationBackup("english",sources,now).results.length,0);
  assert.equal(publicationBackup("support",sources,now+8*86400000),undefined);
  assert.equal(publicationBackup("support",sources,now-1),undefined);
  assert.equal(publicationBackup("support",[{...sources[0],status:"ok"}],now),undefined);
  for(const reason of ["timeout","http_503","connection_closed","http_429"])
    assert.deepEqual(publicationBackup("support",[{...sources[0],reason}],now),saved);
  for(const reason of ["redirect","tls","invalid_media","http_404"])
    assert.equal(publicationBackup("support",[{...sources[0],reason}],now),undefined);
});
test("evidence backup is pinned and cannot replace a different source",()=>{
  const {id,url,checkedAt}=snapshot.proof;
  const now=Date.parse(checkedAt);
  assert.equal(evidenceBackup(id,url,now).checkedAt,checkedAt);
  assert.equal(evidenceBackup(id,url+"other",now),undefined);
  assert.equal(evidenceBackup("other",url,now),undefined);
  assert.equal(evidenceBackup(id,url,now+31*86400000),undefined);
});
test("evidence never follows redirects and reports them separately",async()=>{
  let calls=0;
  await assert.rejects(sourceProof(snapshot.proof.id,async(url,init)=>{
    ++calls;
    assert.equal(init.redirect,"manual");
    assert.equal(init.headers["Accept-Encoding"],"identity");
    return new Response(null,{status:302,headers:{Location:"https://other.invalid/private"}});
  }),e=>failureCode(e)==="source_redirected");
  assert.equal(calls,1);
});

import handleEvidence from "../api/evidence.js";
import handleSearch from "../api/search.js";
test("failed upstream reads cannot inflate live results or refresh verification dates",async t=>{
  t.mock.method(globalThis,"fetch",async()=>new Response(null,{status:403}));
  t.mock.method(Date,"now",()=>Date.parse(snapshot.retrievedAt)+1000);
  const out={setHeader(){},end(s){this.body=JSON.parse(s);}};
  await handleEvidence({method:"GET",url:"/api/evidence?id="+snapshot.proof.id},out);
  assert.equal(out.statusCode,200);
  assert.equal(out.body.snapshot,true);
  assert.equal(out.body.stage,"headers");
  assert.equal(out.body.checkedAt,snapshot.proof.checkedAt);
  await handleSearch({method:"GET",url:"/api/search?topic=support"},out);
  assert.equal(out.body.results.length,0);
  assert.ok(out.body.sources.every(source=>source.status==="unavailable"&&source.count===0));
  assert.ok(out.body.snapshot.results.length);
});
