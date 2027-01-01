import assert from "node:assert/strict";
import {preview} from "vite";
import {chromium} from "playwright-core";

const origin="http://127.0.0.1:5383";
const server=await preview({preview:{host:"127.0.0.1",port:5383,strictPort:true}});
let browser;
try{
  browser=await chromium.launch({channel:"chrome"});
  for(const [lang,width] of [["en",1280],["ru",390]]){
    const live=process.argv.includes("--live") && lang==="en";
    const page=await browser.newPage({viewport:{width,height:840},reducedMotion:"reduce"});
    const external=[];
    let workers=0;
    page.on("worker",()=>workers++);
    await page.route("**/*",route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin)return route.continue();
      external.push({host:url.hostname,method:req.method(),query:decodeURI(url.pathname).includes("юриста")});
      return live?route.continue():route.abort();
    });
    await page.goto(origin);
    if(lang==="ru")await page.locator(".language-switch").click();
    const input=page.locator("#search-input");
    await input.fill("Мне нужна консультация юриста");
    const panel=page.locator(".meaning");
    const regular=page.locator(".opportunity-card");
    const ids=()=>regular.evaluateAll(items=>items.map(i=>i.dataset.id));
    const before=await ids();
    assert.ok(before.length);
    assert.deepEqual(external,[]);
    const button=panel.locator("button");
    await button.focus();
    await page.keyboard.press("Enter");
    await panel.locator("[data-finished]").waitFor({timeout:190000});
    if(live)assert.match(await panel.locator("a").first().getAttribute("href"),/ihvilnius.*legal-aid/);
    else assert.match(await panel.innerText(),/недоступна|unavailable/);
    assert.deepEqual(await ids(),before);
    assert.ok(external.every(r=>r.method==="GET"&&!r.query));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(live){
      const requests=external.length;
      await input.fill("I need legal advice");
      await button.click();
      await panel.locator("[data-finished]").waitFor({timeout:15000});
      assert.match(await panel.locator("a").first().getAttribute("href"),/ihvilnius.*legal-aid/);
      assert.equal(workers,1);
      assert.equal(external.length,requests);
    }
    await input.fill("different query");
    assert.equal(await panel.locator("a").count(),0);
    await input.clear();
    assert.equal(await panel.count(),0);
    console.log("PASS",lang,live?"model":"offline");
    await page.close();
  }
}finally{await browser?.close();await server.close();}
