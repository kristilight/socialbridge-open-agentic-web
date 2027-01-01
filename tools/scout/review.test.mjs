import {test} from "node:test";
import assert from "node:assert/strict";
import {collect} from "./review.mjs";
import {openStore,list,record} from "./store.mjs";
import {inspectPdf,maxBytes} from "./documents.mjs";

function document(text){
  const content="BT /F1 12 Tf 10 100 Td ("+text+") Tj ET";
  const objects=[
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 4000 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length "+content.length+" >>\nstream\n"+content+"\nendstream",
  ];
  let data="%PDF-1.4\n",index="xref\n0 6\n0000000000 65535 f \n";
  for(const [i,obj] of objects.entries()){
    index+=String(data.length).padStart(10,"0")+" 00000 n \n";
    data+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";
  }
  return Buffer.from(data+index+"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+data.length+"\n%%EOF");
}
const call='<a href="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:C_202606148">Call</a>';
const html=body=>new Response(body,{headers:{"Content-Type":"text/html"}});
const pdf=()=>new Response(document("Grant budget. Eligible applicants. Deadline pending."),{headers:{"Content-Type":"application/pdf"}});

test("EU call is bounded to the official origin and includes page evidence",async()=>{
  const urls=[];
  const batch=await collect(["funding"],async(url,options)=>{
    urls.push(url);
    assert.equal(options.redirect,"error");
    return urls.length===1 ? html(call) : pdf();
  });
  assert.equal(urls[1],"https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ:C_202606148");
  assert.equal(new URL(urls[2]).hostname,"ec.europa.eu");
  assert.equal(batch.items[1].source,"EU Funding & Tenders");
  assert.deepEqual(batch.items[0].excerpts.map(e=>[e.page,e.field]),[[1,"funding"],[1,"conditions"],[1,"deadline"]]);
  assert.match(batch.items[0].excerpts[0].text,/Grant budget/);
});

test("prefer concrete amounts and deadlines over headers and contents",async()=>{
  const {excerpts}=await inspectPdf(document("EU Grants: Call document. "+"Intro ".repeat(45)+
    "Available budget EUR 12500. Deadline for submission: 12 May."));
  assert.match(excerpts.find(e=>e.field==="funding").text,/EUR 12500/);
  assert.match(excerpts.find(e=>e.field==="deadline").text,/12 May/);
  assert.deepEqual((await inspectPdf(document("Available budget ............. 15"))).excerpts,[]);
});

test("refuse forged links, conflicting calls, HTML challenges and unreadable files",async()=>{
  for(const body of [call.replace("europa.eu","europa.eu.invalid"),call+call.replace("6148","6149")]){
    let calls=0;
    const batch=await collect(["funding"],async()=>{calls++;return html(body);});
    assert.equal(calls,2); // Guide and independent fixed PDF, no derived call.
    assert.equal(batch.health[0].status,"unavailable");
    assert.deepEqual(batch.items,[]);
  }
  const partial=await collect(["funding"],async()=>html(call));
  assert.equal(partial.health[1].status,"unavailable");
  assert.equal(partial.items.length,1);
  const fallback=await collect(["funding"],async url=>url.endsWith(".pdf")?pdf():html(call));
  assert.equal(fallback.items[0].documentStatus,"unavailable");
  assert.equal(fallback.items[1].documentStatus,"read");
  for (const data of [document(""),Buffer.from("not pdf"),Buffer.alloc(maxBytes+1)])
    await assert.rejects(inspectPdf(data));
});

test("review storage deduplicates, ranks topic overlap and retains evidence during outages",async t=>{
  const db=await openStore();
  t.after(()=>db.close());
  const batch=await collect(["funding"],async url=>url.includes("TXT/PDF")?pdf():html(call));
  const item=batch.items[0];
  const other={url:"https://example.org/study",source:"Fixture",title:"Course",topic:"learning"};
  const both={...other,topic:"career",url:other.url+"?utm_medium=mail#anchor"};
  const one={...other,url:"https://example.org/a"};
  assert.equal((await record(db,[item,other,both,one],batch.health)).added,3);
  assert.equal((await record(db,[item],[])).unchanged,1);
  assert.equal((await record(db,[{...other,title:"Updated"}],[])).changed,1);
  assert.equal((await list(db,["learning","career"]))[0].revision,2);
  assert.deepEqual(await list(db,["family"]),[]);
  const partial=await collect(["funding"],async()=>html(call));
  await record(db,partial.items,partial.health);
  const [stored]=await list(db,["funding"]);
  assert.equal(stored.intake,"unknown");
  assert.equal(stored.revision,1);
  assert.equal(stored.excerpts.length,3);
  assert.equal(stored.document_status,"unavailable");
  assert.equal((await list(db)).length,3);
});
