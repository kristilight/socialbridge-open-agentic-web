import test from "node:test";
import assert from "node:assert/strict";
import {searchPublications} from "../api/search.js";
import {sourceProof} from "../api/evidence.js";
import {failureCode} from "../src/lib/source-failure.mjs";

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
