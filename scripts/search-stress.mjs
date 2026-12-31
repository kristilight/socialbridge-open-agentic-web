import {searchOpportunities} from "../src/lib/opportunity-search.mjs";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import catalog from "../data/verified-opportunities.json" with {type:"json"};
import cases from "./search-stress.json" with {type:"json"};

const offers=catalog.opportunities;
assert.equal(new Set(cases.map(c=>c.query.toLowerCase())).size,100);
assert.equal(cases.length,100);
const stats={}, rows=[];
for(const {id,group,query,targets} of cases){
  const lang=id.slice(0,2).toLowerCase();
  const {results,summary}=searchOpportunities(offers,query,"all","Vilnius",lang);
  const expected=Object.entries(targets);
  const errors=[];
  if(!expected.length && results.length) errors.push("expected empty");
  for(const [key,grade] of expected){
    assert(offers.some(o=>o.id===key));
    const i=results.findIndex(r=>r.id===key);
    if(i<0)errors.push("missing "+key);
    else if(i>=3)errors.push("rank "+(i+1)+" "+key);
    else if(results[i].match!==grade)errors.push(key+" "+results[i].match+" vs "+grade);
    else if(grade!=="exact"&&!results[i].matchReason)errors.push("no caveat");
    if (id==="EN9" || id==="RU9") {
      const notice = lang==="en" ? "Confirm the specific programme and intake" : "Уточните конкретную программу и набор";
      if (i!==0 || !results[i]?.matchReason.includes(notice)) errors.push("missing first-place funding caveat");
    }
  }
  assert.equal(new Set(results.map(r=>r.id)).size,results.length);
  for(const r of results){
    assert(r.isSimulation===false && r.sourceUrl.startsWith("https://") && r.checkedAt);
    if(r.match==="exact"&&r.enrollment==="CLOSED")errors.push("closed exact");
    if(group==="constraints" && r.match==="exact" && ["clarify","alternative","partial"].includes(expected[0][1]))errors.push("unexpected exact "+r.id);
  }
  for(const name of ["all",lang,group]){
    const g=stats[name]??={passed:0,total:0};
    g.total++;
    if(!errors.length)g.passed++;
  }
  rows.push({id,group,query,targets,errors,summary,top:results.slice(0,3).map(r=>[r.id,r.match])});
  if(errors.length)console.log(id,errors.join(", "),results.slice(0,3).map(r=>offers.findIndex(o=>o.id===r.id)).join(","));
}
assert.equal(stats.en.total,50);
assert.equal(stats.ru.total,50);
mkdirSync("coverage/stress",{recursive:true});
writeFileSync("coverage/stress/run.json",JSON.stringify({stats,rows},null,2));
console.table(stats);
if(stats.all.passed!==100)process.exitCode=1;

if(process.argv.includes("--browser")){
  const {preview}=await import("vite");
  const {chromium}=await import("playwright-core");
  const origin="http://127.0.0.1:5360";
  const server=await preview({preview:{host:"127.0.0.1",port:5360,strictPort:true}});
  const failures=[],checked=[];
  let browser;
  try{
    browser=await chromium.launch({channel:"chrome"});
    for(const [language,width] of [["en",1280],["ru",390]]){
      const page=await browser.newPage({viewport:{width,height:840},reducedMotion:"reduce",serviceWorkers:"block"});
      page.on("pageerror",error=>failures.push(error.message));
      page.on("console",m=>{if(m.type()==="error")failures.push(m.text())});
      await page.route("**/*",route=>{
        if(new URL(route.request().url()).origin===origin)return route.continue();
        failures.push("External request");
        return route.abort();
      });
      await page.goto(origin);
      if(language==="ru")await page.locator(".language-switch").click();
      await page.locator(".runtime-toggle").click();
      await page.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
      const input=page.locator("#search-input");
      const baseline=searchOpportunities(offers,"free English courses","all","Vilnius",language);
      assert.equal(baseline.results.length,5);
      const international = Object.entries({
        de:"kostenlose Englischkurse", pl:"bezpłatne kursy angielskiego", fr:"cours gratuits d’anglais",
        es:"cursos gratuitos de inglés", it:"corsi gratuiti di inglese", ro:"cursuri gratuite de engleză",
        uk:"Безкоштовні курси англійської мови",
      }).map(([code,query])=>({id:language+"-"+code,query,summary:baseline.summary,
        top:baseline.results.slice(0,3).map(r=>[r.id,r.match])}));
      for(const row of [...rows.filter(r=>r.id.startsWith(language.toUpperCase())),...international]){
        const {id,query}=row;
        await input.fill(query);
        await input.press("Enter");
        const result=await page.evaluate(async args=>{
          const action=[...window.__nsweb.engine.actions.entries.values()].find(x=>x.name==="search_verified_opportunities");
          return action.execute(args);
        },{city:"Vilnius",interest:"all",query,language});
        const cards=await page.locator(".opportunity-card").evaluateAll(items=>items.map(x=>[
          x.dataset.id,x.dataset.match,x.querySelector("h3").textContent,x.querySelector(".offer-book-button").href
        ]));
        assert.deepEqual(cards,result.results.map(x=>[x.id,x.match,x.title,x.sourceUrl]),id);
        if(id.includes("-")) assert.deepEqual(cards.map(c=>c.slice(0,2)),baseline.results.map(r=>[r.id,r.match]),id);
        assert.deepEqual(cards.slice(0,3).map(c=>c.slice(0,2)),row.top,id);
        assert.equal(await page.locator(".search-summary").textContent(),row.summary,id);
        assert.equal(result.summary,row.summary,id);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
        if(["1","26","39","42","45"].includes(id.slice(2))){
          await page.locator("#results").evaluate(el=>el.scrollIntoView());
          await page.screenshot({path:"coverage/stress/"+id+".png"});
        }
        checked.push(id);
      }
      console.log(language,checked.length,"checked so far");
      await page.close();
    }
    assert.equal(new Set(checked).size,114);
    assert.deepEqual(failures,[]);
  }finally{
    writeFileSync("coverage/stress/browser.json",JSON.stringify({chrome:browser?.version(),checked,failures},null,2));
    await browser?.close();
    await server.close();
  }
}
