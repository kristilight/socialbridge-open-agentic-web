import test from "node:test";
import assert from "node:assert/strict";
import {inspectProjects} from "./scout-projects.mjs";

const url="https://esinvesticijos.lt/sutartys/example";
const field=(key,value)=>"<h4>"+key+"</h4><div><span>"+value+"</span></div>";
const project="<h1>Darbas su jaunimu <span>Įgyvendinama</span></h1>Vilniaus m. sav."+
  field("Projekto numeris","11-585-K-0008")+field("Projekto vykdytojas","VšĮ Vilniaus socialinis klubas")+
  field("Sutarties įsigaliojimo data","2026-12-21")+field("Veiklų vykdymo pabaigos data","2028-12-31");
const today="2026-12-29";
test("registry discovery deduplicates URLs and project IDs without claiming intake",async()=>{
  const calls=[];
  const rows=await inspectProjects([url+"?utm_source=x",url+"#details",url+"-translation"],u=>{calls.push(u);return project},[],today);
  assert.deepEqual(calls,[url,url+"-translation"]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].review,"lead");
  assert.equal(rows[0].intake,"UNKNOWN");
  assert.equal(rows[0].item.executor,"VšĮ Vilniaus socialinis klubas");
  assert.equal((await inspectProjects([url],()=>project,undefined,today))[0].review,"known");
});
test("changed or expired agreements require review, contradictions are retained",async()=>{
  const changed=project.replace("2028-12-31","2028-12-30");
  assert.equal((await inspectProjects([url],()=>changed,undefined,today))[0].review,"recheck");
  assert.equal((await inspectProjects([url],()=>project,[],"2029-01-01"))[0].review,"recheck");
  assert.equal((await inspectProjects([url,url+"2"],u=>u===url?project:changed,[],today))[0].review,"conflict");
});
test("outage, unrelated, incomplete, untrusted or invalid input cannot hide another lead",async()=>{
  const pages=[null,project.replace("jaunimu","kitu"),project.replace("11-585-K-0008",""),project.replace("2028-12-31","2028-02-31"),project];
  const rows=await inspectProjects(["https://example.org/sutartys/x",...pages.map((_,i)=>url+i)],u=>{
    assert(u.startsWith(url));
    if(u.endsWith("0"))throw Error("offline");
    return pages[Number(u.at(-1))];
  },[],today);
  assert.deepEqual(rows.map(r=>r.review),["unavailable-or-invalid","unavailable-or-invalid","unrelated","unavailable-or-invalid","unavailable-or-invalid","lead"]);
});
