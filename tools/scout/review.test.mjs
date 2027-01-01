import {test} from "node:test";
import assert from "node:assert/strict";
import {collect} from "./review.mjs";
import {openStore,list,record} from "./store.mjs";
import {inspectPdf,maxBytes} from "./documents.mjs";
test("procurement identifiers and intake excerpts stay separate",async()=>{
  const {extractPage}=await import("./documents.mjs");
  const rows=extractPage("Notice 123456-2026. Successful tenderer: Example. Registracijos forma.",3);
  for(const field of ["provider","reference","registration"])
    assert.ok(rows.some(x=>x.field===field && x.page===3));
  assert.ok(!extractPage("Successful tenderer: Example.",1).some(x=>x.field==="registration"));
});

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

test("reviewed trails preserve sources, history, translations and queue isolation",async t=>{
  const {appendEvent,timeline,schema}=await import("./timeline.mjs");
  const db=await openStore();
  t.after(()=>db.close());
  const url="https://example.org/call";
  const item={url,title:"Call",topic:"funding",source:"Fixture"};
  await record(db,[item],[]);
  await db.exec("DROP TABLE source_versions CASCADE");
  // Restore the pre-migration state with an existing observation.
  await db.exec("DROP TABLE scout_entries,directory_entries,translations,coverage_areas,assertions,milestones,trails");
  await db.exec(schema);
  await db.exec(schema);
  const before=await list(db,["funding"]);
  const event={trail:"sample",url,revision:1,kind:"verified",confidence:0.9,
    checkedAt:"2026-12-30T00:00:00Z",titles:{en:"Course",pl:"Kurs"},
    places:[{country:"PL",subdivision:"PL-14",city:"Warszawa"},{country:"LT"}]};
  let parent=null;
  const stages=["funding","procurement","contractor","program","registration","participation"];
  for(const stage of stages){
    await appendEvent(db,{...event,id:stage,stage,parent});
    parent=stage;
  }
  const reg={...event,id:"registration",stage:"registration",parent:"program",expectedVersion:1,status:"open"};
  for(const invalid of [{kind:"forecast"},{parent:"participation"},{parent:"missing"},{revision:2},
    {confidence:2},{places:[{country:"PL",subdivision:"LT-01"}]}])
    await assert.rejects(appendEvent(db,{...reg,...invalid}));
  assert.equal(await appendEvent(db,reg),2);
  await assert.rejects(appendEvent(db,reg),/Stale/);
  const rows=await timeline(db,"sample","pl-PL");
  assert.deepEqual(rows.map(r=>r.stage),stages);
  assert.equal(rows[4].status,"open");
  assert.equal(rows[4].title,"Kurs");
  assert.equal(rows[4].places.length,2);
  assert.deepEqual(await list(db,["funding"]),before);
  await record(db,[{...item,title:"Changed"}],[]);
  const history=await timeline(db,"sample","de",true);
  assert.equal(history.length,7);
  assert.equal(history[0].title,"Course");
  assert.ok(history.every(r=>r.source_changed));
  assert.equal((await db.query("SELECT title FROM source_versions WHERE revision=1")).rows[0].title,"Call");
});

test("directory links by ID, preserves inactive history and never promotes URL matches",async t=>{
  const {directory,syncDirectory}=await import("./store.mjs");
  const {appendEvent,timeline}=await import("./timeline.mjs");
  const {default:catalog}=await import("../../data/verified-opportunities.json",{with:{type:"json"}});
  const db=await openStore();
  t.after(()=>db.close());
  const rows=await directory(db);
  assert.equal(rows.length,catalog.opportunities.length);
  assert.equal(new Set(rows.map(r=>r.trail)).size,rows.length);
  assert.ok(rows.every(r=>!r.milestones && !r.observed_revision && r.scope!=="unknown"));
  assert.deepEqual(await list(db),[]);
  const a=rows.find(x=>rows.some(y=>x.id!==y.id && x.source_url===y.source_url));
  const b=rows.find(x=>x.id!==a.id && x.source_url===a.source_url);
  await record(db,[{topic:"career",title:"Fixture",url:a.source_url,source:"Fixture"}],[]);
  assert.equal((await directory(db,b.id))[0].observed_revision,1);
  await appendEvent(db,{trail:a.trail,id:"plan",stage:"program",url:a.source_url,revision:1,
    checkedAt:"2026-12-30",kind:"forecast",confidence:0.4,titles:{en:"Plan"},places:[{country:"pl",city:"Warsaw"}]});
  assert.equal((await timeline(db,a.trail))[0].places[0].city,"Warszawa");
  assert.deepEqual(await timeline(db,b.trail),[]);
  const sync=offers=>db.transaction(tx=>syncDirectory(tx,offers));
  const subset=catalog.opportunities.filter(x=>x.id!==a.id);
  await sync(subset);
  assert.equal((await directory(db,a.id))[0].active,false);
  await assert.rejects(sync([...catalog.opportunities,subset[0]]));
  assert.equal((await directory(db,a.id))[0].active,false);
  await sync(catalog.opportunities);
  await sync(catalog.opportunities);
  assert.equal((await directory(db,a.id))[0].milestones,1);
  assert.equal((await directory(db)).length,rows.length);
  assert.equal((await list(db))[0].intake,"unknown");
});

