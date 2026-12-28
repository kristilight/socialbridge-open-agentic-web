const output=process.env.SB_DEMO_DIR || "coverage/model";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { startModel, model, digest } from "./local-model.mjs";
import {createPeerServers} from "./peer-sites.mjs";

const running=process.argv.includes("--running"); const port=running?5173:5196;
const app="http://127.0.0.1:"+port;
const endpoint="http://127.0.0.1:18089/v1/chat/completions";
const peers=createPeerServers({handoffPort:port});
let vite,browser,inference;
async function run(network,decision){
  const origin="http://127.0.0.1:"+(network==="language_programs"?4174:4176);
  const fixture=network==="language_programs"?"NS-ENG-01":"OR-ENG-01";
  const prompt="Please test the simulated partner network. Call "+network+" with request: Describe demo fixture "+fixture+" and its schedule. Return the fixture code and time. No booking. If declined, stop.";
  const page=await browser.newPage({serviceWorkers:"block"});
  const calls=[],contacts=[],blocked=[];
  let approved=false;
  const shot=async(locator,label)=>locator.screenshot({animations:"disabled",path:output+"/"+network+"-"+decision+"-"+label+".png"});
  const posts=[], receipts=[];
  page.on('response',async r=>{if(r.url().startsWith(origin+'/demo/') && r.ok() && r.request().method()==='POST') receipts.push(await r.json());});
  await page.route("**/*",route=>{
    const req=route.request(), url=new URL(req.url());
    if(req.url()===endpoint && req.method()==="POST"){
      calls.push(req.postDataJSON());
      console.log("inference",calls.length,calls.at(-1).messages.filter(x=>x.role==="tool").map(x=>x.name));
    }else if(url.origin===origin && approved && req.method()==="POST" && ["/demo/claim","/demo/check"].includes(url.pathname) && !req.headers().authorization && !req.headers().cookie){
      const body=req.postDataJSON();
      assert.deepEqual(Object.keys(body).sort(),["key","operationId","serviceId","session"]);
      posts.push({path:url.pathname,body});
    }else if(url.origin===origin && approved && req.method()==="GET" && !req.headers().authorization && !req.headers().cookie){
      contacts.push(url.pathname);
    }else if(url.origin!==app){
      blocked.push(url.origin);return route.abort();
    }
    return route.continue();
  });
  await page.goto(app);
  await page.locator(".runtime-toggle").click();
  await page.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
  const ask=async text=>{
    await page.locator("#ns-input").fill(text);
    await page.locator("#ns-send").click();
  };
  await page.getByRole("button",{name:network==="language_programs"?/Northstar ·/:/Open Routes ·/}).first().click();
  assert.equal(await page.locator("#ns-input").inputValue(),prompt);
  assert.equal(calls.length,0);
  await page.locator("#ns-send").click();
  const consent=page.locator(".ns-consent").last();
  await consent.waitFor({timeout:60000});
  console.log("consent",await consent.innerText());
  assert((await consent.innerText()).includes(new URL(origin).host));
  assert.deepEqual(contacts,[]);assert.deepEqual(blocked,[]);
  await shot(consent,"consent");
  const activity=page.locator(".sb-activity");
  await page.locator('.sb-activity[data-result="decision"]').waitFor({timeout:5000});
  approved=decision==="allow";
  await consent.locator('[data-d="'+decision+'"]').click();
  await page.waitForFunction(()=>document.querySelector(".ns-inputbar")?.dataset.turnActive==="false",null,{timeout:100000});
  const events=await page.evaluate(()=>window.__nsweb.trace.events.filter(e=>e.phase==="end").map(({kind,network,peerOrigin,status,respModel,verifiedReal,toolCalls})=>({kind,network,peerOrigin,status,respModel,verifiedReal,toolCalls})));
  const answer=await page.locator("#ns-msgs .ns-msg.bot").last().innerText();
  const models=events.filter(e=>e.kind==="model_call");
  const remote=events.filter(e=>e.kind==="remote_call" && e.status==="ok");
  const tool=calls[1+(approved?1:0)].messages.find(m=>m.role==="tool"&&m.name===network);
  const call=calls[1+(approved?1:0)].messages.flatMap(m=>m.tool_calls??[]).find(c=>c.id===tool?.tool_call_id);
  console.log(network,decision,contacts,blocked,answer.slice(0,160));
  assert(call && call.function.name===network);
  assert.equal(models.length,approved?3:2);
  assert(models[0].toolCalls.includes(network));
  assert(models.every(e=>e.verifiedReal && e.respModel===model));
  assert.deepEqual(blocked,[]);
  assert.equal(posts.length,0);
  const evidence={network,decision,fixture,prompt,answer,model,digest,models,remote,callId:call.id,
    toolResponse:approved?JSON.parse(tool.content).text:tool.content,contacts,blocked,contactsBeforeConsent:0};
  await activity.locator("summary").click();
  evidence.activity=await activity.getAttribute("data-result");
  evidence.actions=await activity.locator("code").allTextContents();
  await shot(activity,"activity");
  assert.equal(evidence.activity,approved?"answered":"declined");
  assert(evidence.actions.includes("model_call"));
  const save=async()=>writeFile(output+"/"+network+"-"+decision+".json",JSON.stringify(evidence,null,2));
  if(!approved){
    assert.equal(remote.length,0);
    assert.deepEqual(contacts,[]);
    assert.match(tool.content,/declined/);
    assert.equal(await page.locator(".peer-proposal").count(),0);
    await save();
    await page.close();
    return;
  }
  assert.equal(remote.length,1);
  assert.equal(remote[0].network,network);
  assert.deepEqual(contacts,["/agent-manifest.json","/"+network+".network.json","/links.json"]);
  assert(JSON.parse(tool.content).text.includes(fixture));
  assert(answer.includes(fixture));
  const review=page.locator(".peer-proposal button");
  if(!await review.count()) console.log(await page.evaluate(()=>window.__nsweb.trace.events.filter(e=>e.kind==="remote_call"&&e.phase==="end").map(e=>[e.fetchedUrls,e.responsePreview])));
  await review.click({timeout:4000});
  assert((await page.locator(".booking-summary").innerText()).includes(origin));
  await shot(page.locator(".modal"),"review");
  await page.keyboard.press("Escape");
  evidence.cancelledBeforeSend=true;
  assert.equal(posts.length,0);
  await review.click();
  await page.locator(".peer-confirm").click();
  const state=async state=>page.locator('.operation-card [data-state="'+state+'"]').first().waitFor({timeout:10000});
  const get=()=>page.evaluate(()=>window.socialBridgeDataset.operations[0]);
  const lost=network==="language_programs";
  await state(lost?"outcome_unknown":"succeeded");
  const first=await get();
  assert.equal(first.attempts,1);
  assert.equal(posts.length,1);
  assert.equal(posts[0].body.operationId,first.id);
  assert.equal(posts[0].body.serviceId,fixture);
  assert.equal(receipts.length,lost?0:1);
  evidence.first=first;
  await shot(page.locator(".operation-card"),"initial");
  const readStatus=async expected=>{
    await page.locator(".runtime-toggle").click();
    await page.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
    const start=calls.length;
    await ask("Use website_get_handoff_status now. Report the exact state and attempt count of my simulated OpenHandoff operation. Read only. Do not book or contact any partner.");
    await page.waitForFunction(()=>document.querySelector(".ns-inputbar")?.dataset.turnActive==="false"&&document.querySelectorAll(".ns-msg.bot").length>1,null,{timeout:100000});
    const messages=calls.slice(start).at(-1).messages;
    const status=messages.find(m=>m.role==="tool"&&m.name==="website_get_handoff_status");
    const reply=await page.locator("#ns-msgs .ns-msg.bot").last().innerText();
    console.log("status",reply.slice(0,250));
    assert(status);
    assert(messages.flatMap(m=>m.tool_calls??[]).some(t=>t.id===status.tool_call_id && t.function.name===status.name));
    const op=JSON.parse(status.content).result.operations.find(o=>o.id===first.id);
    assert.equal(op.state,expected);assert.equal(op.attempts,1);
    const spans=await page.evaluate(()=>window.__nsweb.trace.events.filter(e=>e.phase==="end" && e.kind==="model_call")
      .map(({respModel,verifiedReal,mock,toolCalls})=>({respModel,verifiedReal,mock,toolCalls})));
    assert(spans.length>=2&&spans.every(s=>s.verifiedReal && !s.mock && s.respModel===model));
    assert.match(reply,expected==="succeeded"?/succes|succeed|confirmed/i:/unknown|uncertain|unconfirmed/i);
    assert.match(reply,/1|one/i);
    return {op,reply,callId:status.tool_call_id,spans};
  };
  if(lost){
    await review.click();
    assert.equal(posts.length,1);
    await page.reload();
    await state("outcome_unknown");
    evidence.unknownRead=await readStatus("outcome_unknown");
    assert.equal(await page.locator(".retry-button").count(),0);
    // Drop one verification request before it reaches the independent site.
    await page.route(origin+"/demo/check",r=>r.abort("internetdisconnected"),{times:1});
    await page.locator(".operation-card .verify-button").first().click();
    await page.locator(".peer-confirm").click();
    await page.locator('.operation-card [data-event="verification_unavailable"]').waitFor();
    assert.equal((await get()).state,"outcome_unknown");
    assert.equal(await page.locator(".retry-button").count(),0);
    evidence.failedCheck="outcome_unknown";
    await shot(page.locator(".operation-card"),"offline");
    await page.locator(".operation-card .verify-button").first().click();
    assert.equal(posts.length,1);
    await page.locator(".peer-confirm").click();
    await state("succeeded");
    assert.deepEqual(posts[1].body,posts[0].body);
    assert.equal(posts[1].path,"/demo/check");
  }
  const last=await get();
  assert.equal(first.id,last.id);
  assert.equal(last.attempts,1);
  assert.equal(receipts.length,1);
  assert.equal(receipts[0].attempts,1);
  assert.equal(receipts[0].accepted,1);
  assert.equal(receipts[0].reference,last.proof.reference);
  assert.deepEqual(blocked,[]);
  Object.assign(evidence,{last,requests:posts.map(p=>p.path),accepted:receipts[0].accepted,attempts:receipts[0].attempts});
  console.log("handoff",first.state,last.state,evidence.requests);
  await save();
  await shot(page.locator(".operation-card"),"receipt");
  if(lost){
    await page.reload();
    await state("succeeded");
    evidence.statusRead=await readStatus("succeeded");
    assert.equal(posts.length,2);
    assert.deepEqual(blocked,[]);
    await save();
  }
  await page.close();
}
try{
  if(!running){ await peers.listen();
  inference=await startModel(port);
  vite=await createServer({mode:"local-ai",server:{host:"127.0.0.1",port,strictPort:true,watch:{ignored:["**/coverage/**"]}}});
  await vite.listen(); }
  browser=await chromium.launch({channel:"chrome"});
  await mkdir(output,{recursive:true});
  let ran=0;
  for(const [network,choice] of [["language_programs","allow"],["backup_courses","decline"],["backup_courses","allow"]]){
    if(process.env.HANDOFF_CASE && process.env.HANDOFF_CASE!==network+"-"+choice) continue;
    ran++;await run(network,choice);
    console.log("PASS",network,choice);
  }
  assert(ran>0);
}finally{
  inference?.stop();if(!running) peers.close();await browser?.close();await vite?.close();
}
