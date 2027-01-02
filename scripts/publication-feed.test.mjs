import assert from "node:assert/strict";
import test from "node:test";
import baseline from "../data/publication-snapshot.json" with {type:"json"};
import {createFeedReader,encodeFeed,readFeed,tag,validateFeed} from "../src/lib/publication-feed.mjs";
import {publicationBackup,evidenceBackup} from "../src/lib/publication-backup.mjs";

test("release transport accepts only bounded, validated data",async()=>{
  const body=encodeFeed(baseline);
  const send=async(url,init)=>{
    assert.equal(new URL(url).origin,"https://api.github.com");
    assert.equal(init.redirect,"error");
    assert.equal(init.credentials,"omit");
    return Response.json({body,tag_name:tag,prerelease:true,draft:false});
  };
  assert.deepEqual(await readFeed(send),baseline);
  assert.equal(await readFeed(async()=>new Response(null,{status:404})),undefined);
  await assert.rejects(readFeed(async()=>new Response("x".repeat(100001))));
  await assert.rejects(readFeed(async()=>Response.json({body,tag_name:"other",prerelease:true,draft:false})));
});

test("a broken feed cannot refresh timestamps, inject links or replace the pinned proof",async()=>{
  for(const damage of [
    x=>delete x.topics.support,
    x=>x.retrievedAt="2099-01-01T00:00:00.000Z",
    x=>x.topics.learning["Foreigners in Vilnius"][0].url="https://foreigners.vilnius.lt@invalid.example/",
    x=>x.topics.learning["Foreigners in Vilnius"][0].title="<script>",
    x=>x.proof.passages[0]="All courses free",
    x=>x.proof.hashes=[]
  ]){
    const data=structuredClone(baseline);
    damage(data);
    await assert.rejects(validateFeed(data));
  }
});

test("concurrent failures share a read and preserve dated, expiring fallback data",async()=>{
  let calls=0;
  const read=createFeedReader(async()=>{calls++;throw Error("offline");});
  const [a,b]=await Promise.all([read(),read()]);
  assert.equal(calls,1);
  assert.equal(a,b);
  assert.equal(await read(),baseline);
  const later=Date.parse(a.retrievedAt)+31*86400000;
  assert.equal(publicationBackup("support",[{source:"Vilnius",status:"unavailable",reason:"http_403"}],later,a),undefined);
  assert.equal(evidenceBackup(a.proof.id,a.proof.url,later,a),undefined);
});

test("a newer capture replaces only dated fallbacks, never a successful live read",async()=>{
  const now=Date.parse(baseline.retrievedAt)+86400000;
  const data=structuredClone(baseline);
  data.retrievedAt=data.proof.checkedAt=new Date(now).toISOString();
  const fresh=await createFeedReader(async()=>data)();
  const result=publicationBackup("support",[{source:"Foreigners in Vilnius",status:"unavailable",reason:"http_403"},
    {source:"Vilnius",status:"ok"}],now,fresh);
  assert.deepEqual(result.sources,["Foreigners in Vilnius"]);
  assert.equal(result.retrievedAt,data.retrievedAt);
  assert.equal(evidenceBackup(data.proof.id,data.proof.url,now,fresh).checkedAt,data.proof.checkedAt);
});
