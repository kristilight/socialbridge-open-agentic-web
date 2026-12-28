import catalog from "../data/verified-opportunities.json" with { type: "json" };
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { createPeerServers } from "./peer-sites.mjs";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({channel:"chrome"});
const server = await createServer({server:{port:5188}});
const peers=createPeerServers();
const url = "http://127.0.0.1:5188";
const dir = "coverage/"+(process.argv[2] || "after");
const key = "socialbridge:simulated-provider:v1";
const button = (p,name)=>p.getByRole("button",{name,exact:true}).first();
let failures=0;
async function check(name,run){
 if (process.env.BROWSER_CASE && !name.includes(process.env.BROWSER_CASE)) return;
 const context=await browser.newContext({reducedMotion:"reduce"});
 context.setDefaultTimeout(6500);
 context.setDefaultNavigationTimeout(20000);
 try{
  const p=await context.newPage();
  await p.goto(url,{waitUntil:"domcontentloaded"});
  await p.locator("#search-input").waitFor();
  await run(p,context);
  console.log("PASS",name);
 }catch(e){failures++;console.error("FAIL",name,e.message.slice(0,320))}
 finally{await context.close()}
}
try{
 await server.listen();
 await peers.listen();
 await mkdir(dir,{recursive:true});
 await check("Live search topic privacy, source status and cancellation",async p=>{
   const seen=[];
   await p.route("**/api/search?**",async route=>{
     seen.push(route.request().url());
     assert.equal(route.request().method(),"GET");
     assert.equal(route.request().postData(),null);
     await route.fulfill({json:{liveWebSearch:true,simulated:false,searchedAt:"2026-12-26T00:00:00Z",topic:"english",
       results:[{title:"Synthetic publication for test",url:"https://lnb.lt/en/news/15417-english-discussion-club-10",source:"National Library of Lithuania",status:"lead",publishedAt:"2026-11-11T07:51:04.000Z"}],
       sources:[{source:"National Library of Lithuania",status:"ok",count:1},{source:"Kursuok",status:"unavailable",count:0}]}});
   });
   await p.locator("#search-input").fill("English private-canary");
   assert.equal(await p.locator("#live-topic").inputValue(),"english");
   await button(p,"Search publications").click();
   await p.locator(".live-lead").waitFor();
   assert.equal(seen.length,1);
   assert.equal(new URL(seen[0]).search,"?topic=english");
   assert.match(await p.locator(".live-results").innerText(),/Some sources could not be reached/);
   assert.match(await p.locator(".live-lead").innerText(),/may be old/);
   await p.locator(".language-switch").click();
   assert.match(await p.locator(".live-lead").innerText(),/может быть старой/);
   await p.unroute("**/api/search?**");
   await p.route("**/api/search?**",async route=>{
     await new Promise(resolve=>setTimeout(resolve,300));
     await route.fulfill({json:{liveWebSearch:true,simulated:false,searchedAt:"2026-12-26T00:00:00Z",topic:"english",results:[],sources:[]}}).catch(()=>{});
   });
   await button(p,"Искать публикации").click();
   await button(p,"Отмена").click();
   await p.waitForTimeout(500);
   assert.equal(await p.locator(".live-results").count(),0);
   assert(await button(p,"Искать публикации").isEnabled());
 });
 await check("Scout source evidence, bilingual search and saved list",async p=>{
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
   await p.locator(".side-nav button").nth(3).click();
   await p.locator("#scout-title").waitFor();
   assert.equal(await p.locator(".scout-card").count(),9);
   await p.locator("#scout-query").fill("career");
   const result=await p.evaluate(()=>{
     const tool=[...window.__nsweb.engine.actions.entries.values()].find(x=>x.name==="search_scout_signals");
     return tool.execute({query:"career",language:"en"});
   });
   assert.deepEqual(await p.locator(".scout-card").evaluateAll(items=>items.map(x=>x.dataset.scoutId)),result.results.map(x=>x.id));
   const card=p.locator('[data-scout-id="career-compass"]');
   await card.locator("summary").focus();
   await p.keyboard.press("Enter");
   assert.equal(await card.locator("details").getAttribute("open"),"");
   assert.equal(await card.locator("details a").count(),2);
   assert.match(await card.locator(".scout-service-link").getAttribute("href"),/^https:\/\/www\.kursuok\.lt\//);
   await card.getByRole("button").click();
   await p.reload();
   await p.locator(".side-nav button").nth(3).click();
   await button(p,"Saved (1)").click();
   assert.equal(await p.locator(".scout-card").count(),1);
   await p.locator(".language-switch").click();
   assert.match(await p.locator(".scout-card h4").innerText(),/карьере/);
   for(const width of [320,360,390,768,1024,1280,1440]){
     await p.setViewportSize({width,height:900});
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
     if(overflow>1) {
       const elements=await p.evaluate(()=>[...document.querySelectorAll("body *")].filter(element=>element.scrollWidth>element.clientWidth+6 && element.clientWidth>0).slice(0,20).map(element=>[element.tagName,element.className?.baseVal ?? element.className,element.clientWidth,element.scrollWidth,getComputedStyle(element).display]));
       console.log("Overflow elements",JSON.stringify(elements));
     }
     assert(overflow<=1, "horizontal overflow at "+width+": "+overflow+"px");
   }
   await p.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")});
   const violations=await p.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}})).violations.map(v=>v.id));
   assert.deepEqual(violations,[]);
 });
 await check("catalog and registered action parity",async p=>{
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=2);
   const attempts = [
     ["Free in-person English practice in Vilnius","adomas-mickevicius-english-club","clarify"],
     ["English speaking club","adomas-mickevicius-english-club","exact"],
     ["Free Lithuanian courses","vilnius-free-lithuanian-courses","exact"],
     ["Social support in Vilnius","vilnius-social-welfare-guidance","exact"],
     ["Volunteering","lithuanian-red-cross-volunteer","exact"],
     ["English courses","usa-learns-free-english-courses","exact"],
     ["Бесплатная разговорная практика английского в Вильнюсе","adomas-mickevicius-english-club","clarify"],
     ["Английский для начинающих","usa-learns-free-english-courses","exact"],
     ["Бесплатные курсы литовского языка","vilnius-free-lithuanian-courses","exact"],
     ["Социальная помощь","vilnius-social-welfare-guidance","exact"],
     ["Волонтёрство","lithuanian-red-cross-volunteer","exact"],
     ["Самостоятельно изучать английский с нуля","usa-learns-free-english-courses","exact"],
   ];
   attempts.push(
     ["Upcoming programmes","discovereu-spring-2027","exact"],
     ["Хочу учить английский без регистрации в UZT","british-council-free-english","clarify"],
     ["I need support in Russian","iom-micenter-integration","exact"],
     ["Nemokami lietuvių kalbos kursai Vilniuje","vilnius-free-lithuanian-courses","exact"],
     ["I am looking for funded training without registration at the employment service","kursuok-imp","clarify"]
   );
   for(const [query,id,match] of attempts) {
     const language=/[а-я]/i.test(query)?"ru":"en";
     if(await p.locator("html").getAttribute("lang")!==language) await p.locator(".language-switch").click();
     const input=p.locator("#search-input");
     await input.fill(query);
     await input.press("Enter");
     const result=await p.evaluate(async args=>{
       const tool=[...window.__nsweb.engine.actions.entries.values()].find(x=>x.name==="search_verified_opportunities");
       return tool.execute(args);
     },{city:"Vilnius",interest:"all",query,language});
     assert.equal(result.results[0]?.id,id,query);
     assert.equal(result.results[0]?.match,match,query);
     const cards=await p.locator(".opportunity-card").evaluateAll(items=>items.map(x=>[x.dataset.id,x.dataset.match,
       x.querySelector("h3").textContent,x.querySelector(".offer-book-button").href]));
     assert.deepEqual(cards,result.results.map(x=>[x.id,x.match,x.title,x.sourceUrl]),query);
     assert.equal(await p.locator(".search-summary").textContent(),result.summary);
   }
   console.log("Matched UI and registered action:",attempts.length);
 });
 await check("UX contrast and labels",async p=>{
   await p.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")});
   for (const view of ["en","dialog","ru"]) {
     if(view==="dialog") await p.locator(".profile-button").click();
     if(view==="ru"){await p.keyboard.press("Escape");await p.locator(".language-switch").click()}
     const violations=await p.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}})).violations
       .map(v=>[v.id,v.nodes.length,[...new Set(v.nodes.map(n=>n.target.join(" ")))].slice(0,40)]));
     console.log("axe",view,JSON.stringify(violations));
     assert.deepEqual(violations,[]);
   }
 });
 await check("UX plan and navigation",async p=>{
   await p.locator(".profile-button").click();
   await p.locator(".preference-form input").fill("Test city");
   await p.keyboard.press("Escape");
   assert.match(await p.locator(".search-chips").innerText(),/Vilnius/);
   await p.locator(".save-offer").first().click();
   await p.reload();
   await p.locator(".side-nav button").nth(1).click();
   assert.match(await p.locator(".plan-step a").first().getAttribute("href"),/^https:.*britishcouncil/);
   await p.locator(".plan-step button").first().click();
   assert.equal(await p.locator(".plan-step").count(),0);
   await p.locator(".side-nav button").first().click();
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine);
   await p.locator(".side-nav button").nth(2).click();
   await p.locator(".side-nav button").first().click();
   assert(await p.locator("#agent-runtime-chat").evaluate(e=>e.childElementCount>0));
 });
 await check("UX layout",async p=>{
  for(const width of [320,360,390,768,1024,1280,1440,640]){
   await p.setViewportSize({width,height:900});
   await p.screenshot({path:dir+"/"+width+".png",animations:"disabled"});
   for (const locale of ["en","ru"]) {
     if(locale==="ru") {
       await p.locator(".language-switch").click();
       await p.screenshot({path:dir+"/ru-"+width+".png",animations:"disabled"});
     }
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,locale+" overflow "+width);
     const overlap=await p.evaluate(()=>document.querySelector(".peer-two").getBoundingClientRect().bottom-
       document.querySelector(".peer-three").getBoundingClientRect().top);
     assert(overlap<=0,locale+" map overlap "+width+" "+overlap);
     assert.equal(await p.locator("button:visible").evaluateAll(items=>items.filter(b=>!b.innerText.trim()&&!b.getAttribute("aria-label")&&!b.getAttribute("aria-labelledby")).length),0);
     if(locale==="ru")await p.locator(".language-switch").click();
   }
  }
  await p.setViewportSize({width:1280,height:900});
  await p.evaluate(()=>document.documentElement.style.zoom="200%");
  const overflow=await p.evaluate(()=>[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>1280).slice(0,12).map(e=>[e.className,e.getBoundingClientRect().right]));
  if(overflow.length) console.log("zoom overflow",overflow);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),1280);
  await p.screenshot({path:dir+"/zoom.png",animations:"disabled"});
  const b=p.locator(".profile-button");
  await b.focus();await p.keyboard.press("Enter");
  await p.getByRole("dialog").waitFor();
  for(const [press,target] of [["Shift+Tab",".primary-button"],["Tab",".icon-button"]]){
    await p.keyboard.press(press);
    assert(await p.evaluate(s=>document.activeElement.matches(s)&&getComputedStyle(document.activeElement).outlineStyle!=="none",target),target);
  }
  await p.keyboard.press("Escape");
  await p.waitForFunction(()=>document.activeElement?.matches(".profile-button"));
 });
 for(const simultaneous of [false,true])await check("H3 "+simultaneous,async(p,c)=>{
  const q=await c.newPage();await q.goto(url);
  let sent=0;
  const receipts = new Map();
  const adapter=async op=>{
    sent++;
    if (!receipts.has(op.idempotencyKey)) receipts.set(op.idempotencyKey,"DEMO-"+op.id);
    return receipts.get(op.idempotencyKey);
  };
  for(const page of [p,q]){
   await page.exposeFunction("sendDemo",adapter);
   await page.evaluate(async()=>{
    const m=await import("/packages/openhandoff/index.mjs");
    window.l=new m.OperationLedger(m.createIndexedDbStorage("race"));
    await l.ready();
   });
   if(page===p)await p.evaluate(async()=>{
    const op=await l.create({provider:"school",serviceId:"en",request:{city:"Vilnius"}});
    await l.confirm(op.id);
   });
  }
  const views=await Promise.all([p,q].map(page=>page.evaluate(()=>l.all()[0])));
  assert.deepEqual(views[0],views[1]);
  assert.equal(views[0].events.at(-1).type,"user_confirmed");
  const start=page=>page.evaluate(async id=>{
   let claimed;
   try{claimed=await l.begin(id)}catch(e){
    if(["INVALID_TRANSITION","STALE_OPERATION"].includes(e.code))return false;
    throw e;
   }
   const reference=await window.sendDemo(claimed);
   const {provider,serviceId,idempotencyKey}=claimed;
   await l.markSucceeded(id,{provider,serviceId,idempotencyKey,kind:"receipt",reference,
    checkedAt:new Date().toISOString(),evidence:"Accepted by test provider."});
   return true;
  },views[0].id);
  const claims=simultaneous?await Promise.all([start(p),start(q)]):[await start(p),await start(q)];
  const accepted=receipts.size;
  console.log({claims,sent,accepted});
  await q.reload();
  const saved=await q.evaluate(async()=>{
    const m=await import("/packages/openhandoff/index.mjs");
    const l=new m.OperationLedger(m.createIndexedDbStorage("race"));
    await l.ready();
    return l.all();
  });
  assert.equal(saved.length,1);
  assert.equal(saved[0].state,"succeeded");
  assert.equal(saved[0].attempts,1);
  assert.equal(saved[0].proof.reference,receipts.get(views[0].idempotencyKey));
  assert.deepEqual([claims.filter(Boolean).length,sent,accepted],[1,1,1]);
 });
 await check("H3 reject stale consent",async(p,c)=>{
   const state=()=>p.evaluate(async()=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const ledger=new OperationLedger(createIndexedDbStorage());
     await ledger.ready();
     return ledger.all()[0];
   });
   await p.evaluate(async()=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const ledger=new OperationLedger(createIndexedDbStorage());
     await ledger.create({idempotencyKey:"demo:openhandoff-demo-course:lost-before-commit",
       serviceId:"openhandoff-demo-course",provider:"OpenHandoff Demo Provider (SIMULATION)",
       request:{preferredSession:"Sample session",city:"Vilnius"},metadata:{demoScenario:"lost-before-commit"}});
   });
   const q=await c.newPage();
   for(const page of [p,q]){
     await page.goto(url);
     await page.locator(".operation-badge").first().waitFor();
     await page.locator("#scenario-select").selectOption("lost-before-commit");
     await button(page,"Run simulated handoff").click();
     await page.locator("[role=dialog] .primary-button").waitFor();
   }
   await q.locator("[role=dialog] .primary-button").click();
   await button(q,"Check provider record").click();
   await button(q,"Retry same request safely").waitFor();
   assert.equal((await state()).state,"retryable");
   await p.locator("[role=dialog] .primary-button").click();
   await p.locator("[role=dialog]").waitFor({state:"hidden"});
   await p.evaluate(()=>navigator.locks.request("socialbridge:demo-write",()=>{}));
   const persisted=await state();
   assert.deepEqual([persisted.state,persisted.attempts],["retryable",1]);
   assert(!persisted.events.some(e=>e.type==="retry_confirmed"));
 });
 await check("upgrade refuses unmerged fallback",async p=>{
   await p.evaluate(()=>localStorage.setItem("socialbridge-openhandoff:operations",JSON.stringify([{id:"old",state:"outcome_unknown",attempts:1}])));
   await p.reload();
   await p.locator("#scenario-select").waitFor();
   await p.evaluate(()=>navigator.locks.request("socialbridge:demo-write",()=>{}));
   assert(await button(p,"Run simulated handoff").isDisabled());
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("socialbridge-openhandoff:operations"))[0].id),"old");
 });
 await check("upgrade not sent and consent for alternative",async p=>{
   await p.locator("#scenario-select").selectOption("provider-offline");
   await button(p,"Run simulated handoff").click();
   await button(p,"Confirm demo booking").click();
   await button(p,"Find another provider").waitFor();
   await button(p,"Run simulated handoff").click();
   assert.equal(await p.locator("[role=dialog]").count(),0);
   assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
   await button(p,"Find another provider").click();
   await button(p,"Confirm demo booking").click();
   await p.locator(".success-receipt").first().waitFor();
   assert.equal(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).length,key),1);
 });
 await check("changed destination requires fresh consent",async p=>{
   let count=0, contacts=0;
   p.on("request",r=>{if(/^417[4-6]$/.test(new URL(r.url()).port)) contacts++});
   await p.route("**/links.json",async route=>{
     const json=await (await route.fetch()).json();
     if(++count>1) json.networks.social_helper.language_partner="http://127.0.0.1:4174/another_network";
     await route.fulfill({json});
   });
   await p.locator(".agent-card .rail-cta").click();
   await p.getByText(/4174\/language_programs/).first().waitFor();
   await button(p,"Run demo lookup").click();
   await p.getByText(/4174\/another_network/).first().waitFor();
   await p.keyboard.press("Escape");
   assert.equal(contacts,0);
 });
 await check("upgrade agent lookup approval partial cancel",async p=>{
   const requests=[];
   p.on("request",r=>{if(/^417[4-6]$/.test(new URL(r.url()).port))requests.push(r)});
   const connect=p.locator(".agent-card .rail-cta");
   await connect.click();
   await p.keyboard.press("Escape");
   assert.equal(requests.length,0);
   await connect.click();
   await button(p,"Run demo lookup").click();
   await p.waitForFunction(()=>document.querySelectorAll(".status-dot.connected").length===3);
   assert.equal(requests.length,9);
   assert(requests.every(r=>r.method()==="GET"&&!r.postData()&&!r.headers().cookie));
   await p.locator("#scenario-select").selectOption("agent-offline");
   await p.locator(".scenario-card .rail-cta").click();
   await button(p,"Run demo lookup").click();
   await p.waitForFunction(()=>document.querySelectorAll(".status-dot.offline").length===1);
   assert.equal(await p.locator(".status-dot.connected").count(),2);
   assert.equal(await p.locator(".opportunity-card").count(),catalog.opportunities.length);
   await p.route("**/links.json",async route=>{await new Promise(r=>setTimeout(r,600));await route.continue()});
   await connect.click();
   await button(p,"Run demo lookup").click();
   await button(p,"Cancel").click();
   await p.waitForTimeout(800);
   assert.equal(requests.length,15);
   assert.equal(await p.locator(".status-dot.connected").count(),0);
 });
 await check("H2 legacy permission with missing evidence",async p=>{
   await p.locator("#scenario-select").selectOption("lost-before-commit");
   await button(p,"Run simulated handoff").click();
   await button(p,"Confirm demo booking").click();
   await button(p,"Check provider record").click();
   await button(p,"Retry same request safely").waitFor();
   await p.evaluate(k=>localStorage.removeItem(k),key);
   await p.reload();
   await p.locator('[data-state="outcome_unknown"][data-event="retry_revoked"]').first().waitFor();
   assert.equal(await button(p,"Retry same request safely").count(),0);
 });
 await check("unavailable IndexedDB",async p=>{
   await p.addInitScript(()=>Object.defineProperty(window,"indexedDB",{value:undefined}));
   await p.reload();
   await p.getByText("Storage unavailable",{exact:false}).first().waitFor();
   assert(await button(p,"Run simulated handoff").isDisabled());
   assert.equal(await p.locator(".opportunity-card").count(),catalog.opportunities.length);
 });
 for(const mode of ["broken","denied","mismatch","missing","empty","attempt","date","absent","no-verifier"])await check("H2 "+mode,async p=>{
  await p.locator("#scenario-select").selectOption(mode==="absent"?"lost-before-commit":mode==="no-verifier"?mode:"lost-after-commit");
  await button(p,"Run simulated handoff").click();
  await button(p,"Confirm demo booking").click();
  const verify=button(p,"Check provider record");
  await verify.waitFor();
  const saved=await p.evaluate(k=>localStorage.getItem(k),key);
  if(mode==="denied")await p.addInitScript(k=>{
   const read=Storage.prototype.getItem;
   Storage.prototype.getItem=function(id){if(id===k && !window.restored)throw Error("denied");return read.call(this,id)};
  },key);
  await p.evaluate(([k,m])=>{
   if(m==="missing")localStorage.removeItem(k);
   if(m==="empty")localStorage.setItem(k,"[]");
   if(m==="broken")localStorage.setItem(k,"{");
   if(m==="date" || m==="attempt"){
     const records=JSON.parse(localStorage.getItem(k));
     if(m==="date")records[0].at="1998-01-01T00:00:00Z";
     else records[0].attempt=999;
     localStorage.setItem(k,JSON.stringify(records));
   }
   if(m==="mismatch")localStorage.setItem(k,localStorage.getItem(k).replace(/"operationId":"[^"]+"/,'"operationId":"wrong"'));
  },[key,mode]);
  await p.reload();await verify.click();
  const retry=button(p,"Retry same request safely");
  if(mode==="absent"){
   await retry.click();await button(p,"Confirm safe retry").click();
   await p.locator(".success-receipt").first().waitFor();return;
  }
  await p.locator('[data-state="outcome_unknown"][data-event="verification_unavailable"]').first().waitFor();
  assert.equal(await retry.count(),0);
  if(mode==="no-verifier")return;
  await p.evaluate(([k,value])=>{window.restored=true;localStorage.setItem(k,value)},[key,saved]);
  await verify.click();
  await p.locator(".success-receipt").first().waitFor();
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),saved);
 });
}finally{peers.close();await browser.close();await server.close()}
process.exitCode=failures?1:0;
