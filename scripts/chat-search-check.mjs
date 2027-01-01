import {bundled} from "./model-profile.mjs";
import {chromium} from "playwright-core";
import {writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";
import cases from "./qwen-search.json" with {type:"json"};
import {model,digest} from "./local-model.mjs";
const origin="http://127.0.0.1:5173",endpoint=bundled.endpoint;
const action="website_search_verified_opportunities";
const out="coverage/chat100/"+(process.argv[2]??"run");
mkdirSync(out,{recursive:true});
const b=await chromium.launch({channel:"chrome"});
const ids=process.argv.slice(3);
const suite=ids.length?cases.filter(c=>ids.includes(c.id)):cases;
let failures=0;
try{
for(const {query,id,language,target} of suite){
 const page=await b.newPage({serviceWorkers:"block",reducedMotion:"reduce"});
 const calls=[],blocked=[],errors=[],pending=[];
 const record={query,id,language,target,model,digest,chrome:b.version(),calls,blocked,errors};
 try{
 page.on("response",response=>{
   if(response.url()!==endpoint || response.request().method()!=="POST")return;
   const entry=calls.at(-1);
   pending.push(response.json().then(data=>Object.assign(entry,{response:data.id,model:data.model,usage:data.usage,message:data.choices?.[0]?.message})).catch(e=>errors.push(e.message)));
 });
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",async route=>{
   const req=route.request();
   if(req.url()===endpoint && req.method()==="POST"){
     const body=req.postDataJSON();
     const entry={messages:body.messages,tools:body.tools?.map(x=>x.function.name),metadata:body.metadata,grammar:body.grammar};
     calls.push(entry);
     writeFileSync(out+"/pending.json",JSON.stringify({id,roles:body.messages.map(m=>m.role),grammar:body.grammar,tools:entry.tools}));
     return route.continue();
   }
   if(new URL(req.url()).origin!==origin){blocked.push(new URL(req.url()).origin);return route.abort()}
   return route.continue();
 });
 await page.goto(origin,{waitUntil:"domcontentloaded"});
 if(language==="ru")await page.locator(".language-switch").click();
 await page.locator(".runtime-toggle").click();
 await page.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
 await page.evaluate(()=>{
   const x=[...window.__nsweb.engine.actions.entries.values()].find(a=>a.name==="search_verified_opportunities");
   const execute=x.execute;
   window.directoryEvidence=[];
   x.execute=(...args)=>{
     const result=execute.apply(x,args);
     window.directoryEvidence.push({args:args[0],result});
     return result;
   };
 });
 await page.locator("#ns-input").fill(query);
 await page.locator("#ns-send").click();
 await page.waitForFunction(()=>document.querySelector(".ns-inputbar")?.dataset.turnActive==="false"&&document.querySelectorAll(".ns-msg.bot").length>1,null,{timeout:70000});
 await Promise.all(pending);
 const bot=page.locator("#ns-msgs .ns-msg.bot").last();
 record.answer=await bot.innerText();
 record.links=await bot.locator("a").evaluateAll(els=>els.map(a=>a.href));
 record.executions=await page.evaluate(()=>window.directoryEvidence);
 record.spans=await page.evaluate(()=>window.__nsweb.trace.events.filter(e=>e.phase==="end"&&e.kind==="model_call").map(({respModel,verifiedReal,mock,toolCalls})=>({respModel,verifiedReal,mock,toolCalls})));
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 assert.equal(calls.length,2);
 assert(calls.every(c=>c.model===model&&c.response&&c.usage.completion_tokens>0));
 assert.equal(record.spans.length,2);
 assert(record.spans.every(s=>s.verifiedReal&&!s.mock&&s.respModel===model));
 assert(record.spans[0].toolCalls.includes(action));
 const [call]=calls[0].message.tool_calls;
 assert(call.id&&call.function.name===action);
 assert.equal(record.executions.length,1);
 const {args,result}=record.executions[0];
 assert.deepEqual(args,JSON.parse(call.function.arguments));
 assert.equal(result.simulated,false);
 assert.equal(result.liveWebSearch,false);
 const payload=JSON.parse(calls[1].messages.at(-1).content);
 assert.equal(calls[1].metadata.tool_call_id,call.id);
 assert.equal(payload.query,query);
 const top=result.results.slice(0,3);
 assert.deepEqual(payload.entries,top.map(({title,provider},i)=>"ABC"[i]+". "+title+" ("+provider+")"));
 const letter=calls[1].message.content.trim();
 const row=top["ABC".indexOf(letter)];
 record.chosen=row?.id??null;
 record.verbatim=args.query===query;
 assert(record.answer.includes("· "+letter));
 if(target){
   assert.equal(row?.id,target);
   assert(record.answer.includes(row.title)&&record.answer.includes(row.checkedAt));
   assert(record.answer.includes(row.sourceUrl)||record.links.includes(row.sourceUrl));
   if(row.matchReason)assert(record.answer.includes(row.matchReason));
 }else{assert.equal(top.length,0);assert.equal(letter,"X");assert(record.answer.includes(result.summary))}
 if(["ru14","en14","ru46"].includes(id))await bot.screenshot({path:out+"/"+id+".png"});
 }catch(e){record.error=e.message.slice(0,260);failures++}
 finally{writeFileSync(out+"/"+id+".json",JSON.stringify(record,null,2));await page.close()}
 console.log(id,record.chosen,record.error??"PASS");

}
}finally{await b.close()}
if(failures)process.exitCode=1;
