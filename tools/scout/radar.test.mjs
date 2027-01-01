import test from "node:test";
import assert from "node:assert/strict";
import {scan} from "./radar.mjs";

function source({closed=false,offline=false,name="Supplier"}={}){
  return async (url,options)=>{
    assert.equal(options.redirect,"error");
    if(options.body){
      const award=JSON.parse(options.body).query.includes("can-standard");
      if(!award && offline) throw Error();
      const row={"publication-number":award?"1-2026":"2-2026","publication-date":"2026-12-30",
        "notice-type":award?"can-standard":"cn-standard","winner-name":{lit:[name]}};
      return Response.json({notices:award?[row,{...row,"publication-number":"3-2026","winner-name":null}]:[row]});
    }
    const news='<a href="https://foreigners.vilnius.lt/new/course/">Registration open</a>';
    return new Response(url.endsWith("/news/")?news+news.replace("foreigners.vilnius.lt","example.org"):
      "<h1>Registration open</h1>Registration form"+(closed?" closed":""),{headers:{"content-type":"text/html"}});
  };
}
test("separates winners, tenders and municipal leads and suppresses repeats",async()=>{
  const first=await scan({},source());
  assert.deepEqual(first.errors,[]);
  assert.deepEqual(first.changes.map(x=>x.kind),["tender","award","intake-lead"]);
  assert.equal(first.changes[0].winners,undefined);
  assert.deepEqual(first.changes[1].winners,["Supplier"]);
  assert.deepEqual((await scan(first.seen,source())).changes,[]);
  assert.deepEqual((await scan({},source({closed:true}))).changes.map(x=>x.kind),["tender","award"]);
});
test("partial failure preserves history and detects corrected winner",async()=>{
  const first=await scan({},source());
  const next=await scan(first.seen,source({offline:true,name:"Other"}));
  assert.deepEqual(next.errors,["tender"]);
  assert.deepEqual(next.changes.map(x=>x.change),["updated"]);
  assert.deepEqual(next.seen[first.changes[0].url],first.seen[first.changes[0].url]);
});

test("TED job never contacts the municipal host",async()=>{
  const send=source();
  const calls=[];
  const result=await scan({},(url,options)=>{
    calls.push(new URL(url).hostname);
    return send(url,options);
  },true);
  assert.deepEqual(calls,["api.ted.europa.eu","api.ted.europa.eu"]);
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.changes.map(x=>x.kind),["tender","award"]);
});
