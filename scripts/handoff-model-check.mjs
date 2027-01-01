import {bundled} from "./model-profile.mjs";
const output=process.env.SB_DEMO_DIR || "coverage/model";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { startModel, model, digest } from "./local-model.mjs";
import {createPeerServers} from "./peer-sites.mjs";
import {observeGenuineTrace, assertGenuineTrace, assertVisibleModelText, assertStatusAnswer} from "./genuine-trace.mjs";

const running=process.argv.includes("--running"); const port=running?5173:5196;
const app="http://127.0.0.1:"+port;
const endpoint=bundled.endpoint;
const peers=createPeerServers({handoffPort:port});
let vite,browser,inference;
const siteActions=["website_search_verified_opportunities","website_search_scout_signals","website_search_live_opportunities","website_get_handoff_status"];

const statePrompt="Read website_get_handoff_status once. Return only one JSON object copied from the first operation. Include state, attempts and retryDisposition exactly. Include retryCondition or alternativeCondition only if present on that operation. Omit all other fields, identifiers, keys and commentary.";

async function openRuntime(page){
  const toggle=page.locator(".runtime-toggle");
  if(await toggle.getAttribute("aria-expanded")!=="true") await toggle.click();
  await page.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
}

async function ask(page,prompt){
  const before=await page.locator("#ns-msgs .ns-msg.bot").count();
  await page.locator("#ns-input").fill(prompt);
  await page.locator("#ns-send").click();
  await page.waitForFunction(count=>document.querySelector(".ns-inputbar")?.dataset.turnActive==="false" &&
    document.querySelectorAll("#ns-msgs .ns-msg.bot").length>count,before,{timeout:100000});
}

async function readStatus(page,trace,id,expected,attempts,observeTraffic,expectedProof){
  // Reload preserves IndexedDB, but eliminates stale chat receipts/history.
  await page.reload();
  await openRuntime(page);
  const before=observeTraffic();
  const start=trace.records.length;
  await ask(page,statePrompt);
  await trace.finish();
  const records=trace.records.slice(start);
  const proof=assertGenuineTrace(records,{model,prompt:statePrompt,action:"website_get_handoff_status",requiredTools:siteActions});
  const reply=await page.locator("#ns-msgs .ns-msg.bot").last().innerText();
  assertVisibleModelText(proof.finalText,reply);
  const receipt=JSON.parse(proof.receipt.content);
  assert.equal(receipt.status,"succeeded");
  assert.equal(receipt.result.simulated,true);
  assert.equal(receipt.result.operations.length,1);
  const op=receipt.result.operations.find(operation=>operation.id===id);
  assert.deepEqual([op?.state,op?.attempts],[expected,attempts]);
  if(expected==="retryable"){
    assert(["absence","not_sent"].includes(expectedProof));
    assert.equal(op.proofKind,expectedProof);
  }
  const retry=expected==="retryable" && expectedProof==="absence"?"requires_confirmation":"blocked";
  assert.equal(op.retryDisposition,retry);
  const report={state:expected,attempts,retryDisposition:retry};
  if(retry==="requires_confirmation"){
    assert.match(op.retryCondition,/fresh human consent.*same original idempotency key.*UI revalidation/i);
    report.retryCondition=op.retryCondition;
  }else assert.equal(op.retryCondition,undefined);
  if(expectedProof==="not_sent"){
    assert.match(op.alternativeCondition,/separately confirmed new operation and key.*alternate recipient.*UI revalidation/i);
    report.alternativeCondition=op.alternativeCondition;
  }else assert.equal(op.alternativeCondition,undefined);
  assertStatusAnswer(proof.finalText,report);
  assert.deepEqual(observeTraffic(),before,"Reading the local ledger must not contact a peer or trigger an adapter write");
  const spans=await page.evaluate(()=>window.__nsweb.trace.events.filter(e=>e.phase==="end" && e.kind==="model_call")
    .map(({respModel,verifiedReal,mock,toolCalls})=>({respModel,verifiedReal,mock,toolCalls})));
  assert.equal(spans.length,records.length);
  assert(spans.every(s=>s.verifiedReal && !s.mock && s.respModel===model));
  console.log("status",expected,attempts,reply.slice(0,250));
  return {op,reply,callId:proof.call.id,spans,records};
}