test("signals link separately from observations and invalid edits roll back",async t=>{
  const {signalLinks,syncSignals,directory}=await import("./store.mjs");
  const {default:catalog}=await import("../../data/verified-opportunities.json",{with:{type:"json"}});
  const {default:signals}=await import("../../data/scout-signals.json",{with:{type:"json"}});
  const db=await openStore();
  t.after(()=>db.close());
  const links=await signalLinks(db);
  assert.equal(links.length,signals.length);
  assert.equal(links.filter(row=>row.matched).length,4);
  for(const link of links){
    if(!link.catalog_id){assert.equal(link.trail,"signal:"+link.id);continue}
    const [offer]=await directory(db,link.catalog_id);
    assert.ok(offer.signals.includes(link.id));
    assert.equal(offer.trail,link.trail);
    assert.equal(offer.observed_revision,null);
  }
  const bad=structuredClone(signals);
  bad[0].catalogId=bad[1].catalogId;
  await assert.rejects(db.transaction(tx=>syncSignals(tx,bad,catalog.opportunities)),/Unsubstantiated/);
  assert.deepEqual(await signalLinks(db),links);
  const {reviewPage}=await import("./review-page.mjs");
  const html=await reviewPage(db,"catalog:kursuok-career-compass","ru");
  assert.equal(html.match(/<section>/g).length,6);
  assert.match(html,/Финансирование/);
  assert.match(html,/career-compass/);
  await assert.rejects(reviewPage(db,"missing"));
  await db.query("UPDATE directory_entries SET title=$1 WHERE id=$2",["<script>test</script>","kursuok-career-compass"]);
  assert.match(await reviewPage(db,"catalog:kursuok-career-compass"),/&lt;script&gt;/);
  assert.equal((await directory(db,"vilnius-kopa-family-support"))[0].subdivision,"LT-VL");
});

import {discover,checkAnswer,passages,answerFromSources} from "./discovery.mjs";
import {extractPage} from "./documents.mjs";

test("official notices retain multiple dates, exclusions and procurement context",()=>{
  const text="Заказчик. Закупка. Постановление. Номер извещения 16. Не допускаются. Срок подачи 10 мая."+
    " example".repeat(45)+" Termin składania 12 marca.";
  const excerpts=extractPage(text,7);
  for(const field of ["authority","procurement","legal","reference","exclusions"])
    assert.ok(excerpts.some(e=>e.field===field && e.page===7));
  assert.equal(excerpts.filter(e=>e.field==="deadline").length,2);
  assert.equal(extractPage("Deadline ......... 15",1).length,0);
});

test("semantic cache, stale passages, lexical fallback and empty answers",async t=>{
  const db=await openStore();
  t.after(()=>db.close());
  const docs=["food","course"].map(title=>({title,text:title}));
  let calls=0;
  const encode=async batch=>{
    calls++;
    return batch.map(text=>Array.from({length:384},(_,i)=>Number(i===(text.includes("food")?1:0))));
  };
  assert.equal((await discover(db,"kursas",encode,docs)).results[0].title,"course");
  assert.equal(calls,2);
  await discover(db,"другое",encode,docs);
  assert.equal(calls,3);
  const offline=await discover(db,"food",async()=>{throw Error("offline");},docs);
  assert.equal(offline.mode,"lexical");
  assert.deepEqual(offline.results.map(r=>r.title),["food"]);
  assert.equal(passages([{document_status:"unavailable",excerpts:[{}]}],[]).length,1);
  assert.equal((await answerFromSources(db,"food",assert.fail)).allMatched,false);
  await record(db,[{title:"English",source:"Fixture",url:"https://example.org/article",topic:"english"}],[]);
  const mixed=await discover(db,"English",async()=>{throw Error("offline");});
  assert.ok(mixed.results.length && mixed.results.every(r=>r.kind==="directory"));
  assert.equal(mixed.observations[0].title,"English");
  await assert.rejects(discover(db," ",encode,docs));
});

test("source replay rejects omissions, wrong page, new revision and extra claims",async t=>{
  const db=await openStore();
  t.after(()=>db.close());
  const batch=await collect(["funding"],async url=>url.includes("TXT/PDF")?pdf():html(call));
  const [item]=batch.items;
  await record(db,[item],[]);
  const {rows}=await db.query("SELECT * FROM observations");
  const cite={url:rows[0].url,revision:1,...item.excerpts[0]};
  assert.equal(checkAnswer([cite],rows,[item]).allMatched,true);
  for(const change of [{page:2},{text:"Grant"},{revision:2},{claim:"open"},{url:"https://example.org"}])
    assert.equal(checkAnswer([cite,{...cite,...change}],rows,[item]).allMatched,false);
  assert.equal(checkAnswer([cite],rows,[]).allMatched,false);
  assert.equal(checkAnswer([cite],rows,[{...item,documentHash:"new"}]).checks[0].status,"changed");
  const scanned={...item,excerpts:item.excerpts.map(e=>({...e,ocr:{confidence:98}}))};
  assert.equal(checkAnswer([cite],rows,[scanned]).checks[0].status,"manual-ocr-review");
  assert.throws(()=>checkAnswer([],rows,[item]));
});

