import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { hash } from "./store.mjs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

const markers={
  funding:[/(?:\bEUR\b|€)\s*\d|\d\s*(?:EUR\b|€)/iu,
    /budget|grant amount|financ|funding|finansavim|dotacij|finanzierung|förderung|фінансув/iu],
  conditions:[/applicants? must|eligible (?:participants|applicants|countries)|in order to be eligible/iu,
    /eligib|applicants?|participat|tinkam|pareiškėj|teilnahme|antragsteller|участ/iu],
  deadline:[/deadline for submission|submission deadline|apply by/iu,
    /deadline|closing date|terminas|frist|кінцев/iu],
};
export const maxBytes=8*1024*1024;
export function readDocument(bytes) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{
      workerData:bytes,execArgv:[],resourceLimits:{maxOldGenerationSizeMb:256},
    });
    const timer=setTimeout(()=>{void worker.terminate();reject(Error("PDF timeout"));},20000);
    worker.once("error",reject);
    worker.once("message",result=>{resolve(result);void worker.terminate();});
    worker.once("exit",()=>{clearTimeout(timer);reject(Error("PDF worker ended"));});
  });
}
export async function inspectPdf(bytes) {
  if(bytes.length>maxBytes || Buffer.from(bytes.subarray(0,5)).toString()!=="%PDF-") throw Error("Invalid PDF");
  const task=getDocument({data:Uint8Array.from(bytes),isEvalSupported:false,useSystemFonts:false,
    disableFontFace:true,verbosity:0,stopAtErrors:true});
  try {
    const pdf=await task.promise;
    if(pdf.numPages>80) throw Error("Page limit");
    const excerpts=[];
    let length=0;
    for(let page=1;page<=pdf.numPages;page++){
      const current=await pdf.getPage(page);
      const {items}=await current.getTextContent();
      const text=items.map(item=>item.str??"").join(" ").replace(/\s+/gu," ").trim();
      current.cleanup();
      length+=text.length;
      if(length>1000000) throw Error("Text limit");
      for(const [field,patterns] of Object.entries(markers)) {
        for(const pattern of patterns){
          const index=text.search(pattern);
          if(index===-1) continue;
          const excerpt=text.slice(Math.max(0,index-90),index+180);
          if(!/\.{6}/.test(excerpt)) excerpts.push({page,field,text:excerpt});
          break;
        }
      }
    }
    if(!length) throw Error("No readable text");
    return {documentHash:hash(bytes),excerpts};
  } finally {await task.destroy();}
}

if(!isMainThread && workerData instanceof Uint8Array)
  parentPort.postMessage(await inspectPdf(workerData));
