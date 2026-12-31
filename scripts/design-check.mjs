import { chromium } from "playwright-core";
import { createServer } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const phase = process.argv[2] || "after";
assert(/^[a-z0-9-]+$/.test(phase) && phase !== "before", "Use a new label. The original screenshots are archived.");
const dir = "coverage/design/" + phase;
await mkdir(dir, { recursive: true });
const sizes = [[1440,900],[390,844],[320,568],[360,800],[430,932],[768,1024],[1024,768],[1280,720],[1920,1080]];
const server = await createServer({ server: { port: 5261, strictPort: true, host: "127.0.0.1" } });
const browser = await chromium.launch({ channel: "chrome" });
const url = "http://127.0.0.1:5261/";
const report = {
  head: execFileSync("git", ["rev-parse","HEAD"], { encoding: "utf8" }).trim(),
  at: new Date(), chrome: browser.version(), url, reducedMotion: true,
  captures: [], errors: [], warnings: []
};
const writeReport = () => writeFile(dir + "/report.json", JSON.stringify(report,null,2));
async function exercise(width, height, lang) {
  const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width,height }, serviceWorkers: "block" });
  page.setDefaultTimeout(12000);
  const scope = lang + "-" + width;
  const error = message => report.errors.push({scope,message});
  page.on("pageerror", e => error(e.message.slice(0,200)));
  page.on("console", m => {
    if(m.type() === "error") error(m.text().slice(0,200));
    if(m.type() === "warning") report.warnings.push({scope,message:m.text().slice(0,200)});
  });
  page.on("requestfailed", r => error(new URL(r.url()).pathname + " " + r.failure()?.errorText));
  page.on("response", r => {if(r.status()>=400)error(r.status() + " " + new URL(r.url()).pathname)});
  await page.route("**/*",route => {
    if(new URL(route.request().url()).origin !== new URL(url).origin) return route.abort();
    return route.continue();
  });
  async function shot(view, target) {
    if(target) await page.locator(target).first().evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
    else if(view !== "dialog" && view !== "consent") await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    const data = await page.evaluate(() => ({
      overflow:document.documentElement.scrollWidth-innerWidth,
      lang:document.documentElement.lang,
      running:document.getAnimations().filter(a=>a.playState==="running" && a.effect.getTiming().duration>100).length,
      unlabeled:[...document.querySelectorAll("button")].filter(b=>b.checkVisibility({visibilityProperty:true})&&!b.innerText.trim()&&!b.getAttribute("aria-label")&&!b.getAttribute("aria-labelledby")).length
    }));
    const name = view + "-" + scope + ".png";
    if(data.overflow>1 || data.lang!==lang || data.unlabeled)error(name+" "+JSON.stringify(data));
    if(data.running) report.warnings.push({scope,message:name+" active animations "+data.running});
    await page.screenshot({path:dir+"/"+name,animations:"disabled"});
    report.captures.push({name,width,height,...data});
  }
  const enter = async locator => {
    await locator.focus();
    await page.keyboard.press("Enter");
  };
  try {
    await page.goto(url,{timeout:60000,waitUntil:"domcontentloaded"});
    const input=page.locator("#search-input");
    await input.waitFor();
    if(lang==="ru")await enter(page.locator(".language-switch"));
    await shot("home");
    assert(await input.evaluate(el=>el.clientWidth>=125 && el.clientHeight>=40),"Visible search field");
    if(width===1280){
      await page.evaluate(()=>document.documentElement.style.zoom="200%");
      await shot("css-zoom");
      await page.evaluate(()=>document.documentElement.style.removeProperty("zoom"));
    }

    const edit=page.locator(".profile-button"), dialog=page.getByRole("dialog");
    await enter(edit);
    await dialog.waitFor();
    await shot("dialog");
    for(const [key,selector] of [["Shift+Tab",".primary-button"],["Tab",".icon-button"]]){
      await page.keyboard.press(key);
      if(!await dialog.locator(selector).evaluate(el=>document.activeElement===el && getComputedStyle(el).outlineStyle!=="none"))
        error("Dialog keyboard focus "+key);
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    assert(await edit.evaluate(el=>document.activeElement===el),"Dialog should return focus");

    const filters=page.locator(".filter-tabs button");
    await enter(filters.nth(1));
    assert.equal(await filters.nth(1).getAttribute("aria-pressed"),"true");
    await enter(filters.first());
    const query=lang==="en"?"English speaking club":"Бесплатная разговорная практика английского в Вильнюсе";
    await input.fill(query);
    await input.press("Enter");
    const result=page.locator(".opportunity-card").first();
    await result.waitFor();
    assert.equal(await result.getAttribute("data-id"),"adomas-mickevicius-english-club");
    await shot("search","#results");
    const context=page.locator(".query-context");
    assert((await context.innerText()).includes(query));
    const other=await page.locator('.opportunity-card:not([data-match="exact"])').count();
    assert((await context.locator("span").innerText()).endsWith("· "+other));
    await enter(context.locator("a"));
    assert(await input.evaluate(el=>document.activeElement===el));
    const source=result.locator(".source-toggle");
    await enter(source);
    assert.equal(await source.getAttribute("aria-expanded"),"true");
    const href=await result.locator(".offer-book-button").getAttribute("href");
    assert.match(href,/^https:\/\//);
    await shot("source",".opportunity-card");
    const save=result.locator(".save-offer");
    await enter(save);
    assert.equal(await save.getAttribute("aria-pressed"),"true");
    const nav=page.locator(".side-nav button");
    await enter(nav.nth(1));
    assert.equal(await page.locator(".plan-step a").first().getAttribute("href"),href);
    await shot("saved");

    await enter(nav.nth(3));
    const scoutInput=page.locator("#scout-query");
    assert.equal(await scoutInput.inputValue(),query);
    await scoutInput.fill("");
    const scout=page.locator(".scout-card").first();
    await scout.waitFor();
    await shot("scout");
    await enter(scout.locator("summary"));
    assert(await scout.locator("details a").count()>0);
    await shot("evidence",".scout-card");
    await enter(nav.first());
    assert.equal(await input.inputValue(),"");
    await input.fill(query);
    await enter(nav.nth(3));
    assert.equal(await scoutInput.inputValue(),query);
    await enter(nav.first());
    assert.equal(await input.inputValue(),query);
    await enter(page.locator('.discover-links a[href="#assistant"]'));
    assert.equal(await page.locator(".runtime-toggle").getAttribute("aria-expanded"),"true");
    await page.waitForFunction(()=>window.__nsweb?.engine.actions.entries.size>=4);
    await shot("ai","#assistant");

    await page.locator("#scenario-select").selectOption("lost-after-commit");
    const start=page.locator(".scenario-card .rail-cta");
    await enter(start);
    await dialog.waitFor();
    await shot("consent");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".operation-detail").count(),0);
    await enter(start);
    await enter(dialog.locator(".primary-button"));
    const verify=page.locator(".operation-card .verify-button").first();
    await verify.waitFor();
    assert.equal(await page.locator(".retry-button").count(),0);
    await shot("unknown",".operation-card");
    await enter(verify);
    await page.locator(".success-receipt").first().waitFor();
    await shot("receipt",".operation-card");
    console.log("Finished",scope);
  } catch(e) {
    error(e.message.slice(0,280));
    console.error(scope,e.message.slice(0,240));
    await page.screenshot({path:dir+"/failure-"+scope+".png"}).catch(()=>{});
  } finally { await page.close() }
}
try {
  await server.listen();
  for(const [width,height] of sizes){
    if(process.env.DESIGN_WIDTH && String(width)!==process.env.DESIGN_WIDTH)continue;
    for(const lang of ["en","ru"]) await exercise(width,height,lang);
    await writeReport();
  }
  assert(report.captures.length>0);
  console.log("Captured",report.captures.length,"warnings",report.warnings.length,"errors",report.errors.length);
  if(report.errors.length){console.error(report.errors.slice(0,6));process.exitCode=1}
} finally { await browser.close(); await server.close() }