test("date questions omit procedural references without a submission date",async()=>{
  const {answerCandidates}=await import("./discovery.mjs");
  const docs=["After the deadline, see section 4","Deadline for submission: 11 March 2027"].map(text=>({kind:"excerpt",field:"deadline",text}));
  assert.deepEqual(answerCandidates("Срок подачи",docs),[docs[1]]);
  assert.deepEqual(answerCandidates("Budget",docs),[]);
});

for(const [lang,line] of [["eng","Grant budget EUR 12500"],["rus","Бюджет проекта 12500 EUR"],["lit","Projekto biudžetas 12500 EUR"]]){
test("raster-only PDF retains the currency, amount and page in "+lang,async t=>{
  const previous=process.env.SCOUT_OCR_LANG;
  t.after(()=>{
    if(previous===undefined)delete process.env.SCOUT_OCR_LANG;
    else process.env.SCOUT_OCR_LANG=previous;
  });
  process.env.SCOUT_OCR_LANG=lang;
  const {createCanvas,PDFDocument}=await import("@napi-rs/canvas");
  const canvas=createCanvas(1200,240);
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="white";ctx.fillRect(0,0,1200,240);
  ctx.fillStyle="black";ctx.font="52px Arial";
  ctx.fillText(line,40,110);
  const pdf=new PDFDocument();
  pdf.beginPage(600,120).drawImage(canvas,0,0,600,120);
  pdf.endPage();
  const {readDocument}=await import("./documents.mjs");
  const {excerpts}=await readDocument(pdf.close());
  const entry=excerpts.find(e=>e.field==="funding");
  assert.equal(entry?.page,1);
  assert.ok(entry.ocr);
  assert.match(entry.text,/12500/);
  assert.match(entry.text,/EUR/);
});
}

test("the model cannot invent an amount, drop the time zone or bypass source replay",async()=>{
  const {verifyModel}=await import("./claim.mjs");
  const {bundled}=await import("../../scripts/model-profile.mjs");
  const value="11 March 2027 – 17:00:00 CET (Brussels)";
  const rows=[{field:"deadline",text:"Deadline for submission: "+value}];
  const send=answer=>async()=>Response.json({model:bundled.model,
    choices:[{finish_reason:"stop",message:{content:JSON.stringify(answer)}}]});
  for(const answer of [{index:0,value:"11 March 2027 – 17:00:00 CET (Paris)"},{index:0,value:"11 March 2027"},{index:0,value:"EUR 123"},
    {index:0,value,intake:"open"},{index:2,value}]){
    const rejected=await verifyModel("deadline",rows,assert.fail,send(answer));
    assert.equal(rejected.allMatched,false);
    assert.equal(rejected.quotedValue,undefined);
  }
  for(const allMatched of [true,false]){
    const result=await verifyModel("deadline",rows,async selected=>{
      assert.deepEqual(selected,rows);
      return {allMatched};
    },send({index:0,value}));
    assert.equal(result.quotedValue,allMatched?value:undefined);
  }
});

test("uneven lighting and skew retain all six budget lines",async t=>{
  const {createCanvas,PDFDocument}=await import("@napi-rs/canvas");
  const {readDocument}=await import("./documents.mjs");
  const previous=process.env.SCOUT_OCR_LANG;
  t.after(()=>{
    if(previous===undefined)delete process.env.SCOUT_OCR_LANG;
    else process.env.SCOUT_OCR_LANG=previous;
  });
  process.env.SCOUT_OCR_LANG="eng";
  const c=createCanvas(1250,220),ctx=c.getContext("2d");
  const pdf=new PDFDocument();
  for(const [angle,shade] of [[0,0],[3,80],[-5,90],[7,125],[-8,140],[0,150]]){
   const bg=ctx.createLinearGradient(0,0,1250,0);
   bg.addColorStop(0,"#ffffff");bg.addColorStop(1,"rgb("+[255-shade,255-shade,255-shade]+")");
   ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height);
   ctx.save();ctx.translate(625,110);ctx.rotate(angle*Math.PI/180);
   ctx.fillStyle=shade?"#545454":"black";ctx.font="46px Arial";ctx.textAlign="center";ctx.fillText("Grant budget EUR 12500",0,15);ctx.restore();
   pdf.beginPage(625,110).drawImage(c,0,0,625,110);pdf.endPage();
  }
  const {excerpts}=await readDocument(pdf.close());
  assert.deepEqual(excerpts.map(e=>e.page),[1,2,3,4,5,6]);
  for(const entry of excerpts){
    assert.ok(entry.ocr);
    assert.equal(entry.text,"Grant budget EUR 12500");
  }
});
