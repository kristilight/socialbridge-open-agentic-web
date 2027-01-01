import {mkdir,readFile,rename,writeFile,open,unlink} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {setTimeout as sleep} from "node:timers/promises";
import signals from "../../data/scout-signals.json" with {type:"json"};
import catalog from "../../data/verified-opportunities.json" with {type:"json"};

const city="https://foreigners.vilnius.lt";
const known=new Set(JSON.stringify([signals,catalog]).match(/https:[^" ]+/g));
async function get(url,send,body){
  const response=()=>send(url,{redirect:"error",credentials:"omit",signal:AbortSignal.timeout(20000),
    ...(body && {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
  let res;
  for(let attempt=0;attempt<3;attempt++){
    try{
      res=await response();
      if(res.ok || ![408,502,503,504].includes(res.status) || attempt===2) break;
      await res.body?.cancel();
    }catch(error){
      if(attempt===2){
        console.error(new URL(url).hostname,"network error",error.cause?.code??error.name);
        throw error;
      }
    }
    await sleep(1000*(attempt+1));
  }
  if(!res.ok) console.error(new URL(url).hostname,"HTTP",res.status);
  if(!res.ok || res.redirected || (res.url && res.url!==url) ||
    res.headers.get("content-type")?.split(";")[0] !== (body?"application/json":"text/html"))
    throw Error("Unexpected source response");
  const parts=[];
  let size=0;
  for await(const part of res.body){
    if((size+=part.length)>8000000) throw Error("Source too large");
    parts.push(part);
  }
  return Buffer.concat(parts).toString();
}

async function ted(kind,send){
  const type=kind==="award"?"can-standard":"cn-standard";
  const {notices}=JSON.parse(await get("https://api.ted.europa.eu/v3/notices/search",send,{
    query:"buyer-country=LTU AND classification-cpv=80* AND notice-type="+type+" SORT BY publication-date DESC",
    fields:["publication-number","publication-date","notice-type","title-proc","winner-name"],limit:50,page:1
  }));
  return notices.flatMap(n=>{
    const id=n["publication-number"],date=n["publication-date"]?.slice(0,10);
    const title=n["title-proc"]?.lit??n["title-proc"]?.eng;
    if(n["notice-type"]!==type || !/^\d{1,8}-\d{4}$/.test(id) || !/^\d{4}-\d\d-\d\d$/.test(date))
      throw Error("Invalid notice");
    const names=n["winner-name"]?.lit??n["winner-name"]?.eng??[];
    if(!Array.isArray(names)||names.some(v=>typeof v!=="string"||!v.trim())) throw Error("Invalid names");
    if(kind==="award" && !names.length) return [];
    return [{kind,url:"https://ted.europa.eu/en/notice/-/detail/"+id,date,
      title:typeof title==="string"?title:id,...(kind==="award"&&{winners:[...new Set(names)].sort()})}];
  });
}

const clean=s=>s.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
async function intake(send,errors){
  const html=await get(city+"/en/news/",send);
  const links=[...html.matchAll(/<a\s+href=["'](https:\/\/foreigners\.vilnius\.lt\/new\/[a-z0-9-]+\/)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  if(!links.length) throw Error("Missing news");
  const rows=[];
  for(const [,url,preview] of links.slice(0,15)){
    if(!/regist|enrol|apply/i.test(clean(preview))) continue;
    try{
      const page=await get(url,send);
      const heading=page.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      if(!heading) throw Error("Missing title");
      const title=clean(heading[1]),body=clean(page.slice(heading.index));
      if(/registration (?:is )?(?:now )?open|register now|applications (?:are )?open/i.test(title) &&
        /registration form|register here|apply here/i.test(body) &&
        !/closed|no longer|fully booked|no (?:more )?(?:places|seats)|registration (?:has )?ended|cancelled/i.test(body))
        rows.push({kind:"intake-lead",url,title,date:null});
    }catch{errors.push(url);}
  }
  return rows;
}

export async function scan(previous={},send=fetch,tedOnly=false){
  const errors=[],seen={...previous},changes=[];
  for(const kind of (tedOnly?["tender","award"]:["tender","award","intake"])){
    try{
      const rows=kind==="intake"?await intake(send,errors):await ted(kind,send);
      for(const row of rows){
        const old=seen[row.url];
        if(JSON.stringify(old)!==JSON.stringify(row))
          changes.push({...row,change:old?"updated":known.has(row.url)?"known-url":"first-seen",status:"needs-review"});
        seen[row.url]=row;
      }
    }catch{errors.push(kind);}
  }
  return {seen,changes,errors};
}

async function run(){
  const dir=new URL("../../coverage/",import.meta.url);
  await mkdir(dir,{recursive:true});
  const file=new URL("scout-radar.json",dir),temp=new URL("scout-radar.tmp",dir);
  const lock=await open(temp,"wx");
  try{
    const previous=await readFile(file,"utf8").then(JSON.parse).catch(e=>{
      if(e.code==="ENOENT") return {};
      throw e;
    });
    if(!previous || typeof previous!=="object" || Array.isArray(previous)) throw Error("Invalid history");
    const {seen,...report}=await scan(previous,fetch,process.argv.includes("--ted-only"));
    await lock.writeFile(JSON.stringify(seen));
    await lock.close();
    await rename(temp,file);
    console.log(JSON.stringify({checkedAt:new Date(),...report}));
    return report.errors.length?1:0;
  }catch(e){
    await lock.close();
    await unlink(temp);
    throw e;
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  do{
    process.exitCode=await run();
    if(process.argv[2]!=="--watch") break;
    await sleep(86400000);
  }while(true);
}
