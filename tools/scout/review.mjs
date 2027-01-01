import {verifyModel} from "./claim.mjs";
import {discover,checkAnswer,answerFromSources} from "./discovery.mjs";
import {reviewPage} from "./review-page.mjs";
import {appendEvent,timeline} from "./timeline.mjs";
import {readFile} from "node:fs/promises";
import { mkdir, open, unlink } from "node:fs/promises";
import { fileURLToPath,pathToFileURL } from "node:url";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { searchPublications } from "../../api/search.js";
import { signalLinks, directory, openStore, topics, list, record } from "./store.mjs";
import { readDocument,maxBytes } from "./documents.mjs";

const guide="https://erasmus-plus.ec.europa.eu/erasmus-programme-guide";
const policyCall="https://ec.europa.eu/info/funding-tenders/opportunities/docs/2021-2027/erasmus/wp-call/2027/call-fiche_erasmus-edu-2027-pol-exp_en.pdf";
const root=fileURLToPath(new URL("../../coverage/scout-review/",import.meta.url));

async function download(url,type,limit,send){
  const res=await send(url,{headers:{Accept:type},redirect:"error",credentials:"omit",
    referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)});
  if(!res.ok || res.redirected || (res.url && res.url!==url) ||
      res.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!==type ||
      Number(res.headers.get("content-length"))>limit){
    await res.body?.cancel();
    throw Error("Source unavailable");
  }
  const parts=[];
  let length=0;
  for await(const part of res.body){
    length+=part.length;
    if(length>limit) throw Error("Source too large");
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export async function collect(selected,send=fetch){
  const items=[],health=[];
  for(const topic of selected){
    if(topic!=="funding"){
      const batch=await searchPublications(topic,{fetchImpl:send});
      items.push(...batch.results.map(item=>({...item,topic})));
      health.push(...batch.sources.map(source=>({...source,topic})));
      continue;
    }
    let stage="Erasmus+ guide";
    try {
      const html=(await download(guide,"text/html",1024*1024,send)).toString("utf8");
      const ids=new Set(Array.from(html.matchAll(/href=["']https:\/\/eur-lex\.europa\.eu\/legal-content\/EN\/TXT\/\?uri=OJ(?:%3A|:)(C_\d{9})["']/gi),m=>m[1]));
      if(ids.size!==1) throw Error("Missing or ambiguous call");
      const [id]=ids;
      const title="Erasmus+ · Official Journal "+id;
      const url="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:"+id;
      items.push({topic,title,url,source:stage,documentStatus:"unavailable"});
      health.push({topic,source:stage,status:"ok",count:1});
      stage="EUR-Lex PDF";
      const pdf=url.replace("/TXT/","/TXT/PDF/");
      const evidence=await readDocument(await download(pdf,"application/pdf",maxBytes,send));
      Object.assign(items.at(-1),evidence,{documentStatus:"read"});
      health.push({topic,source:stage,status:"ok",count:evidence.excerpts.length});
    } catch {health.push({topic,source:stage,status:"unavailable",count:0});}
    // Independent Commission call. It does not substitute for the Official Journal.
    const source="EU Funding & Tenders";
    try {
      const evidence=await readDocument(await download(policyCall,"application/pdf",maxBytes,send));
      items.push({topic,source,title:"ERASMUS-EDU-2027-POL-EXP",url:policyCall,documentStatus:"read",...evidence});
      health.push({topic,source,status:"ok",count:1});
    } catch {health.push({topic,source,status:"unavailable",count:0});}
  }
  return {items,health};
}

async function main([command,...args]){
  if(command==="inspect" && args.length===1){
    const file=await open(args[0],"r");
    try{
      const info=await file.stat();
      if(!info.isFile() || info.size>maxBytes) throw Error("Invalid PDF size");
      console.log(JSON.stringify(await readDocument(await file.readFile()),null,2));
    }finally{await file.close();}
    return;
  }
  const selected=[...new Set(args)];
  const invalid = command==="links" ? args.length!==0
    : command==="catalog" ? args.length>1
    : ["find","answer","ask"].includes(command) ? !args.length
    : ["append","verify"].includes(command) ? args.length!==1
    : ["timeline","view"].includes(command) ? args.length<1 || args.length>2
    : !["scan","list","watch","history"].includes(command) || selected.some(t=>!topics.includes(t));
  if(invalid)
    throw Error("Use inspect PDF, ask QUERY, find QUERY, answer QUERY, verify FILE, links, catalog [ID], append FILE, view ID [locale], timeline ID [locale], scan, watch, history or list and optional topics: "+topics.join(", "));
  await mkdir(root,{recursive:true});
  const lock=join(root,"writer.lock");
  const handle=await open(lock,"wx");
  try {
    const db=await openStore(join(root,"db"));
    try {
      if(command==="find"){
        console.log(JSON.stringify(await discover(db,args.join(" ")),null,2));
        return;
      }
      if(["verify","answer","ask"].includes(command)){
        const stored=(await db.query("SELECT url,digest,revision,document_status,excerpts FROM observations WHERE document_status IS NOT NULL")).rows;
        const refresh=async citations=>checkAnswer(citations,stored,(await collect(["funding"])).items);
        const query=args.join(" ");
        const report=command!=="verify" ? await answerFromSources(db,query,
          command==="ask"?citations=>verifyModel(query,citations,refresh):refresh)
          : await refresh(JSON.parse(await readFile(args[0],"utf8")));
        console.log(JSON.stringify(report,null,2));
        if(!report.allMatched) process.exitCode=2;
        return;
      }
      if(command==="view"){
        console.log(await reviewPage(db,args[0],args[1]));
        return;
      }
      if(command==="links"){
        console.log(JSON.stringify(await signalLinks(db),null,2));
        return;
      }
      if(command==="catalog"){
        const rows=await directory(db,args[0]);
        if(args.length && !rows.length) throw Error("Unknown directory ID");
        console.log(JSON.stringify(rows,null,2));
        return;
      }
      if(command==="append"){
        const event=JSON.parse(await readFile(args[0],"utf8"));
        console.log({version:await appendEvent(db,event)});
        return;
      }
      if(command==="timeline"){
        console.log(JSON.stringify(await timeline(db,args[0],args[1],true),null,2));
        return;
      }
      if(command==="history"){
        console.log(JSON.stringify((await db.query("SELECT * FROM scans ORDER BY id DESC LIMIT 10")).rows,null,2));
        return;
      }
      if(command==="list"){
        console.log(JSON.stringify(await list(db,selected),null,2));
        return;
      }
      const {items,health}=await collect(selected.length?selected:topics);
      console.table(health);
      console.log(await record(db,items,health));
      process.exitCode=health.some(row=>row.status!=="ok")?2:0;
    } finally {await db.close();}
  } finally {await handle.close();await unlink(lock);}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  do {
    await main(args);
    if(args[0]!=="watch") break;
    await sleep(24*60*60*1000);
  } while(true);
}
