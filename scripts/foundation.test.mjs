import {test} from "node:test";
import assert from "node:assert/strict";
import {bundled,checkLocalModel,loopbackModel,freeCloud} from "./model-profile.mjs";
import {resolveLocation,normalizeArea,catalogArea} from "../src/lib/geography.mjs";

test("local discovery checks the exact model and never selects a cloud fallback",async()=>{
  const send=async(url,options)=>{
    assert.equal(url,"http://127.0.0.1:18089/v1/models");
    assert.equal(options.redirect,"error");
    assert.equal(options.credentials,"omit");
    return Response.json({data:[{id:"another/model:7b"}]});
  };
  const custom=await checkLocalModel("another/model:7b",send);
  assert.equal(custom.endpoint,bundled.endpoint);
  assert.notEqual(custom.origin,freeCloud.origin);
  await assert.rejects(checkLocalModel("missing",send));
  for(const port of [0,65536,"443"]) assert.throws(()=>loopbackModel("test",port));
  for(const name of ["","model name",undefined]) assert.throws(()=>loopbackModel(name));
});

test("geography distinguishes city, country, mobility and online scope",()=>{
  for(const [text,code,city] of [["Wilno, Litwa","LT","Vilnius"],["Варшава","PL","Warszawa"],
    ["Munich, Germany","DE","München"],["Paryż","FR","Paris"],["Suomi","FI",""],["Австрия","AT",""]])
    assert.deepEqual(resolveLocation(text),{country:code,city});
  assert.equal(resolveLocation("Paris, DE"),null);
  assert.equal(resolveLocation("unknown"),null);
  assert.throws(()=>normalizeArea({country:"LT",city:"Berlin"}));
  assert.equal(catalogArea({place:"Online · Lithuania",facets:{}}).country,null);
  assert.equal(catalogArea({place:"Lithuania",facets:{international:true}}).scope,"mobility");
});

test("every supported city resolves within its region and conflicts fail closed",async()=>{
  const {regions}=await import("../src/lib/regions.mjs");
  const names=new Set();
  for(const [code,region,...places] of regions){
    const country=code.slice(0,2);
    assert.equal(resolveLocation(code).subdivision,code);
    for(const city of places){
      assert(!names.has(city));
      names.add(city);
      assert.equal(resolveLocation(city+", "+region).city,city);
      assert.equal(normalizeArea({country,city}).subdivision,code);
    }
  }
  assert.throws(()=>normalizeArea({country:"PL",city:"Warsaw",subdivision:"PL-02"}));
  assert.equal(resolveLocation("Köln, Bayern"),null);
  assert.equal(normalizeArea({country:"FR",city:"Ницца"}).subdivision,"FR-PAC");
});

test("a directory ID and a participant-facing URL must corroborate each other",async()=>{
  const {catalogProof,evidenceStages}=await import("../src/lib/trail.mjs");
  const offer={id:"a",sourceUrl:"https://example.org/a",isSimulation:false};
  const item={catalogId:"a",evidence:[{kind:"provider",url:offer.sourceUrl,fact:{en:"A",ru:"А"}}]};
  assert.equal(catalogProof(item,[offer]).id,"a");
  for(const change of [{id:"b"},{sourceUrl:offer.sourceUrl+"2"},{isSimulation:true}])
    assert.equal(catalogProof(item,[{...offer,...change}]),null);
  item.evidence[0].kind="funding";
  assert.equal(catalogProof(item,[offer]),null);
  assert.deepEqual(evidenceStages(item).map(row=>row.stage),["funding"]);
});
