import {env,pipeline} from "@huggingface/transformers";
import {writeFile} from "node:fs/promises";
import catalog from "../data/verified-opportunities.json" with {type:"json"};
import {fingerprint} from "../src/lib/source-lines.mjs";

env.cacheDir="coverage/semantic-model";
env.allowLocalModels=false;
const revision="2c4055b12046f11709e9df2c122e59ffbdc2f900";
const model=await pipeline("feature-extraction","Xenova/paraphrase-multilingual-MiniLM-L12-v2",
  {revision,dtype:"q8",device:"cpu"});
const entries={};
const rows=catalog.opportunities.filter(o=>!o.isSimulation);
const documents=[...rows.map(o=>[o.title,o.provider,...o.criteria].join(". ")),...rows.map(o=>o.title)];
for(let i=0;i<documents.length;i+=4){
  const batch=documents.slice(i,i+4);
  const vectors=(await model(batch,{pooling:"mean",normalize:true})).tolist();
  for(const [j,text] of batch.entries()){
    const v=vectors[j];
    if(v.length!==384 || !v.every(Number.isFinite))throw Error("Invalid vector");
    const scale=127/Math.max(...v.map(Math.abs));
    entries[await fingerprint(text)]=Buffer.from(Int8Array.from(v,x=>Math.round(x*scale))).toString("base64");
  }
}
await writeFile(new URL("../src/catalog-vectors.json",import.meta.url),JSON.stringify({revision,entries},null,2)+"\n");
console.log("Indexed",Object.keys(entries).length,"public titles and descriptions");
