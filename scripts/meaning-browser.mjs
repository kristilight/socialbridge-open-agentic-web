// Opt-in integration test. Downloads the pinned verification model in Chrome.
import assert from "node:assert/strict";
import {readdirSync} from "node:fs";
import {preview} from "vite";
import {chromium} from "playwright-core";
import {compareClaim} from "../src/lib/meaning.mjs";

const origin="http://127.0.0.1:5398";
const file=readdirSync("dist/assets").find(f=>/^semantic\.worker-.+\.js$/.test(f));
assert.ok(file,"Build the app first");
const server=await preview({preview:{port:5398,host:"127.0.0.1",strictPort:true}});
let browser;
try{
  browser=await chromium.launch({channel:"chrome"});
  const page=await browser.newPage();
  const external=[];
  page.on("request",r=>{
    if(new URL(r.url()).origin!==origin)external.push([r.method(),r.url()]);
  });
  await page.goto(origin);
  const documents=["The course is free of charge.","Registration is open.","The course is offered online."];
  const queries=["За обучение платить не нужно.","Регистрация закрыта.","Этот курс доступен онлайн."];
  const scores=await page.evaluate(({path,queries,documents})=>new Promise((resolve,reject)=>{
    const worker=new Worker(path,{type:"module"});
    const timer=setTimeout(()=>reject(Error("Verification timeout")),300000);
    worker.onmessage=e=>{clearTimeout(timer);worker.terminate();resolve(e.data.scores);};
    worker.onerror=()=>reject(Error("Worker failed"));
    worker.postMessage({id:1,queries,documents,catalog:false});
  }),{path:"/assets/"+file,queries,documents});
  assert.equal(scores?.length,3);
  assert.ok(scores[0][0]>0.5 && scores[1][1]<-0.5 && scores[2][2]>0.5);
  assert.deepEqual(queries.map((q,i)=>compareClaim(q,documents,scores[i]).kind),
    ["equivalent","conflict","equivalent"]);
  assert.ok(external.every(([method,url])=>method==="GET"&&
    ![...queries,...documents].some(line=>decodeURI(url).includes(line))));
  console.log("PASS multilingual inference",scores.map((r,i)=>r[i].toFixed(3)));
}finally{await browser?.close();await server.close();}
