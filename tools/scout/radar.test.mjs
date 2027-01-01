import test from "node:test";
import assert from "node:assert/strict";
import {scan} from "./radar.mjs";

test("a previously open announcement closing is a review event, not an outage",async()=>{
  const first=await scan({},source());
  const closed=await scan(first.seen,source({closed:true}));
  assert.equal(closed.changes.length,1);
  assert.equal(closed.changes[0].kind,"intake-warning");
  assert.equal(closed.changes[0].priority,1);
  assert.deepEqual((await scan(closed.seen,source({closed:true}))).changes,[]);
  assert.equal((await scan(closed.seen,source())).changes[0].kind,"intake-lead");
});

test("cross-border pages deduplicate notices and isolate failed pages",async()=>{
  const calls=[];
  const mock=async(url,init)=>{
    if(!init.body)return source()(url,init);
    const {query,page}=JSON.parse(init.body);
    calls.push([query.includes("cn-standard")?"tender":"award",page]);
    assert.match(query,/buyer-country=POL /);
    if(query.includes("cn-standard") && page===2)throw Error();
    const data=await (await source()(url,init)).json();
    for(const n of data.notices)if(n["winner-name"])n["winner-name"]={pol:["Szkoła"]};
    return Response.json({...data,total:80});
  };
  const report=await scan({},mock,{countries:["POL","POL"],pages:2});
  assert.deepEqual(calls,[
    ["tender",1],["tender",2],["tender",2],["tender",2],
    ["award",1],["award",2]
  ]);
  assert.deepEqual(report.errors,["POL:tender:2"]);
  assert.equal(report.changes.filter(x=>x.kind==="award").length,1);
  assert.deepEqual(report.changes.find(x=>x.kind==="award").winners,["Szkoła"]);
  await assert.rejects(scan({},mock,{countries:["POL OR *"]}));
  await assert.rejects(scan({},mock,{pages:0}));
});

test("expired and competing dates cannot imply an active intake",async()=>{
  const baseline=await scan({},source());
  const check=async text=>scan(baseline.seen,async(url,options)=>{
    if(!url.endsWith("/course/"))return source()(url,options);
    return new Response("<h1>Registration open</h1>Registration form. "+text,{headers:{"content-type":"text/html"}});
  });
  assert.equal((await check("Apply by 2020-02-01")).changes[0].reason,"deadline-passed");
  assert.equal((await check("Apply by 2030-01-01. Apply by 2030-03-01")).changes[0].reason,"multiple-deadlines");
  const invalid=await check("Registration deadline: 2027-02-31");
  assert.equal(invalid.errors.length,1);
  assert.deepEqual(invalid.seen,baseline.seen);
});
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
  assert.equal(first.reviewOrder[0],first.changes[2].url);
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
