import {evidenceBackup} from "../src/lib/publication-backup.mjs";
import {latestSnapshot} from "../src/lib/publication-feed.mjs";
import {failureCode,rejectedResponse} from "../src/lib/source-failure.mjs";
import {proposition} from "../src/lib/meaning.mjs";
import {Parser} from "htmlparser2";
import catalog from "../data/verified-opportunities.json" with {type:"json"};
import {statements,fingerprint} from "../src/lib/source-lines.mjs";

const limit=1024*1024;
const ignored=new Set(["script","style","noscript","template","nav","footer","svg","form"]);
const blocks=new Set(["p","div","article","section","li","br","h1","h2","h3","h4","td","tr","title"]);
function visible(html){
  let depth=0,text="";
  const parser=new Parser({
    onopentag(name,attrs){
      if(depth || ignored.has(name) || attrs.hidden!==undefined || attrs["aria-hidden"]==="true") depth++;
      else if(blocks.has(name))text+="\n";
    },
    onclosetag(name){if(depth)depth--;else if(blocks.has(name))text+="\n";},
    ontext(s){if(!depth)text+=s.replace(/\s+/gu," ");}
  });
  parser.end(html);
  return text;
}

export async function sourceProof(id,send=fetch,progress=()=>{}){
  const row=catalog.opportunities.find(o=>o.id===id && o.isSimulation===false);
  if(!row || !row.sourceUrl.startsWith("https://"))throw Error("Unknown source");
  progress("connect");
  const res=await send(row.sourceUrl,{redirect:"manual",credentials:"omit",referrerPolicy:"no-referrer",
    signal:AbortSignal.timeout(8000),headers:{Accept:"text/html",...(id==="british-council-free-english"&&{"Accept-Encoding":"identity"})}});
  progress("headers");
  if(res.status!==200 || res.redirected || (res.url && res.url!==row.sourceUrl) ||
     !/^text\/html(?:;|$)/i.test(res.headers.get("content-type")||"") || Number(res.headers.get("content-length"))>limit){
    await res.body?.cancel().catch(()=>{});
    if(res.status>=300 && res.status<400)throw Error("source_redirected");
    throw rejectedResponse(res,limit);
  }
  progress("body");
  let size=0;
  const chunks=[];
  for await(const part of res.body){
    if((size+=part.length)>limit)throw Error("source_too_large");
    chunks.push(part);
  }
  progress("extract");
  const lines=[...new Set(statements(visible(Buffer.concat(chunks).toString("utf8"))))];
  if(!lines.length || lines.length>4000)throw Error("empty_source");
  const words=s=>new Set(s.toLowerCase().match(/[\p{L}]{4,}/gu));
  const terms=words(row.title+" "+row.cost);
  const ranked=lines.filter(line=>line.length<=320)
    .map(line=>({line,score:[...words(line)].filter(t=>terms.has(t)).length,typed:!!proposition(line)}))
    .sort((a,b)=>Number(b.typed)-Number(a.typed)||b.score-a.score);
  const context=ranked.filter(r=>r.score>=2).slice(0,2).map(r=>r.line);
  const passages=ranked.slice(0,24).map(r=>r.line);
  return {id,context,passages,url:row.sourceUrl,checkedAt:new Date().toISOString(),hashes:await Promise.all(lines.map(fingerprint))};
}

export default async function handler(req,res){
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  const id=/^\/api\/evidence\?id=([a-z0-9-]+)$/.exec(req.url??"")?.[1];
  if(req.method!=="GET" || !id || !catalog.opportunities.some(o=>o.id===id) ||
     req.headers?.["transfer-encoding"] || Number(req.headers?.["content-length"]??0)!==0){
    res.statusCode=400;return res.end("{}");
  }
  let stage="lookup";
  try{
    const proof=await sourceProof(id,fetch,value=>{stage=value;});
    res.statusCode=200;res.end(JSON.stringify(proof));
  }catch(error){
    const reason=failureCode(error);
    const row=catalog.opportunities.find(o=>o.id===id && o.isSimulation===false);
    const saved=row && evidenceBackup(id,row.sourceUrl,Date.now(),await latestSnapshot());
    res.statusCode=saved?200:503;
    res.end(JSON.stringify({...saved,reason,stage}));
  }
}
