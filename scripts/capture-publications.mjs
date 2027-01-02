import {searchPublications} from "../api/search.js";
import {sourceProof} from "../api/evidence.js";
import {mkdir,writeFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";

const hosts=["foreigners.vilnius.lt","vilnius.lt","socmin.lrv.lt","uzt.lt"];
const pages=new Map();
async function fetchImpl(url,init){
  if(!hosts.includes(new URL(url).hostname))throw Error("Outside snapshot scope");
  if(!pages.has(url)){
    const response=await fetch(url,init);
    if(!response.ok){
      console.error(new URL(url).hostname,"HTTP",response.status);
      await response.body?.cancel();
      throw Error("Publisher unavailable");
    }
    const parts=[];
    let size=0;
    for await(const part of response.body){
      if((size+=part.length)>524288)throw Error("Oversized source");
      parts.push(part);
    }
    pages.set(url,{bytes:Buffer.concat(parts),headers:response.headers});
  }
  const {bytes,headers}=pages.get(url);
  return new Response(bytes,{headers});
}
const topics={};
for(const topic of ["english","learning","support","volunteering","russian","career","family"]){
  const batch=await searchPublications(topic,{fetchImpl});
  const names=batch.sources.filter(x=>x.status==="ok").map(x=>x.source);
  if(names.length!==(["career","support","learning"].includes(topic)?4:3))throw Error("Incomplete "+topic);
  topics[topic]=Object.fromEntries(names.map(name=>[name,batch.results.filter(x=>x.source===name)]));
  await wait(500);
}
const proof=await sourceProof("british-council-free-english");
const passages=proof.passages.filter(p=>/learning materials .*free of charge/i.test(p));
if(passages.length!==1 || passages[0].length>160)throw Error("Review changed British Council text");
const snapshot={retrievedAt:new Date().toISOString(),topics,
  proof:{...proof,context:[],passages}};
const dir=new URL("../coverage/",import.meta.url);
await mkdir(dir,{recursive:true});
await writeFile(new URL("publication-candidate.json",dir),JSON.stringify(snapshot,null,2)+"\n");