async function run(network,decision){
  const origin="http://127.0.0.1:"+(network==="language_programs"?4174:4176);
  const fixture=network==="language_programs"?"NS-ENG-01":"OR-ENG-01";
  const schedule=network==="language_programs"?"18:30":"17:00";
  const prompt="Please test the simulated partner network. Call "+network+" with request: Describe demo fixture "+fixture+" and its schedule. Return the fixture code and time. No booking. If declined, stop.";
  const page=await browser.newPage({serviceWorkers:"block"});
  const trace=observeGenuineTrace(page,endpoint);
  const calls=[],contacts=[],blocked=[],posts=[],receipts=[];
  try {
  let approved=false;
  const shot=async(locator,label)=>locator.screenshot({animations:"disabled",path:output+"/"+network+"-"+decision+"-"+label+".png"});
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
  await trace.finish();
  const genuine=assertGenuineTrace(trace.records,{model,prompt,action:network,requiredTools:[...siteActions,network]});
  const events=await page.evaluate(()=>window.__nsweb.trace.events.filter(e=>e.phase==="end").map(({kind,network,peerOrigin,status,respModel,verifiedReal,toolCalls})=>({kind,network,peerOrigin,status,respModel,verifiedReal,toolCalls})));
  const answer=await page.locator("#ns-msgs .ns-msg.bot").last().innerText();
  assertVisibleModelText(genuine.finalText,answer);
  const models=events.filter(e=>e.kind==="model_call");
  const remote=events.filter(e=>e.kind==="remote_call" && e.status==="ok");
  const tool=genuine.receipt;
  const call=genuine.call;
  console.log(network,decision,contacts,blocked,answer.slice(0,160));
  assert(call && call.function.name===network);
  assert.equal(models.length,approved?3:2);
  assert(models[0].toolCalls.includes(network));
  assert(models.every(e=>e.verifiedReal && e.respModel===model));
  assert.deepEqual(blocked,[]);
  assert.equal(posts.length,0);
  const evidence={network,decision,fixture,prompt,answer,model,digest,models,remote,callId:call.id,records:trace.records.slice(),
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
  // The prompt contains the fixture code but not the schedule. The peer must
  // generate the schedule, and the final caller response must carry it forward.
  assert(!prompt.includes(schedule));
  assert(trace.records[1]?.response.content.includes(schedule));
  assert(JSON.parse(tool.content).text.includes(schedule));
  assert(genuine.finalText.includes(schedule));
  assert(answer.includes(schedule));
  evidence.schedule=schedule;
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
  const traffic=()=>[contacts.length,posts.length,blocked.length];
  const read=expected=>readStatus(page,trace,first.id,expected,1,traffic);
  if(lost){
    await review.click();
    assert.equal(posts.length,1);
    evidence.unknownRead=await read("outcome_unknown");
    await state("outcome_unknown");
    assert.equal(await page.locator(".retry-button").count(),0);
    // Drop one verification request before it reaches the independent site.
    await page.route(origin+"/demo/check",r=>r.abort("internetdisconnected"),{times:1});
    await page.locator(".operation-card .verify-button").first().click();
    await page.locator(".peer-confirm").click();
    await page.locator('.operation-card [data-event="verification_unavailable"]').waitFor();
    assert.equal((await get()).state,"outcome_unknown");
    assert.equal(await page.locator(".retry-button").count(),0);
    evidence.failedCheck="outcome_unknown";
    evidence.failedVerificationRead=await read("outcome_unknown");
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
    evidence.statusRead=await read("succeeded");
    await state("succeeded");
    assert.equal(posts.length,2);
    assert.deepEqual(blocked,[]);
    await save();
  } else {
    evidence.statusRead=await read("succeeded");
    assert.equal(posts.length,1);
    assert.deepEqual(blocked,[]);
    await save();
  }
  await page.close();
  } catch(error) {
    await page.close();
    await trace.finish();
    await writeFile(`${output}/${network}-${decision}-failed.json`,JSON.stringify({network,decision,prompt,model,digest,contacts,blocked,posts,receipts,records:trace.records,error:error.message},null,2));
    throw error;
  }
}

async function runLocalRecovery(scenario){
  // This is the existing local synthetic provider scenario. It does not
  // create a receipt on an independent HTTP provider, so HTTP sends are N/A.
  const page=await browser.newPage({serviceWorkers:"block"});
  const trace=observeGenuineTrace(page,endpoint);
  const blocked=[], adapterCalls=[];
  const providerKey="socialbridge:simulated-provider:v1";
  const ops=()=>page.evaluate(async()=>{
    const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
    const ledger=new OperationLedger(createIndexedDbStorage());
    await ledger.ready();
    const rows=ledger.all();
    if(rows.length!==1) throw Error("Expected a single synthetic operation");
    const [op]=rows;
    return {id:op.id,key:op.idempotencyKey,state:op.state,attempts:op.attempts,
      events:op.events.map(event=>event.type),proof:op.proof?.kind,reference:op.proof?.reference};
  });
  const readProvider=()=>page.evaluate(key=>localStorage.getItem(key),providerKey);
  const traffic=()=>[blocked.length,adapterCalls.length];
  const button=text=>page.getByRole("button",{name:text,exact:true});
  const waitState=state=>page.locator('.operation-card [data-state="'+state+'"]').first().waitFor({timeout:10000});
  await page.route("**/*",route=>{
    const req=route.request();
    if((req.url()===endpoint && req.method()==="POST") || new URL(req.url()).origin===app) return route.continue();
    blocked.push(new URL(req.url()).origin);
    return route.abort();
  });
  // Reuse the browser-suite instrumentation: count adapter entries before
  // deduplication, without changing its storage, return value or control flow.
  await page.exposeFunction("observeOutcome",(id,attempt)=>adapterCalls.push([id,attempt]));
  await page.route(app+"/src/lib/provider.ts*",async route=>{
    const response=await route.fetch();
    const original=await response.text();
    const body=original.replace(/function recordOutcome\(op, reference\)\s*\{/,
      "$& window.observeOutcome(op.id,op.attempts);");
    assert.notEqual(body,original,"Could not observe the real local provider adapter entry");
    await route.fulfill({response,body});
  });
  try{
    await page.goto(app);
    await page.locator("#scenario-select").selectOption(scenario);
    await button("Run simulated handoff").click();
    await button("Confirm demo booking").click();
    if(scenario==="provider-offline"){
      await button("Find another provider").waitFor();
      const initial=await ops();
      assert.deepEqual([initial.state,initial.attempts,initial.proof],["retryable",1,"not_sent"]);
      assert.equal(initial.events.filter(e=>e==="write_started").length,1);
      const status=await readStatus(page,trace,initial.id,"retryable",1,traffic,"not_sent");
      assert.deepEqual(await ops(),initial);
      assert.equal(await readProvider(),null);
      assert.deepEqual(adapterCalls,[]);
      assert.deepEqual(blocked,[]);
      await writeFile(output+"/local-not-sent.json",JSON.stringify({scenario,model,digest,status,adapterCalls,acceptedRecords:0},null,2));
      console.log("PASS local preflight blocked retry and separately confirmed alternative");
      return;
    }
    await waitState("outcome_unknown");
    const initial=await ops();
    assert.equal(initial.attempts,1);
    assert.equal(initial.events.filter(e=>e==="write_started").length,1);
    assert.deepEqual(adapterCalls,[[initial.id,1]]);
    const original=await readProvider();
    const initialRows=JSON.parse(original);
    assert.equal(initialRows.length,1);
    assert.equal(initialRows[0].operationId,initial.id);
    assert.equal(initialRows[0].idempotencyKey,initial.key);
    assert.equal(initialRows[0].absent,true);
    const read=(state,attempts)=>readStatus(page,trace,initial.id,state,attempts,traffic);
    const evidence={scenario:"lost-before-commit",adapter:"local-fixture",networkSends:"not_applicable",model,digest,initial,
      missingRead:await read("outcome_unknown",1)};
    assert.equal(await page.locator(".retry-button").count(),0);

    // Temporarily hide only the test fixture response. Missing evidence cannot
    // justify a retry; restore the original explicit absence for the next check.
    await page.evaluate(key=>localStorage.setItem(key,"[]"),providerKey);
    await button("Check provider record").click();
    await page.locator('[data-state="outcome_unknown"][data-event="verification_unavailable"]').first().waitFor();
    assert.equal(await page.locator(".retry-button").count(),0);
    evidence.failedVerificationRead=await read("outcome_unknown",1);
    assert.deepEqual(adapterCalls,[[initial.id,1]]);
    await page.evaluate(([key,raw])=>localStorage.setItem(key,raw),[providerKey,original]);
    await button("Check provider record").click();
    await waitState("retryable");
    const absent=await ops();
    assert.equal(absent.id,initial.id);
    assert.equal(absent.key,initial.key);
    assert.equal(absent.proof,"absence");
    assert.equal(absent.attempts,1);
    evidence.absenceRead=await readStatus(page,trace,initial.id,"retryable",1,traffic,"absence");
    assert.deepEqual(adapterCalls,[[initial.id,1]]);

    // Merely opening the new review must not send the same-key retry.
    await button("Retry same request safely").click();
    await page.keyboard.press("Escape");
    assert.deepEqual(adapterCalls,[[initial.id,1]]);
    assert.equal((await ops()).attempts,1);
    await button("Retry same request safely").click();
    await button("Confirm safe retry").click();
    await waitState("succeeded");
    const last=await ops();
    assert.deepEqual([last.id,last.key,last.attempts,last.proof],[initial.id,initial.key,2,"receipt"]);
    assert.equal(last.events.filter(e=>e==="write_started").length,2);
    const newConsent=last.events.indexOf("retry_confirmed");
    assert(newConsent>=0 && newConsent<last.events.lastIndexOf("write_started"));
    assert.deepEqual(adapterCalls,[[initial.id,1],[initial.id,2]]);
    const providerRows=JSON.parse(await readProvider());
    assert.equal(providerRows.length,1);
    const [receipt]=providerRows;
    assert.deepEqual([receipt.operationId,receipt.idempotencyKey,receipt.attempt,receipt.reference],
      [initial.id,initial.key,2,last.reference]);
    assert.equal(receipt.absent,undefined);
    evidence.successRead=await read("succeeded",2);
    assert.deepEqual(adapterCalls,[[initial.id,1],[initial.id,2]]);
    assert.deepEqual(blocked,[]);
    Object.assign(evidence,{last,adapterCalls,acceptedRecords:providerRows.length,receipt,blocked});
    await writeFile(output+"/local-absence.json",JSON.stringify(evidence,null,2));
    console.log("PASS local absence, unavailable verification and separately approved same-key retry",last.id);
  }catch(error){
    await page.close();
    await trace.finish();
    const name=scenario==="provider-offline"?"local-not-sent":"local-absence";
    await writeFile(output+"/"+name+"-failed.json",JSON.stringify({scenario,model,digest,blocked,adapterCalls,records:trace.records,error:error.message},null,2));
    throw error;
  }finally{
    await page.close();
  }
}

async function runPeerFault(fault){
  const origin="http://127.0.0.1:4174", network="language_programs";
  const prompt="Test the fictional Northstar Language Cooperative's English group NS-ENG-01. Request its schedule from the published partner network. If it is denied or unavailable, stop and explain the failure. Do not retry, book, or use an alternative partner.";
  const page=await browser.newPage({serviceWorkers:"block"});
  const trace=observeGenuineTrace(page,endpoint);
  const attempts=[],unexpected=[];
  let revoked=fault==="policy", consentCards=0;
  const evidence={fault,model,digest,prompt,syntheticFault:true,attempts,unexpected,records:trace.records};
  try{
    await page.route("**/*",async route=>{
      const request=route.request(), url=new URL(request.url());
      if(request.url()===endpoint && request.method()==="POST") return route.continue();
      if(url.origin===app && url.pathname==="/agent-manifest.json" && revoked){
        const response=await route.fetch();
        const manifest=await response.json();
        manifest.allowed_peers=manifest.allowed_peers.filter(value=>value!==origin);
        return route.fulfill({response,json:manifest});
      }
      if(url.origin===app) return route.continue();
      if(url.origin===origin){
        attempts.push({path:url.pathname,method:request.method(),body:!!request.postData(),credentials:!!(request.headers().authorization||request.headers().cookie)});
        if(fault==="outage") return route.fulfill({status:503,json:{error:"Synthetic unavailable partner"}});
        if(fault==="malformed") return route.fulfill({json:{networks:[]}});
      }
      unexpected.push(url.origin); return route.abort();
    });
    await page.goto(app);
    await openRuntime(page);
    await page.locator("#ns-input").fill(prompt);
    await page.locator("#ns-send").click();
    if(fault!=="policy"){
      const card=page.locator(".ns-consent");
      await card.waitFor({timeout:60000});
      assert.equal(attempts.length,0);
      assert((await card.innerText()).includes(new URL(origin).host));
      if(fault==="revoked") revoked=true;
      await card.locator('[data-d="allow"]').click();
    }
    await page.waitForFunction(()=>document.querySelector(".ns-inputbar")?.dataset.turnActive==="false" &&
      document.querySelectorAll("#ns-msgs .ns-msg.bot").length>1,null,{timeout:100000});
    consentCards=await page.locator(".ns-consent").count();
    await trace.finish();
    const proof=assertGenuineTrace(trace.records,{model,prompt,action:network,requiredTools:[...siteActions,network]});
    evidence.answer=await page.locator("#ns-msgs .ns-msg.bot").last().innerText();
    evidence.toolReceipt=proof.receipt.content;
    evidence.consentCards=consentCards;
    assertVisibleModelText(proof.finalText,evidence.answer);
    assert.equal(consentCards,fault==="policy"?0:1);
    assert.deepEqual(unexpected,[]);
    if(fault==="policy"||fault==="revoked") assert.deepEqual(attempts,[]);
    else assert.deepEqual(attempts,[{path:"/agent-manifest.json",method:"GET",body:false,credentials:false}]);
    assert.match(proof.receipt.content,/blocked|not allowed|not listed|policy|503|unsupported|invalid|unavailable/i);
    assert.match(proof.finalText,/blocked|permission|not allow|not authorized|unable|cannot|could not|couldn.t|can.t|unavailable|unreachable|failed|error|denied/i);
    assert(!proof.finalText.includes("18:30"));
    assert.equal(await page.locator(".peer-proposal").count(),0);
    evidence.status="pass";
    console.log("PASS genuine peer fault",fault,attempts.length);
  }catch(error){
    evidence.status="failed"; evidence.error=error.message; throw error;
  }finally{
    await page.close(); await trace.finish();
    await writeFile(`${output}/peer-fault-${fault}.json`,JSON.stringify(evidence,null,2));
  }
}

try{
  if(!running){ await peers.listen();
  inference=await startModel(port);
  vite=await createServer({mode:"local-ai",server:{host:"127.0.0.1",port,strictPort:true,watch:{ignored:["**/coverage/**"]}}});
  await vite.listen(); }
  browser=await chromium.launch({channel:"chrome"});
  await mkdir(output,{recursive:true});
  let ran=0;
  const failures=[];
  const faultsOnly=process.argv.includes("--faults");
  for(const [network,choice] of faultsOnly?[]:[["language_programs","allow"],["backup_courses","decline"],["backup_courses","allow"]]){
    if(process.env.HANDOFF_CASE && process.env.HANDOFF_CASE!==network+"-"+choice) continue;
    ran++;
    try { await run(network,choice); console.log("PASS",network,choice); }
    catch(error) { failures.push(`${network}-${choice}`); console.error("FAIL",network,choice,error); }
  }
  if(!faultsOnly) for(const [name,scenario] of [["local-not-sent","provider-offline"],["local-absence","lost-before-commit"]]){
    if(process.env.HANDOFF_CASE && process.env.HANDOFF_CASE!==name) continue;
    ran++;
    try { await runLocalRecovery(scenario); }
    catch(error) { failures.push(name); console.error("FAIL",name,error); }
  }
  if(faultsOnly) for(const fault of ["policy","revoked","outage","malformed"]){
    if(process.env.HANDOFF_CASE && process.env.HANDOFF_CASE!==fault) continue;
    ran++;
    try { await runPeerFault(fault); }
    catch(error) { failures.push(fault); console.error("FAIL genuine peer fault",fault,error); }
  }
  assert(ran>0);
  assert.deepEqual(failures,[],"One or more genuine handoff scenarios failed");
}finally{
  inference?.stop();if(!running) peers.close();await browser?.close();await vite?.close();
}
