import {cleanScan} from "./scan-cleanup.mjs";
import {mkdtemp,copyFile,unlink,rmdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import { createRequire } from "node:module";
import { createCanvas } from "@napi-rs/canvas";
import { createWorker } from "tesseract.js";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { hash } from "./store.mjs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

const markers={
  provider:[/successful tenderer|name of (?:the )?winner|winning bidder|laimėtojo pavadinimas|zwycięski wykonawca|izraudzītais pretendents|edukas pakkuja|исполнитель контракта/iu],
  registration:[/registration (?:form|is open|is closed)|applications (?:are open|are closed)|registracijos forma|reģistrācijas (?:veidlapa|anketa)|registreerimisvorm|formularz zgłoszeniowy|регистрация (?:открыта|закрыта)/iu],
  funding:[/(?:\bEUR\b|€)\s*\d|\d\s*(?:EUR\b|€)/iu,
    /budget|grant amount|financ|funding|finansavim|dotacij|finanzierung|förderung|фінансув|финансир|бюджет|dofinansowan|financement|biudžet/iu],
  conditions:[/applicants? must|eligible (?:participants|applicants|countries)|in order to be eligible/iu,
    /eligib|applicants?|participat|tinkam|pareiškėj|teilnahme|antragsteller|участ|заявител|wnioskodawc|demandeurs|заявник/iu],
  deadline:[/deadline for submission|submission deadline|apply by/iu,
    /deadline|closing date|terminas|frist|кінцев|срок подачи|крайний срок|termin składania|date limite|paraiškų teikimo/iu],
  authority:[/contracting authority|granting authority|perkančioji organizacija|zamawiający|заказчик|pouvoir adjudicateur|auftraggeber/iu],
  procurement:[/public procurement|contract award|invitation to tender|viešasis pirkimas|przetarg|закупк|marché public|ausschreibung/iu],
  legal:[/regulation \(EU\)|legal basis|article \d+|teisinis pagrindas|podstawa prawna|постановлен|правовое основание|rechtsgrundlage/iu],
  reference:[/call (?:id|identifier)|reference number|notice number|[A-Z]{3,}-[A-Z]{2,}-20\d\d-|номер извещения|\b(?:documentId|noticeId|resourceId)=\d{6,12}\b|\b\d{1,8}-20\d\d\b/iu],
  exclusions:[/not eligible|ineligible|exclusion criteria|не допуска|не вправе|netinkam|wykluczen|nicht förderfähig/iu],
};

export function extractPage(text,page){
  const found=[];
  for(const [field,patterns] of Object.entries(markers)){
    const spans=[];
    for(const pattern of patterns){
      for(const match of text.matchAll(new RegExp(pattern,"giu"))){
        const index=match.index;
        if(spans.some(([a,b])=>index>=a && index<b)) continue;
        const a=Math.max(0,index-90),b=Math.min(text.length,index+180);
        const excerpt=text.slice(a,b);
        if(/\.{6}/.test(excerpt)) continue;
        found.push({page,field,text:excerpt});
        spans.push([a,b]);
        if(spans.length===3) break;
      }
      if(spans.length===3) break;
    }
  }
  return found;
}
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
const require=createRequire(import.meta.url);
async function startOcr(){
  const language=process.env.SCOUT_OCR_LANG || "eng";
  if(!["eng","rus","lit"].includes(language)) throw Error("Unsupported OCR language");
  const codes=language==="eng"?["eng"]:[language,"eng"];
  const langPath=await mkdtemp(join(tmpdir(),"scout-languages-"));
  const files=[];
  try{
    for(const code of codes){
      const name=code+".traineddata.gz";
      const source=require("@tesseract.js-data/"+code).langPath;
      await copyFile(join(source,name),join(langPath,name));
      files.push(join(langPath,name));
    }
    const languages=codes.join("+");
    const worker=await createWorker(languages,1,{langPath,cacheMethod:"none",errorHandler:()=>{}});
    return {worker,languages};
  }finally{
    await Promise.all(files.map(file=>unlink(file)));
    await rmdir(langPath);
  }
}

async function recognize(page,worker){
  const {width,height}=page.getViewport({scale:1});
  const scale=Math.min(3,2400/Math.max(width,height),Math.sqrt(4000000/(width*height)));
  const viewport=page.getViewport({scale});
  const canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
  await page.render({canvas,canvasContext:canvas.getContext("2d"),viewport}).promise;
  const raw=(await worker.recognize(canvas.toBuffer("image/png"))).data;
  const cleaned=cleanScan(canvas);
  if(!cleaned)return raw;
  const enhanced=(await worker.recognize(cleaned.canvas.toBuffer("image/png"))).data;
  const score=result=>result.confidence*Math.sqrt(result.text.trim().length);
  if(score(enhanced)>score(raw) && enhanced.confidence>=50)
    return {...enhanced,correction:cleaned.angle};
  return raw;
}

export async function inspectPdf(bytes) {
  if(bytes.length>maxBytes || Buffer.from(bytes.subarray(0,5)).toString()!=="%PDF-") throw Error("Invalid PDF");
  const task=getDocument({data:Uint8Array.from(bytes),isEvalSupported:false,useSystemFonts:false,
    disableFontFace:true,verbosity:0,stopAtErrors:true});
  let engine,scans=0;
  try {
    const pdf=await task.promise;
    if(pdf.numPages>80) throw Error("Page limit");
    const excerpts=[];
    let length=0;
    for(let page=1;page<=pdf.numPages;page++){
      const current=await pdf.getPage(page);
      const {items}=await current.getTextContent();
      let text=items.map(item=>item.str??"").join(" ").replace(/\s+/gu," ").trim();
      let ocr;
      if(text.length<16){
        const {fnArray}=await current.getOperatorList();
        if(fnArray.some(op=>[OPS.paintImageXObject,OPS.paintInlineImageXObject,OPS.paintImageMaskXObject].includes(op))){
          if(++scans>6) throw Error("OCR page limit");
          engine??=await startOcr();
          const result=await recognize(current,engine.worker);
          if(result.text.trim().length>text.length){
            text=result.text.replace(/\s+/gu," ").trim();
            ocr={language:engine.languages,confidence:result.confidence,correction:result.correction};
          }
        }
      }
      current.cleanup();
      length+=text.length;
      if(length>1000000) throw Error("Text limit");
      excerpts.push(...extractPage(text,page).map(e=>ocr?{...e,ocr}:e));
    }
    if(!length) throw Error("No readable text");
    return {documentHash:hash(bytes),excerpts};
  } finally {await engine?.worker.terminate();await task.destroy();}
}

if(!isMainThread && workerData instanceof Uint8Array)
  parentPort.postMessage(await inspectPdf(workerData));
