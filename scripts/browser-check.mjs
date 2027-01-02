import catalog from "../data/verified-opportunities.json" with { type: "json" };
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { createPeerServers } from "./peer-sites.mjs";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
const browser = await chromium.launch({channel:"chrome"});
const server = await createServer({server:{port:5188}});
const peers=createPeerServers();
const url = "http://127.0.0.1:5188";
const dir = "coverage/"+(process.argv[2] || "after");
const key = "socialbridge:simulated-provider:v1";
const button = (p,name)=>p.getByRole("button",{name,exact:true}).first();
let failures=0;
let selected=0;
async function check(name,run){
 if (process.env.BROWSER_CASE && !name.includes(process.env.BROWSER_CASE)) return;
 selected++;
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
 await check("Private evidence stays outside the development server",async p=>{
   const marker="synthetic-"+crypto.randomUUID();
   const path="coverage/probe-"+crypto.randomUUID()+".json";
   await writeFile(path,JSON.stringify({marker}),{flag:"wx"});
   for(const route of ["/"+path,"/"+path+"?raw","/@fs/"+process.cwd().replaceAll("\\","/")+"/"+path]){
     const response=await p.request.get(url+route);
     assert.equal(response.status(),403);
     assert.ok(!(await response.text()).includes(marker));
   }
 });
 await check("Provider questions and temporary plan are available in both languages",async p=>{
   await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error("disabled")}});
   const card=p.locator(".opportunity-card").first();
   await card.locator(".source-toggle").click();
   const prompt=card.locator(".offer-details summary").first();
   await prompt.focus();
   await p.keyboard.press("Enter");
   assert.ok(await card.locator(".offer-details details[open] li").count()>=2);
   await card.locator(".save-offer").click();
   await card.locator(".open-plan").click();
   await p.getByText("Plan changes are available in this tab only.").waitFor();
   await p.locator(".language-switch").click();
   await p.getByText("Изменения плана видны только в этой вкладке.").waitFor();
   await p.locator(".plan-step").getByText("Что уточнить у организатора").click();
   assert.ok(await p.locator(".plan-step details[open] li").count()>=2);
 });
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
 await check("Opportunity history in directory and Scout",async p=>{
   const first=p.locator(".opportunity-card .op-trail").first();
   await first.locator("button").click();
   assert.equal(await first.locator("li:visible").count(),6);
   await p.locator(".side-nav button").nth(3).click();
   const trail=p.locator('[data-scout-id="career-compass"] .op-trail');
   await trail.locator("button").focus();
   await p.keyboard.press("Enter");
   assert.equal(await trail.locator("li:visible").count(),6);
   assert.match(await trail.locator(".op-proof a").innerText(),/kursuok-career-compass/);
   assert.equal(await trail.locator('[data-stage="registration"]').getAttribute("data-evidence"),"false");
   for(const lang of ["en","ru"]){
     if(lang==="ru") await p.locator(".language-switch").click();
     for(const width of [320,390,1280]){
       await p.setViewportSize({width,height:900});
       await trail.locator("li").first().waitFor();
       assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
       if(width!==320) await trail.screenshot({path:dir+"/trail-"+lang+"-"+width+".png"});
     }
   }
   await trail.locator("button").click();
   assert.equal(await trail.locator("li:visible").count(),0);
 });
 await check("Scout source evidence, bilingual search and saved list",async p=>{
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
   await p.locator(".side-nav button").nth(3).click();
   await p.locator("#scout-title").waitFor();
   assert.equal(await p.locator(".scout-card").count(),12);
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
   await card.locator("button[aria-pressed]").click();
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
 await check("Scout discovery to provider, directory and separate simulation",async p=>{
   const external=[];
   p.on("request",r=>{if(!r.url().startsWith(url+"/")) external.push(new URL(r.url()).origin)});
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
   for(const [language,query] of [["en","Free digital skills without mandatory UZT registration"],["ru","Бесплатные компьютерные курсы без обязательной регистрации UZT"]]){
     if(language==="ru")await p.locator(".language-switch").click();
     const input=p.locator("#search-input");
     await input.fill(query);
     await input.press("Enter");
     await p.locator(".filter-tabs button").nth(1).click();
     const open=p.locator(".outline-button").filter({hasText:/Scout.*1/}).first();
     await open.click();
     assert.equal(await p.locator("#scout-query").inputValue(),query);
     const card=p.locator(".scout-card");
     assert.equal(await card.count(),1);
     const result=await p.evaluate(args=>[...window.__nsweb.engine.actions.entries.values()].find(x=>x.name==="search_scout_signals").execute(args),
       {query,language,interest:"learning",city:"Vilnius"});
     assert.equal(result.results.length,1);
     const item=result.results[0];
     assert.equal(item.match,"clarify");
     assert.match(item.matchReason,/UZT/);
     assert.equal(await card.locator(".scout-fit").textContent(),item.matchReason);
     const provider=await card.locator(".scout-service-link").getAttribute("href");
     assert.equal(provider,item.evidence.at(-1).url);
     for(const width of [390,1280]){
       await p.setViewportSize({width,height:900});
       await card.locator("h4").scrollIntoViewIfNeeded();
       assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
       await card.screenshot({path:dir+"/scout-"+language+"-"+width+".png",animations:"disabled"});
     }
     await card.locator(".scout-directory").click();
     await p.waitForFunction(id=>document.activeElement?.dataset.id===id,item.catalogId);
     assert.equal(await input.inputValue(),query);
     assert.equal(await p.locator(".filter-tabs button").nth(1).getAttribute("aria-pressed"),"true");
     assert.equal(await p.locator(".opportunity-card .offer-book-button").first().getAttribute("href"),provider);
   }
   await p.locator(".side-nav button").nth(3).click();
   await p.locator("#scout-query").fill("youth");
   assert.equal(await p.locator(".scout-card").count(),1);
   assert.equal(await p.locator(".scout-service-link").count(),0);
   await p.locator(".scout-summary button").last().click();
   await p.locator("#scout-query").fill("mediation");
   assert.equal(await p.locator('[data-scout-id="kopa-family-support"]').count(),1);
   assert.equal(await p.locator(".scout-directory").count(),0);
   await p.locator("#scout-query").fill("Naujininkai");
   await p.locator(".scout-card summary").click();
   assert.equal(await p.locator(".scout-evidence a").count(),2);
   await p.locator(".scout-panel a[href='#demo']").click();
   await p.locator("#demo .rail-cta").click();
   await p.getByRole("dialog").waitFor();
   assert(!(await p.getByRole("dialog").innerText()).includes("Naujininkai"));
   await p.keyboard.press("Escape");
   assert.equal(await p.locator("#scout-query").inputValue(),"Naujininkai");
   assert.deepEqual(external,[]);
 });
 await check("contest chat drafts and evidence in both languages",async p=>{
   const sends=[];
   p.on("request",r=>{if(r.method()==="POST") sends.push(r.url())});
   for(const width of [390,1280]) for(const lang of ["en","ru"]){
     await p.setViewportSize({width,height:850});
     await p.reload();
     if(lang==="ru") await p.locator(".language-switch").click();
     await p.locator(".runtime-toggle").click();
     const sample=p.getByRole("button",{name:lang==="ru"?"Вставить пример запроса":"Insert sample question"});
     await sample.click();
     const input=p.locator("#ns-input");
     assert.match(await input.inputValue(),/British Council/);
     await input.fill("Keep my draft");
     await sample.click();
     assert.equal(await input.inputValue(),"Keep my draft");
     await p.locator('[data-draft=scout]').click();
     assert.equal(await input.inputValue(),"Keep my draft");
     for(const [kind,pattern] of [["scout",/Scout/],["live",/english/],["compare",/UZT/]]){
       await input.fill("");
       await p.locator('[data-draft='+kind+']').click();
       assert.match(await input.inputValue(),pattern);
     }
     assert(await p.evaluate(async()=>{try{await fetch("/chat/completions",{method:"POST",body:"{}"});return false;}catch{return true;}}));
     assert.equal(await input.evaluate(el=>document.activeElement===el),true);
     await p.evaluate(language=>[...window.__nsweb.engine.actions.entries.values()]
       .find(a=>a.name==="search_verified_opportunities").execute({city:"Vilnius",interest:"all",query:"British Council",language}),lang);
     const receipt=p.locator("section.model-sources");
     await receipt.waitFor();
     assert.match(await receipt.locator("a").first().getAttribute("href"),/^https:\/\/learnenglish\.britishcouncil\.org\//);
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     await p.locator("#ns-newchat").click();
     await receipt.waitFor({state:"detached"});
   }
   assert.deepEqual(sends,[]);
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
     ["Free professional retraining without mandatory UZT registration","kursuok-imp","clarify","learning"],
     ["Обучение без обязательной регистрации UZT","british-council-free-english","clarify","learning"],
     ["Mokymai be registracijos Užimtumo tarnyboje","british-council-free-english","clarify"],
     ["Employer-linked vocational training","kursuok-uzt","clarify"],
     ["Программы для трудоустройства","kursuok-career-compass","alternative","support"],
     ["Pagalba užsieniečiams rusų kalba","iom-micenter-integration","exact","support"],
     ["Savanorystė Vilniuje","lithuanian-red-cross-volunteer","exact","volunteering"],
     ["Tarptautinės švietimo programos su finansavimu","erasmus-study","clarify"],
     ["English preferably in person","adomas-mickevicius-english-club","exact"],
     ["Free in-person English courses Vilnius","british-council-free-english","alternative"],
     ["Upcoming courses",undefined,undefined],
     ["Курсы английского 1000 евро",undefined,undefined],
     ["Upcoming programmes","discovereu-spring-2027","exact"],
     ["Хочу учить английский без регистрации в UZT","british-council-free-english","clarify"],
     ["I need support in Russian","iom-micenter-integration","exact"],
     ["Nemokami lietuvių kalbos kursai Vilniuje","vilnius-free-lithuanian-courses","exact"],
     ["I am looking for funded training without registration at the employment service","kursuok-imp","clarify"]
   );
   for(const [query,id,match,interest="all"] of attempts) {
     const language=/[а-я]/i.test(query)?"ru":"en";
     if(await p.locator("html").getAttribute("lang")!==language) await p.locator(".language-switch").click();
     const input=p.locator("#search-input");
     await input.fill(query);
     await input.press("Enter");
     await p.locator(".filter-tabs button").nth(["all","learning","support","volunteering"].indexOf(interest)).click();
     const result=await p.evaluate(async args=>{
       const tool=[...window.__nsweb.engine.actions.entries.values()].find(x=>x.name==="search_verified_opportunities");
       return tool.execute(args);
     },{city:"Vilnius",interest,query,language});
     assert.equal(result.results[0]?.id,id,query);
     assert.equal(result.results[0]?.match,match,query);
     const cards=await p.locator(".opportunity-card").evaluateAll(items=>items.map(x=>[x.dataset.id,x.dataset.match,
       x.querySelector("h3").textContent,x.querySelector(".offer-book-button").href,
       x.querySelector("[data-intake]").dataset.intake,x.querySelector(".match-reason")?.textContent || "",
       x.querySelector(".updated-label").textContent.slice(-10),x.querySelector(".free-pill,.cost-note").textContent]));
     assert.deepEqual(cards,result.results.map(x=>[x.id,x.match,x.title,x.sourceUrl,x.enrollment,x.matchReason,x.checkedAt,x.cost]),query);
     for(const row of result.results) {
       const source=catalog.opportunities.find(item=>item.id===row.id);
       assert.equal(row.sourceUrl,source.sourceUrl);
       assert.equal(row.checkedAt,source.checkedAt);
     }
     assert.equal(await p.locator(".search-summary").textContent(),result.summary);
   }
   console.log("Matched UI and registered action:",attempts.length);
 });
 await check("Search status, simulation keyboard and saved source across locales",async p=>{
   console.log("Chromium",browser.version(),url);
   for(const width of [390,1280]) for(const lang of ["en","ru"]){
     await p.setViewportSize({width,height:900});
     if(await p.locator("html").getAttribute("lang")!==lang) await p.locator(".language-switch").click();
     const input=p.locator("#search-input");
     await input.fill(lang==="en"?"Free in-person English practice in Vilnius":"Бесплатная разговорная практика английского в Вильнюсе");
     await input.press("Enter");
     const status=p.locator(".search-summary[role=status]");
     assert.match(await status.innerText(),/No exact|Нет точных/);
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
     await status.scrollIntoViewIfNeeded();
     await p.screenshot({path:dir+"/search-"+lang+"-"+width+".png",animations:"disabled"});
     const trigger=p.locator("#demo .rail-cta");
     await trigger.focus();
     await p.keyboard.press("Enter");
     await p.getByRole("dialog").waitFor();
     for(const [press,target] of [["Shift+Tab",".primary-button"],["Tab",".icon-button"]]){
       await p.keyboard.press(press);
       assert(await p.evaluate(s=>document.activeElement.matches(s)&&getComputedStyle(document.activeElement).outlineStyle!=="none",target),target);
     }
     await p.keyboard.press("Escape");
     await p.waitForFunction(()=>document.activeElement?.matches("#demo .rail-cta"));
   }
   const card=p.locator(".opportunity-card").first();
   const link=await card.locator(".offer-book-button").getAttribute("href");
   await card.locator(".save-offer").click();
   await card.locator(".open-plan").click();
   await p.locator(".language-switch").click();
   await p.reload();
   await p.locator(".side-nav button").nth(1).click();
   assert.equal(await p.locator(".plan-step a").first().getAttribute("href"),link);
 });
 await check("Directory source in view, filters and keyboard return from plan",async p=>{
   const input=p.locator("#search-input");
   for(const [width,lang] of [[390,"ru"],[1280,"en"]]){
     await p.setViewportSize({width,height:900});
     if(await p.locator("html").getAttribute("lang")!==lang)await p.locator(".language-switch").click();
     await input.fill("");
     const welfare=p.locator('[data-id="vilnius-social-welfare-guidance"]');
     assert.match(await welfare.locator("[data-language-scope]").innerText(),/Уточните|Unconfirmed/);
     assert.match(await welfare.locator("[data-format]").innerText(),/Очно и онлайн|In person and online/);
     const query=lang==="ru"?"Я живу в Вильнюсе, хочу бесплатно изучать английский язык, не зарегистрирована в UZT и могу заниматься вечером или онлайн":"free digital skills in Vilnius";
     await input.fill(query);
     await input.press("Enter");
     await p.waitForFunction(()=>document.activeElement?.id==="results");
     const card=p.locator(".opportunity-card").first();
     const source=card.locator(".offer-book-button");
     const box=await source.boundingBox();
     assert(box && box.y>=0 && box.y+box.height<=900,JSON.stringify(box));
     assert.match(await card.locator(".offer-facts").innerText(),/Service language ·|Язык услуги ·/);
     if(lang==="ru")assert.equal(await p.locator('[data-match="exact"]').count(),0);
     else {
       assert.equal(await card.locator("[data-format]").innerText(),"In person");
       assert.match(await card.locator("[data-language-scope]").innerText(),/Unconfirmed/);
       assert.match(await source.getAttribute("href"),/^https:\/\/www\.vcb\.lt\//);
     }
     const learning=p.locator(".directory-controls .filter-tabs button").nth(1);
     await learning.press("Enter");
     await card.locator(".save-offer").press("Enter");
     await card.locator(".open-plan").press("Enter");
     await p.locator(".back-directory").press("Enter");
     await p.waitForFunction(()=>document.activeElement?.matches(".open-plan"));
     assert(await card.locator(".open-plan").evaluate(el=>el===document.activeElement));
     assert.equal(await input.inputValue(),query);
     assert.equal(await learning.getAttribute("aria-pressed"),"true");
     await p.locator(".directory-controls .filter-tabs button").first().press("Enter");
   }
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
 await check("corrupt success cannot reach UI or handoff status",async p=>{
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
   const result=await p.evaluate(async()=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const storage=createIndexedDbStorage();
     const ledger=new OperationLedger(storage);
     const op=await ledger.create({provider:"Test",serviceId:"corrupt",request:{}});
     await storage.transact({opId:op.id},row=>({...row,state:"succeeded"}));
     const actions=window.__nsweb.engine.actions;
     const entry=[...actions.entries.values()].find(action=>action.name==="get_handoff_status");
     const plan=actions.prepare({kind:"action",action:entry.ref,arguments:{}});
     return (await actions.execute(plan,async()=>true,crypto.randomUUID()))[0];
   });
   assert.equal(result.status,"unknown");
   assert.equal(result.result,undefined);
   await p.reload();
   await p.locator(".scenario-privacy [role=alert]").waitFor();
   assert.equal(await p.locator(".success-receipt").count(),0);
   assert(await p.locator(".scenario-card .rail-cta").isDisabled());
 });
 await check("local profile changes tie order and keeps Russian labels", async p=>{
   await p.locator(".language-switch").click();
   await p.locator(".profile-button").click();
   const fields=p.locator(".preference-form select");
   await fields.first().selectOption("Under 18");
   await fields.last().selectOption("Russian");
   await p.getByRole("dialog").getByRole("button",{name:"Сохранить",exact:true}).click();
   assert.match(await p.locator(".search-chips").innerText(),/Русский/);
   assert.match(await p.locator(".search-chips").innerText(),/До 18 лет/);
   const first=await p.locator(".opportunity-card").first().getAttribute("data-id");
   assert.notEqual(first,"british-council-free-english");
   await p.reload();
   assert.equal(await p.locator(".opportunity-card").first().getAttribute("data-id"),first);
 });
 await check("revoked non-send blocks an open alternative",async p=>{
   await p.locator("#scenario-select").selectOption("provider-offline");
   await button(p,"Run simulated handoff").click();
   await button(p,"Confirm demo booking").click();
   await button(p,"Find another provider").click();
   await p.evaluate(async()=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const ledger=new OperationLedger(createIndexedDbStorage());
     await ledger.ready();
     await ledger.revokeRetry(ledger.all()[0].id);
   });
   await button(p,"Confirm demo booking").click();
   await p.locator('.operation-detail[data-state="outcome_unknown"]').waitFor();
   assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
   assert.equal(await p.evaluate(()=>window.socialBridgeDataset.operations.length),1);
 });
 await check("IndexedDB replacement cannot lose its source after consent",async p=>{
   const result=await p.evaluate(async()=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const store=createIndexedDbStorage("replacement-consent");
     const ledger=new OperationLedger(store);
     const request={provider:"original",serviceId:"course",request:{},idempotencyKey:"A"};
     const source=await ledger.create(request);
     await ledger.confirm(source.id);
     await ledger.begin(source.id);
     await ledger.markUnknown(source.id);
     const backup=await ledger.create({...request,provider:"backup",idempotencyKey:"B",
       metadata:{replacementFor:source.id}});
     await ledger.confirm(backup.id);
     await store.transact({opId:backup.id},row=>{delete row.metadata;return row});
     const restored=new OperationLedger(createIndexedDbStorage("replacement-consent"));
     const error=await restored.begin(backup.id).then(()=>null,e=>e.code);
     await restored.refresh();
     return [error,restored.get(backup.id).attempts,restored.get(source.id).state];
   });
   assert.deepEqual(result,["CONFIRMATION_REQUIRED",0,"outcome_unknown"]);
 });
 await check("IndexedDB replacement race retires the source across connections",async p=>{
   const result=await p.evaluate(async()=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const open=()=>new OperationLedger(createIndexedDbStorage("replacement-race"));
     const ledger=open();
     const request={provider:"original",serviceId:"course",request:{},idempotencyKey:"A"};
     const a=await ledger.create(request);
     await ledger.confirm(a.id);
     await ledger.begin(a.id);
     const source=await ledger.markNotStarted(a.id,{...request,kind:"not_sent",
       checkedAt:new Date().toISOString(),evidence:"Transmission never started"});
     const ids=[];
     for(const provider of ["B","C"]){
       const op=await ledger.create({...request,provider,idempotencyKey:provider,metadata:{replacementFor:a.id}});
       ids.push(op.id);
     }
     const failure=await ledger.begin(ids[0],source).catch(e=>e.code);
     for(const id of ids) await ledger.confirm(id);
     const peers=[open(),open()];
     await Promise.all(peers.map(peer=>peer.ready()));
     const claims=await Promise.allSettled(peers.map((peer,i)=>peer.begin(ids[i],source)));
     await ledger.refresh();
     const winner=ledger.all().find(row=>row.state==="in_progress");
     return [failure,claims.filter(r=>r.status==="fulfilled").length,
       ledger.get(a.id).events.at(-1).replacementId===winner.id,ledger.safeToRetry(a.id),
       ids.reduce((n,id)=>n+ledger.get(id).attempts,0)];
   });
   assert.deepEqual(result,["CONFIRMATION_REQUIRED",1,true,false,1]);
 });
 await check("upgrade not sent and consent for alternative",async p=>{
   await p.locator("#scenario-select").selectOption("provider-offline");
   await button(p,"Run simulated handoff").click();
   await button(p,"Confirm demo booking").click();
   await button(p,"Find another provider").waitFor();
   await button(p,"Run simulated handoff").click();
   assert.equal(await p.locator("[role=dialog]").count(),0);
   assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
   const status=await p.evaluate(async()=>{
     const actions=window.__nsweb.engine.actions;
     const entry=[...actions.entries.values()].find(action=>action.name==="get_handoff_status");
     const plan=actions.prepare({kind:"action",action:entry.ref,arguments:{}});
     return (await actions.execute(plan,async()=>true,crypto.randomUUID()))[0];
   });
   assert.equal(status.status,"succeeded");
   assert.equal(status.result.operations[0].proofKind,"not_sent");
   assert.equal(status.result.operations[0].retryDisposition,"blocked");
   assert.match(status.result.operations[0].alternativeCondition,/new operation and key/);
   assert.equal(status.result.operations[0].retryCondition,undefined);
   const snapshot=()=>p.evaluate(async()=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const ledger=new OperationLedger(createIndexedDbStorage());
     await ledger.ready();
     return ledger.all();
   });
   const before=await snapshot();
   assert.equal(before.length,1);
   const [original]=before;
   assert.equal(original.id,status.result.operations[0].id);
   assert.equal(original.state,"retryable");
   await button(p,"Find another provider").click();
   await p.keyboard.press("Escape");
   assert.deepEqual(await snapshot(),before);
   assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
   await button(p,"Find another provider").click();
   await button(p,"Confirm demo booking").click();
   await p.locator(".success-receipt").first().waitFor();
   const after=await snapshot();
   assert.equal(after.length,2);
   const retired=after.find(op=>op.id===original.id);
   const next=after.find(op=>op.id!==original.id);
   assert.equal(retired.state,"failed");
   assert.deepEqual(retired.events.slice(0,-1),original.events);
   assert.equal(retired.events.at(-1).type,"superseded");
   assert.equal(retired.events.at(-1).replacementId,next.id);
   assert.equal(retired.attempts,original.attempts);
   assert.equal(retired.proof,undefined);
   assert.notEqual(next.provider,original.provider);
   assert.notEqual(next.idempotencyKey,original.idempotencyKey);
   assert.equal(next.state,"succeeded");
   assert.equal(next.attempts,1);
   assert.equal(next.events.filter(e=>e.type==="user_confirmed").length,1);
   const receipts=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
   assert.equal(receipts.length,1);
   assert.equal(receipts[0].operationId,next.id);
   assert.equal(receipts[0].idempotencyKey,next.idempotencyKey);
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
   await button(p,"Run demo lookup").waitFor();
   await p.keyboard.press("Escape");
   assert.equal(requests.length,0);
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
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
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
   const receipt=await p.evaluate(async()=>{
     const actions=window.__nsweb.engine.actions;
     const entry=[...actions.entries.values()].find(action=>action.name==="get_handoff_status");
     const plan=actions.prepare({kind:"action",action:entry.ref,arguments:{}});
     return (await actions.execute(plan,async()=>true,crypto.randomUUID()))[0];
   });
   assert.equal(receipt.status,"unknown");
   assert.match(receipt.error,/status unavailable.*do not retry/i);
   assert.equal(receipt.result,undefined);
 });
 await check("Handoff status reads fresh ledger without writing",async p=>{
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
   const result=await p.evaluate(async()=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const ledger=new OperationLedger(createIndexedDbStorage());
     const before=await navigator.locks.request("socialbridge:demo-write",async()=>{
       const op=await ledger.create({provider:"Synthetic peer",serviceId:"READ-ONLY-TEST",request:{session:"test"}});
       await ledger.confirm(op.id);
       await ledger.begin(op.id);
       return ledger.markUnknown(op.id,"Synthetic lost reply for status test.");
     });
     const actions=window.__nsweb.engine.actions;
     const entry=[...actions.entries.values()].find(action=>action.name==="get_handoff_status");
     const plan=actions.prepare({kind:"action",action:entry.ref,arguments:{}});
     const [receipt]=await actions.execute(plan,async()=>true,crypto.randomUUID());
     await ledger.refresh();
     return {receipt,before,after:ledger.get(before.id)};
   });
   assert.equal(result.receipt.status,"succeeded");
   assert.deepEqual(result.receipt.result.operations,[{
     id:result.before.id,provider:result.before.provider,serviceId:result.before.serviceId,
     state:"outcome_unknown",attempts:1,retryDisposition:"blocked",updatedAt:result.before.updatedAt,
   }]);
   assert.match(result.receipt.result.notice,/Unknown outcomes block retry/);
   assert.doesNotMatch(result.receipt.result.notice,/retryCondition|alternativeCondition|proven non-send/i);
   assert.deepEqual(result.after,result.before);
 });
 await check("Handoff status blocks stale absence evidence without writing",async p=>{
   await p.locator("#scenario-select").selectOption("lost-before-commit");
   await button(p,"Run simulated handoff").click();
   await button(p,"Confirm demo booking").click();
   await button(p,"Check provider record").click();
   await button(p,"Retry same request safely").waitFor();
   await p.locator(".runtime-toggle").click();
   await p.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
   const result=await p.evaluate(async providerKey=>{
     const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
     const ledger=new OperationLedger(createIndexedDbStorage());
     await ledger.ready();
     const before=ledger.all()[0];
     const actions=window.__nsweb.engine.actions;
     const entry=[...actions.entries.values()].find(action=>action.name==="get_handoff_status");
     const plan=actions.prepare({kind:"action",action:entry.ref,arguments:{}});
     const [valid]=await actions.execute(plan,async()=>true,crypto.randomUUID());
     localStorage.removeItem(providerKey);
     const [receipt]=await actions.execute(plan,async()=>true,crypto.randomUUID());
     await ledger.refresh();
     return {receipt,valid,before,after:ledger.get(before.id)};
   },key);
   assert.equal(result.before.state,"retryable");
   assert.equal(result.valid.status,"succeeded");
   assert.equal(result.valid.result.operations[0].retryDisposition,"requires_confirmation");
   assert.equal(result.valid.result.operations[0].proofKind,"absence");
   assert.equal(result.valid.result.operations[0].alternativeCondition,undefined);
   assert.match(result.valid.result.operations[0].retryCondition,/same original idempotency key/);
   assert.equal(result.receipt.status,"unknown");
   assert.match(result.receipt.error,/status unavailable.*do not retry/i);
   assert.equal(result.receipt.result,undefined);
   assert.deepEqual(result.after,result.before);
 });
 for(const mode of ["accepted","double-click","broken","denied","mismatch","missing","empty","attempt","date","absent","no-verifier"])await check((mode==="accepted" || mode==="double-click" ? "H1 " : "H2 ")+mode,async p=>{
  // Count adapter entries before deduplication, across reloads, in the test page only.
  const calls=[];
  await p.exposeFunction("observeOutcome",(id,attempt)=>calls.push([id,attempt]));
  await p.route("**/src/lib/provider.ts*",async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace(/function recordOutcome\(op, reference\)\s*\{/,
      "$& window.observeOutcome(op.id,op.attempts);");
    await route.fulfill({response,body});
  });
  await p.reload();
  const inspect=()=>p.evaluate(async()=>{
    const {OperationLedger,createIndexedDbStorage}=await import("/packages/openhandoff/index.mjs");
    const ledger=new OperationLedger(createIndexedDbStorage());
    await ledger.ready();
    const rows=ledger.all();
    if(rows.length!==1)throw Error("Expected one handoff");
    const [op]=rows;
    if(op.state==="outcome_unknown"){
      try{await ledger.begin(op.id);throw Error("Unexpected second claim")}
      catch(error){if(error.code!=="INVALID_TRANSITION")throw error}
    }
    return {id:op.id,state:op.state,attempts:op.attempts,key:op.idempotencyKey,
      claims:op.events.filter(event=>event.type==="write_started").length,reference:op.proof?.reference};
  });
  await p.locator("#scenario-select").selectOption(mode==="absent"?"lost-before-commit":mode==="no-verifier"?mode:"lost-after-commit");
  await button(p,"Run simulated handoff").click();
  const confirm=button(p,"Confirm demo booking");
  if(mode==="double-click")await confirm.dblclick();
  else await confirm.click();
  const verify=button(p,"Check provider record");
  await verify.waitFor();
  const saved=await p.evaluate(k=>localStorage.getItem(k),key);
  const initial=await inspect();
  assert.deepEqual([initial.state,initial.claims,initial.attempts],["outcome_unknown",1,1]);
  const expected=mode==="no-verifier"?[]:[[initial.id,1]];
  assert.deepEqual(calls,expected);
  assert.equal(await button(p,"Retry same request safely").count(),0);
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
  await p.reload();
  if(mode==="missing"){
    await p.locator(".resume-demo").press("Enter");
    await p.waitForFunction(()=>document.activeElement?.matches(".operation-card .rail-heading"));
    assert.deepEqual(await inspect(),initial);
    assert.deepEqual(calls,expected);
  }
  await verify.click();
  const retry=button(p,"Retry same request safely");
  if(mode==="absent"){
   await retry.click();await button(p,"Confirm safe retry").click();
   await p.locator(".success-receipt").first().waitFor();
   const result=await inspect();
   assert.deepEqual([result.state,result.key,result.claims,result.attempts],["succeeded",initial.key,2,2]);
   assert.deepEqual(calls,[[initial.id,1],[initial.id,2]]);
   return;
  }
  if(mode!=="accepted" && mode!=="double-click"){
   await p.locator('[data-state="outcome_unknown"][data-event="verification_unavailable"]').first().waitFor();
   assert.equal(await retry.count(),0);
   assert.deepEqual(await inspect(),initial);
   assert.deepEqual(calls,expected);
   if(mode==="no-verifier")return;
   await p.evaluate(([k,value])=>{window.restored=true;localStorage.setItem(k,value)},[key,saved]);
   await verify.click();
  }
  await p.locator(".success-receipt").first().waitFor();
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),saved);
  const records=JSON.parse(saved);
  assert.equal(records.length,1);
  assert.equal(records[0].operationId,initial.id);
  assert.deepEqual(await inspect(),{...initial,state:"succeeded",reference:records[0].reference});
  assert.deepEqual(calls,expected);
 });
}finally{peers.close();await browser.close();await server.close()}
assert(selected>0,"No browser scenarios matched BROWSER_CASE");
process.exitCode=failures?1:0;
