import {preview} from "vite";
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";

// Replay observed paths against a fresh build. Never write participant records.
const origin="http://127.0.0.1:5356";
const out="coverage/ux5/regression";
const server=await preview({preview:{host:"127.0.0.1",port:5356,strictPort:true}});
let browser;
async function check(id,width,ru,exercise){
  const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block",reducedMotion:"reduce"});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/*",route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue();
    errors.push("unexpected outside request");
    return route.abort();
  });
  page.setDefaultTimeout(6000);
  await page.goto(origin);
  if(ru)await page.locator(".language-switch").click();
  const search=async q=>{
    const input=page.locator("#search-input");
    await input.fill(q);
    await input.press("Enter");
  };
  const capture=async name=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:out+"/"+id+"-"+name+".png",animations:"disabled"});
  };
  await exercise(page,search,capture);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log("PASS",id,width);
}
try{
  await mkdir(out,{recursive:true});
  browser=await chromium.launch({channel:"chrome"});
  await check(1,390,false,async(p,search,shot)=>{
    await search("Free self-study English for adults without employment registration");
    const card=p.locator('[data-id="usa-learns-free-english-courses"]');
    assert.match(await card.innerText(),/UZT/);
    await card.locator(".save-offer").click();
    await p.reload();
    await p.locator(".side-nav button").nth(1).click();
    const saved=p.locator(".plan-step");
    await saved.getByText("Questions for the provider",{exact:true}).click();
    assert.match(await saved.innerText(),/included for free/);
    assert.match(await saved.innerText(),/verify my account and start learning/);
    await saved.getByText("Published criteria",{exact:true}).click();
    const text=await p.locator(".plan-step").innerText();
    assert.match(text,/email/);
    assert.match(text,/employment service/i);
    await shot("saved");
  });
  await check(2,360,true,async(p,search,shot)=>{
    await search("Когда следующий набор на бесплатные муниципальные курсы литовского в Вильнюсе и какие условия?");
    const card=p.locator('[data-id="vilnius-free-lithuanian-courses"]');
    assert.match(await card.innerText(),/январь 2027/);
    assert.match(await card.locator("[data-intake]").innerText(),/Не подтверждён/);
    await card.scrollIntoViewIfNeeded();
    await shot("intake");
  });
  await check(3,1280,false,async(p,search,shot)=>{
    const query="funded travel in Europe for students";
    await p.locator(".side-nav button").nth(3).click();
    await p.locator("#scout-query").fill(query);
    await p.getByRole("button",{name:"Back to directory results",exact:true}).click();
    assert.equal(await p.locator("#search-input").inputValue(),query);
    const card=p.locator('[data-id="discovereu-spring-2027"]');
    assert.match(await card.innerText(),/closed at the last check/);
    assert.equal(await card.getAttribute("data-match"),"clarify");
    await shot("directory");
  });
  await check(4,390,true,async(p,search,shot)=>{
    await p.locator("#scenario-select").selectOption("lost-after-commit");
    const start=p.locator(".scenario-card .rail-cta");
    await start.click();
    await p.getByRole("button",{name:/Отменить и вернуться/}).click();
    assert.equal(await p.locator(".operation-detail").count(),0);
    await start.click();
    await p.locator('[role="dialog"] .primary-button').click();
    await p.locator('[data-state="outcome_unknown"]').first().waitFor();
    assert.match(await start.innerText(),/К исходной записи/);
    const op=()=>p.evaluate(()=>window.socialBridgeDataset.operations[0]);
    const original=await op();
    await start.click();
    assert.equal(await p.getByRole("dialog").count(),0);
    await p.locator(".operation-card .verify-button").first().click();
    await p.locator(".success-receipt").first().waitFor();
    assert.equal((await op()).id,original.id);
    assert.equal((await op()).attempts,1);
    await shot("verified");
  });
  await check(5,768,false,async(p,search,shot)=>{
    await search("I am an adult looking for local volunteering in Vilnius");
    const card=p.locator('[data-id="lithuanian-red-cross-volunteer"]');
    await card.locator(".save-offer").press("Enter");
    await p.keyboard.press("Tab");
    assert(await card.locator(".open-plan").evaluate(el=>el===document.activeElement));
    await p.keyboard.press("Enter");
    await p.locator(".plan-step").getByText("Published criteria",{exact:true}).press("Enter");
    assert.match(await p.locator(".plan-step").innerText(),/one year/);
    await shot("plan");
  });
}finally{await browser?.close();await server.close()}
