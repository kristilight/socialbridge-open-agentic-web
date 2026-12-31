import { mkdir, open, unlink } from "node:fs/promises";
import { fileURLToPath,pathToFileURL } from "node:url";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { searchOfficialSources } from "../../api/search.js";
import { openStore, topics, list, record } from "./store.mjs";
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
      const batch=await searchOfficialSources(topic,{fetchImpl:send});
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
  const selected=[...new Set(args)];
  if(!["scan","list","watch","history"].includes(command) || selected.some(t=>!topics.includes(t)))
    throw Error("Use scan, watch, history or list and optional topics: "+topics.join(", "));
  await mkdir(root,{recursive:true});
  const lock=join(root,"writer.lock");
  const handle=await open(lock,"wx");
  try {
    const db=await openStore(join(root,"db"));
    try {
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
