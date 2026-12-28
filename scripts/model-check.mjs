const output=process.env.SB_DEMO_DIR || "coverage/model";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { startModel, model, digest } from "./local-model.mjs";

const port=5196;
const app="http://127.0.0.1:"+port;
const endpoint="http://127.0.0.1:18089/v1/chat/completions";
const scout=process.argv.includes("--scout");
const action=scout?"website_search_scout_signals":"website_search_verified_opportunities";
const prompt=scout?"Найди в Scout сведения о карьере по запросу «карьера» в группе act. Ответь по-русски. Укажи точный URL из evidence и дату checkedAt в формате YYYY-MM-DD.":"Find British Council English resources in the verified directory for Vilnius. Include the exact official source URL and checkedAt date from the directory in your answer.";
const inference=await startModel(port);
let vite, browser;
try {
  vite=await createServer({mode:"local-ai",server:{host:"127.0.0.1",port,strictPort:true,watch:{ignored:["**/coverage/**"]}}});
  await vite.listen();
  browser=await chromium.launch({channel:"chrome"});
  const page=await browser.newPage({viewport:{width:1280,height:950},serviceWorkers:"block"});
  const calls=[], blocked=[];
  await page.route("**/*",route=>{
    const req=route.request();
    if(req.url()===endpoint && req.method()==="POST"){
      calls.push(req.postDataJSON());
      console.log("Model request",calls.length,calls.at(-1).model,calls.at(-1).messages.filter(x=>x.role==="tool").map(x=>x.name));
    }else if(new URL(req.url()).origin!==app){
      blocked.push(new URL(req.url()).origin);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(app);
  if(scout) await page.locator(".language-switch").click();
  await page.locator(".runtime-toggle").click();
  await page.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
  await page.locator("#ns-input").fill(prompt);
  await page.locator("#ns-send").click();
  await page.waitForFunction(()=>document.querySelector(".ns-inputbar")?.dataset.turnActive==="false" &&
    document.querySelectorAll(".ns-msg.bot").length>1,null,{timeout:100000});
  const spans=await page.evaluate(()=>window.__nsweb.trace.events.filter(e=>e.phase==="end" && e.kind==="model_call")
    .map(({respModel,verifiedReal,mock,toolCalls})=>({respModel,verifiedReal,mock,toolCalls})));
  const bot=page.locator("#ns-msgs .ns-msg.bot").last();
  const answer=await bot.innerText();
  const links=await bot.locator("a").evaluateAll(els=>els.map(a=>a.href));
  console.log({spans,answer,links,blocked});
  assert.deepEqual(blocked,[]);
  assert(calls.length>=2 && calls.every(c=>c.model===model));
  assert.equal(spans.length,calls.length);
  assert(spans.every(s=>s.verifiedReal && !s.mock && s.respModel===model));
  assert(calls[0].tools.some(t=>t.function.name===action));
  assert(spans.some(s=>s.toolCalls.includes(action)));
  const messages=calls.at(-1).messages;
  const receipt=messages.find(x=>x.role==="tool" && x.name===action && JSON.parse(x.content).status==="succeeded");
  assert(receipt,"Missing successful directory receipt");
  const tool=messages.flatMap(x=>x.tool_calls??[]).find(t=>t.id===receipt.tool_call_id && t.function.name===action);
  assert(tool);
  const result=JSON.parse(receipt.content).result;
  assert.equal(result.simulated,false);
  const row=result.results.find(x=>x.id===(scout?"career-compass":"british-council-free-english"));
  assert(row);
  const source=(scout?row.evidence.map(e=>e.url):[row.sourceUrl]).find(url=>answer.includes(url)||links.includes(url));
  assert(source);
  if(scout) assert(/[а-яё]{4}/iu.test(answer));
  assert(answer.includes(row.checkedAt));
  const sourceCard=page.locator("section.model-sources[aria-live]");
  const sourceText=await sourceCard.innerText();
  assert(sourceText.includes(row.checkedAt));
  if(scout) {
    assert(!answer.includes("2027-01-08"),"Maintenance deadline in the model answer");
    assert(sourceText.includes("Перепроверить до 2027-01-08"));
  }
  const evidence={sourceText,at:new Date().toISOString(),model,digest,prompt,spans,action,callId:tool.id,args:JSON.parse(tool.function.arguments),
    receipt:{status:"succeeded",simulated:result.simulated,id:row.id,source,checkedAt:row.checkedAt},answer,links,blocked};
  await mkdir(output,{recursive:true});
  await writeFile(scout?output+"/scout.json":output+"/evidence.json",JSON.stringify(evidence,null,2));
  await sourceCard.screenshot({animations:"disabled",path:scout?output+"/scout-sources.png":output+"/directory-sources.png"});
  await bot.screenshot({animations:"disabled",path:scout?output+"/scout.png":output+"/answer.png"});
  console.log("PASS real browser model turn",action,tool.id);
} finally {
  inference.stop();
  await browser?.close();
  await vite?.close();
}
