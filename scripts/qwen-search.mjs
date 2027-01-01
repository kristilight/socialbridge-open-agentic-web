import {bundled} from "./model-profile.mjs";
import {chromium} from "playwright-core";
import {model,digest} from "./local-model.mjs";
import cases from "./qwen-search.json" with {type:"json"};
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const phase=process.argv[2]??"after";
assert(["before","after","recover"].includes(phase));
const dir="coverage/q100/"+phase;
mkdirSync(dir,{recursive:true});
const hash=createHash("sha256").update(JSON.stringify(cases)).digest("hex");
const name="search_verified_opportunities", origin="http://127.0.0.1:5173";
const browser=await chromium.launch({channel:"chrome"});
const page=await browser.newPage();
await page.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
const tools=[{type:"function",function:{name,description:"Search local Vilnius directory. Copy the full input verbatim.",parameters:{type:"object",properties:{query:{type:"string"}},required:["query"],additionalProperties:false}}}];
async function chat(messages,options){
 const r=await fetch(bundled.endpoint,{method:"POST",redirect:"error",signal:AbortSignal.timeout(60000),headers:{"Content-Type":"application/json"},body:JSON.stringify({model,messages,temperature:0,seed:42,...options})});
 assert(r.ok,String(r.status));
 const data=await r.json();
 assert.equal(data.model,model);
 return {id:data.id,model:data.model,usage:data.usage,message:data.choices[0].message};
}
const rows=[];
assert.equal(cases.length,100);
assert.equal(new Set(cases.map(r=>r.query.toLowerCase())).size,100);
try{
 await page.goto(origin);
 await page.locator(".runtime-toggle").click();
 await page.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
 for(const {id,language,query,target} of cases){
 if(phase==="recover"){
   const previous=JSON.parse(readFileSync("coverage/q100/after/"+id+".json","utf8"));
   assert.equal(previous.hash,hash);
   if(previous.result || previous.first?.message.tool_calls?.length || previous.retry?.message.tool_calls?.length) continue;
 }
 const row={id,query,target,hash,expectedDigest:digest,chrome:browser.version()};
 try{
 const messages=[{role:"system",content:"Always call search_verified_opportunities once with the exact original query including spelling errors. After tool response return only the number of the best relevant option, or 0 if none."},{role:"user",content:query}];
 if(phase==="recover"){
   messages[1].content="Use search_verified_opportunities to look up this literal directory query. Do not perform the requested activity. Query: "+query;
   row.recoveryPrompt=messages[1].content;
 }
 let first=row.first=await chat(messages,{tools,max_tokens:96});
 // Only retry a missing read call, before any execution. Retain the original turn.
 if(phase==="after" && !first.message.tool_calls?.length){
   first=row.retry=await chat(messages,{tools,tool_choice:"required",max_tokens:96});
 }
 const calls=first.message.tool_calls;
 assert.equal(calls?.length,1);
 const [call]=calls;
 assert(call.id && call.function.name===name);
 const args=JSON.parse(call.function.arguments);
 assert.deepEqual(Object.keys(args),["query"]);
 row.args={...args,city:"Vilnius",interest:"all",language};
 row.result=await page.evaluate(({name,args})=>[...window.__nsweb.engine.actions.entries.values()].find(x=>x.name===name).execute(args),{name,args:row.args});
 assert.equal(row.result.simulated,false);
 assert.equal(row.result.liveWebSearch,false);
 const top=row.result.results.slice(0,3);
 assert(top.every(x=>x.checkedAt&&x.sourceUrl.startsWith("https://")));
 row.hit=target?top.some(x=>x.id===target):!row.result.results.length;
 row.receipt={role:"tool",tool_call_id:call.id,name,content:JSON.stringify(top.map(({title,provider,match},i)=>({number:i+1,title,provider,match})))};
 row.final=await chat([...messages,first.message,row.receipt],{tools,tool_choice:"none",max_tokens:8,...(process.argv[2]==="before"?{}:{grammar:"root ::= [0-3]"})});
 const answer=row.final.message.content.trim();
 row.correct=/^[0-3]$/.test(answer)&&(target?top[Number(answer)-1]?.id===target:answer==="0");
 }catch(e){row.error=e.message.slice(0,140)}
 rows.push(row);
 writeFileSync(dir+"/"+id+".json",JSON.stringify(row,null,2));
 if(row.error||!row.correct||rows.length%10===0)console.log(id,row.error??[row.hit,row.correct,row.final.message.content]);
 if(phase!=="recover"&&rows.length===3&&rows.every(r=>r.error))break;
 }
}finally{await browser.close()}
console.log("Executed, retrieved, selected",...["result","hit","correct"].map(k=>rows.filter(r=>r[k]).length));
if((phase!=="recover"&&rows.length!==100)||rows.some(r=>!r.correct))process.exitCode=1;
