import baseline from "../../data/publication-snapshot.json" with {type:"json"};
import {fingerprint} from "./source-lines.mjs";

export const releases="https://api.github.com/repos/kristilight/socialbridge-open-agentic-web/releases";
export const tag="public-source-cache-v1";
const prefix="SocialBridge v1\n";
export function encodeFeed(data){
  const body=prefix+Buffer.from(JSON.stringify(data)).toString("base64");
  if(body.length>60000)throw Error("Oversized publication feed");
  return body;
}
const origins={
  "Foreigners in Vilnius":"https://foreigners.vilnius.lt",
  "Vilnius":"https://vilnius.lt",
  "Socialinės apsaugos ir darbo ministerija":"https://socmin.lrv.lt",
  "Užimtumo tarnyba":"https://uzt.lt"
};
const check=ok=>{if(!ok)throw Error("Invalid publication feed");};
const timestamp=(value,now)=>check(typeof value==="string" &&
  new Date(value).toISOString()===value && Date.parse(value)<=now);

// Rebuild the public response from allowed fields. Never forward release metadata.
export async function validateFeed(input,now=Date.now()){
  timestamp(input.retrievedAt,now);
  const topics={};
  for(const [topic,expected] of Object.entries(baseline.topics)){
    const saved={};
    for(const source of Object.keys(expected)){
      const rows=input.topics[topic][source];
      check(Array.isArray(rows)&&rows.length<=4);
      const seen=new Set();
      saved[source]=rows.map(({title,url,sourceLanguage,status,source:name})=>{
        const u=new URL(url);
        check(name===source && status==="lead" && typeof title==="string" &&
          title.trim() && title.length<=220 && !/[<>\p{Cc}]/u.test(title) &&
          u.href===url && url.length<=2000 && u.origin===origins[source] &&
          !u.username && !u.password && !/[?#]/.test(url) &&
          !u.pathname.startsWith("/wp-json/") && !seen.has(url) &&
          [undefined,"lt","en","uk","ru"].includes(sourceLanguage));
        seen.add(url);
        return {source,title,url,status,...(sourceLanguage?{sourceLanguage}:{})};
      });
    }
    topics[topic]=saved;
  }
  const {id,url,passages,hashes,checkedAt}=input.proof;
  timestamp(checkedAt,now);
  check(id===baseline.proof.id && url===baseline.proof.url &&
    JSON.stringify(passages)===JSON.stringify(baseline.proof.passages) &&
    Array.isArray(hashes) && hashes.length<=4000 &&
    hashes.every(h=>typeof h==="string"&&/^[a-f0-9]{64}$/.test(h)) &&
    hashes.includes(await fingerprint(passages[0])));
  return {retrievedAt:input.retrievedAt,topics,proof:{id,url,passages,hashes,checkedAt,context:[]}};
}

export async function readFeed(send=fetch){
  const response=await send(releases+"/tags/"+tag,{redirect:"error",credentials:"omit",
    headers:{Accept:"application/vnd.github+json"},signal:AbortSignal.timeout(2500)});
  if(response.status===404)return;
  check(response.ok && !response.redirected && response.body);
  const parts=[];
  let bytes=0;
  for await(const part of response.body){
    check((bytes+=part.length)<=100000);
    parts.push(part);
  }
  const release=JSON.parse(Buffer.concat(parts).toString());
  check(release.tag_name===tag && release.prerelease===true && release.draft===false &&
    typeof release.body==="string" && release.body.replaceAll("\r\n","\n").startsWith(prefix));
  const payload=release.body.replaceAll("\r\n","\n").slice(prefix.length);
  return validateFeed(JSON.parse(Buffer.from(payload,"base64").toString()));
}

export function createFeedReader(load=readFeed){
  let best=baseline, pending, next=0;
  return async function current(){
    if(Date.now()<next)return best;
    if(!pending)pending=Promise.resolve().then(load).then(value=>{
      if(value){
        if(value.retrievedAt>best.retrievedAt)best={...best,topics:value.topics,retrievedAt:value.retrievedAt};
        if(value.proof.checkedAt>best.proof.checkedAt)best={...best,proof:value.proof};
      }
      next=Date.now()+(value?3600000:300000);
    }).catch(()=>{next=Date.now()+300000;}).finally(()=>{pending=undefined;});
    await pending;
    return best;
  };
}
const current=createFeedReader();
export const latestSnapshot=()=>process.env.VERCEL_ENV==="production"?current():baseline;
