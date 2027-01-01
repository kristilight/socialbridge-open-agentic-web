// Keep each model lazy and reuse it across requests in this tab.
type RequestJob={finish:(scores:number[][]|null)=>void};
function client(catalog:boolean){
  let worker:Worker|undefined;
  let sequence=0;
  let idle:number|undefined;
  const pending=new Map<number,RequestJob>();
  function release(){
    window.clearTimeout(idle);
    worker?.terminate();
    worker=undefined;
  }
  function acquire(){
    window.clearTimeout(idle);
    if(worker)return worker;
    const instance=new Worker(new URL("../semantic.worker.ts",import.meta.url),{type:"module"});
    worker=instance;
    instance.onmessage=({data})=>{
      if(worker!==instance)return;
      pending.get(data.id)?.finish(data.scores);
    };
    instance.onerror=instance.onmessageerror=()=>{
      if(worker!==instance)return;
      release();
      for(const job of pending.values())job.finish(null);
    };
    return instance;
  }

  return function compare(queries:string[],documents:string[],signal:AbortSignal){
    return new Promise<number[][]>((resolve,reject)=>{
      if(signal.aborted)return reject(signal.reason);
      if(!documents.length)return resolve(queries.map(()=>[]));
      const instance=acquire(),id=++sequence;
      const abort=()=>finish(null);
      const timeout=window.setTimeout(abort,catalog?180000:300000);
      function finish(scores:number[][]|null){
        if(!pending.delete(id))return;
        window.clearTimeout(timeout);
        signal.removeEventListener("abort",abort);
        const valid=Array.isArray(scores)&&scores.length===queries.length&&scores.every(row=>
          Array.isArray(row)&&row.length===documents.length&&row.every(Number.isFinite));
        if(!pending.size){
          if(!valid)release();
          else idle=window.setTimeout(release,180000);
        }
        if(valid)resolve(scores!);
        else reject(Error("Model unavailable or cancelled"));
      }
      pending.set(id,{finish});
      signal.addEventListener("abort",abort,{once:true});
      instance.postMessage({id,queries,documents,catalog});
    });
  }
}
export const searchVectors=client(true);
export const compareEvidence=client(false);
