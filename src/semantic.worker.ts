import precomputed from "./catalog-vectors.json";
import {fingerprint} from "./lib/source-lines.mjs";
import {env,pipeline,AutoTokenizer,AutoModelForSequenceClassification} from "@huggingface/transformers";
import wasm from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url";

env.allowLocalModels=false;
const runtime=env.backends.onnx.wasm!;
runtime.numThreads=1;
runtime.wasmPaths={wasm:new URL(wasm,self.location.href).href};
const revision="2c4055b12046f11709e9df2c122e59ffbdc2f900";
const loadEncoder=()=>pipeline("feature-extraction","Xenova/paraphrase-multilingual-MiniLM-L12-v2",
  {revision,dtype:"q8",device:"wasm"});
let encoder:ReturnType<typeof loadEncoder>|undefined;

async function loadVerifier(){
  const name="onnx-community/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7-ONNX";
  const revision="cdc8277b4682665e2f2e87cd83da7da07b153d75";
  const [tokenizer,model]=await Promise.all([
    AutoTokenizer.from_pretrained(name,{revision}),
    AutoModelForSequenceClassification.from_pretrained(name,{revision,dtype:"q8",device:"wasm"})
  ]);
  const labels=(model.config as {id2label?:Record<number,string>}).id2label;
  if(labels?.[0]!=="entailment"||labels?.[1]!=="neutral"||labels?.[2]!=="contradiction")
    throw Error("Unexpected inference labels");
  return {tokenizer,model};
}
let verifier:ReturnType<typeof loadVerifier>|undefined;

// Premise first, hypothesis second. Negative scores represent contradiction.
// Reject overlong pairs instead of silently truncating possible qualifiers.
async function infer(queries:string[],documents:string[]){
  const {tokenizer,model}=await (verifier??=loadVerifier());
  const scores=queries.map(()=>documents.map(()=>0 as number));
  for(let i=0;i<queries.length;i++){
    for(let j=0;j<documents.length;j+=4){
      const batch=documents.slice(j,j+4);
      const inputs=tokenizer(batch,{text_pair:batch.map(()=>queries[i]),padding:true});
      if(inputs.input_ids.dims[1]>512)continue;
      const {logits}=await model(inputs);
      const values=logits.tolist() as number[][];
      values.forEach(([yes,neutral,no],k)=>{
        const max=Math.max(yes,neutral,no);
        const total=Math.exp(yes-max)+Math.exp(neutral-max)+Math.exp(no-max);
        scores[i][j+k]=yes>=no?Math.exp(yes-max)/total:-Math.exp(no-max)/total;
      });
    }
  }
  return scores;
}

type Task={id:number;queries:string[];documents:string[];catalog:boolean};
const index=new Map<string,number[]>();
async function encode(inputs:string[]){
  const model=await (encoder??=loadEncoder());
  const vectors:number[][]=[];
  for(let i=0;i<inputs.length;i+=4){
    const output=await model(inputs.slice(i,i+4),{pooling:"mean",normalize:true});
    vectors.push(...output.tolist() as number[][]);
  }
  return vectors;
}

async function seed(text:string){
  if(index.has(text)||precomputed.revision!==revision)return;
  const key=await fingerprint(text);
  const bytes=(precomputed.entries as Record<string,string>)[key];
  if(!bytes)return;
  const vector=Array.from(Int8Array.from(atob(bytes),c=>c.charCodeAt(0)));
  const norm=Math.hypot(...vector);
  if(norm && vector.length===384)index.set(text,vector.map(x=>x/norm));
}

async function compare({id,queries,documents,catalog}:Task){
  try{
    if(!catalog){
      self.postMessage({id,scores:await infer(queries,documents)});
      return;
    }
    await Promise.all(documents.map(seed));
    const missing=documents.filter(text=>!index.has(text));
    const vectors=await encode([...queries,...missing]);
    missing.forEach((text,i)=>index.set(text,vectors[queries.length+i]));
    const rows=documents.map(text=>index.get(text)!);
    const scores=vectors.slice(0,queries.length).map(q=>
      rows.map(row=>row.reduce((sum,x,i)=>sum+x*q[i],0)));
    self.postMessage({id,scores});
  }catch{self.postMessage({id,scores:null});}
}

let queue=Promise.resolve();
self.onmessage=({data}:{data:Task})=>{queue=queue.then(()=>compare(data));};
