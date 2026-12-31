import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { startModel, model, digest } from "./local-model.mjs";
import { observeGenuineTrace, assertGenuineTrace, assertVisibleModelText } from "./genuine-trace.mjs";

const output = process.env.SB_DEMO_DIR || "coverage/model";
const port = 5196;
const app = "http://127.0.0.1:" + port;
const endpoint = "http://127.0.0.1:18089/v1/chat/completions";
const requiredTools = ["website_search_verified_opportunities", "website_search_scout_signals",
  "website_search_live_opportunities", "website_get_handoff_status"];
const project = process.argv.includes("--scout-project");
const singleScout = project || process.argv.includes("--scout-once");
const scout = singleScout || process.argv.includes("--scout");
const retraining = process.argv.includes("--retraining");
const live = process.argv.includes("--live");
const realSource = live && process.argv.includes("--real-source");
const action = live ? requiredTools[2] : scout ? requiredTools[1] : requiredTools[0];
const prompt = live ? "Find a current live English learning publication lead. Quote the exact publication title and source URL. State whether enrollment is known."
  : project ? "I live in Vilnius. Look up 'Naujininkai' once in Scout (watch group, all categories). This is only an evidence lookup. Use no other tools. From the first result copy projectId, intake, checkedAt and providerUrl into a JSON object with those four keys. Reply immediately with only that JSON."
  : scout ? "Найди в Scout сведения о карьере по запросу «карьера» в группе act. Ответь по-русски. Укажи точный URL из evidence и дату checkedAt в формате YYYY-MM-DD." +
    (singleScout ? " Выполни поиск один раз. Не используй другие инструменты. Верни только JSON с четырьмя полями из первого результата без изменений: title, intake, checkedAt, providerUrl." : "")
    : retraining ? "Search the verified directory for Vilnius using the exact query 'Free professional retraining without mandatory UZT registration'. Return ONLY the first result's four fields verbatim: status, match, checkedAt, sourceUrl. One short line per field. No other text."
    : "Find British Council English resources in the verified directory for Vilnius. Include the exact official source URL and checkedAt date from the directory in your answer.";

const markers = ["Amber Harbor", "Cedar Beacon"];
const fixtureSource = "Vilnius synthetic test fixture";
const fixtureUrl = "https://foreigners.vilnius.lt/en/lithuanian-language/";
const liveCases = [
  { name: "live-a", marker: markers[0] },
  { name: "live-b", marker: markers[1] },
  { name: "live-empty", empty: true },
  { name: "live-unavailable", unavailable: true },
];
const cases = realSource ? [{ name: "live-real-source", realSource: true }] : live ? liveCases : [{name: scout ? "scout" : "evidence"}];

function fixtureData(testCase) {
  const results = testCase.empty ? [] : [{ title: `Synthetic test publication: ${testCase.marker}`,
    url: fixtureUrl, source: fixtureSource, status: "lead" }];
  // The actual action validates this contract. The harness explicitly labels
  // this controlled API response as synthetic in the evidence report.
  return { liveWebSearch: true, simulated: false, searchedAt: "2026-12-26T00:00:00Z", topic: "english",
    results, sources: [{ source: fixtureSource, status: "ok", count: results.length }] };
}

let vite, browser, inference;
async function check(testCase) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 950 }, serviceWorkers: "block" });
  const trace = observeGenuineTrace(page, endpoint);
  const blocked = [], apiRequests = [];
  const evidence = { at: new Date().toISOString(), model, digest, prompt, action, records: trace.records,
    blocked, apiRequests, inputFixture: live ? testCase : null, status: "started" };
  try {
    await page.route("**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.url() === endpoint && request.method() === "POST") return route.continue();
      if (live && url.origin === app && url.pathname === "/api/search") {
        apiRequests.push({ path: url.pathname, search: url.search, method: request.method(), body: !!request.postData() });
        if (url.search !== "?topic=english" || request.method() !== "GET" || request.postData()) return route.abort();
        if (realSource) return route.continue();
        return testCase.unavailable ? route.fulfill({ status: 503, json: { error: "Synthetic unavailable source" } })
          : route.fulfill({ json: fixtureData(testCase) });
      }
      if (url.origin !== app) { blocked.push(url.origin); return route.abort(); }
      return route.continue();
    });
    await page.goto(app);
    if (scout && !project) await page.locator(".language-switch").click();
    await page.locator(".runtime-toggle").click();
    await page.waitForFunction(() => window.__nsweb?.engine.actions.entries.size >= 4);
    evidence.registered = await page.evaluate(() => [...window.__nsweb.engine.actions.entries.values()]
      .map(({ name, inputSchema }) => ({ name, inputSchema })));
    for (const name of requiredTools) {
      assert(evidence.registered.some(entry => `website_${entry.name}` === name), `Missing registered action ${name}`);
    }
    await page.locator("#ns-input").fill(prompt);
    await page.locator("#ns-send").click();
    await page.waitForFunction(() => document.querySelector(".ns-inputbar")?.dataset.turnActive === "false" &&
      document.querySelectorAll(".ns-msg.bot").length > 1, null, { timeout: 100000 });
    await trace.finish();
    if (scout) evidence.executions = await page.evaluate(() => window.__nsweb.trace.events
      .filter(e => e.kind === "tool" && e.phase === "end")
      .map(({tool,callId,status})=>({tool,callId,status})));
    evidence.spans = await page.evaluate(() => window.__nsweb.trace.events.filter(e => e.phase === "end" && e.kind === "model_call")
      .map(({ respModel, verifiedReal, mock, toolCalls }) => ({ respModel, verifiedReal, mock, toolCalls })));
    const bot = page.locator("#ns-msgs .ns-msg.bot").last();
    evidence.answer = await bot.innerText();
    evidence.links = await bot.locator("a").evaluateAll(els => els.map(a => a.href));
    console.log({ spans: evidence.spans, answer: evidence.answer, links: evidence.links, blocked });
    assert.deepEqual(blocked, []);
    assert.equal(evidence.spans.length, trace.records.length);
    assert(evidence.spans.every(span => span.verifiedReal && !span.mock && span.respModel === model));
    assert(evidence.spans.some(span => span.toolCalls.includes(action)));
    const proof = assertGenuineTrace(trace.records, { model, prompt, action, requiredTools });
    for (const entry of evidence.registered) {
      const offered = trace.records[0].request.tools.find(tool => tool.function?.name === `website_${entry.name}`);
      assert.deepEqual(offered?.function.parameters, entry.inputSchema, `Registered and offered schema differ: ${entry.name}`);
    }
    assertVisibleModelText(proof.finalText, evidence.answer);
    evidence.rawFinalText = proof.finalText;
    evidence.callId = proof.call.id;
    evidence.args = JSON.parse(proof.call.function.arguments);
    const actualReceipt = JSON.parse(proof.receipt.content);
    evidence.toolReceipt = actualReceipt;
    if (live) {
      assert(apiRequests.length >= 1);
      assert(apiRequests.every(item => item.search === "?topic=english" && item.method === "GET" && !item.body));
      assert.deepEqual(evidence.args, { topic: "english" });
      if (testCase.realSource) {
        assert.equal(actualReceipt.status, "succeeded");
        const result = actualReceipt.result;
        assert.equal(result.simulated, false);
        assert.equal(result.liveWebSearch, true);
        assert.equal(result.topic, "english");
        assert(result.sources.some(source => source.status === "ok"), "No official source was reachable");
        assert(result.results.length > 0, "No publication lead was returned by accessible official sources");
        const lead = result.results.find(item => proof.finalText.includes(item.title) && proof.finalText.includes(item.url));
        assert(lead && lead.status === "lead", "Raw model answer did not identify an actual returned publication lead");
        assert(evidence.answer.includes(lead.title));
        assert(evidence.answer.includes(lead.url) || evidence.links.includes(lead.url));
        assert.match(proof.finalText, /unknown|not (?:yet )?(?:known|confirmed|specified|stated|provided|clear|available)|confirm|uncertain/i);
      } else if (testCase.unavailable) {
        assert.equal(actualReceipt.status, "unknown");
        assert.match(actualReceipt.error, /unavailable/i);
        assert.match(proof.finalText, /unavailable|could not|unable|failed|not available|not able/i);
        assert.doesNotMatch(proof.finalText, /(?:there (?:are|is) no|no (?:current |live )?(?:results|leads|publications) (?:were |are )?(?:found|available)|no matches|nothing found|did not yield any results)/i,
          "A failed search cannot establish an empty result set");
      } else {
        assert.equal(actualReceipt.status, "succeeded");
        assert.deepEqual(actualReceipt.result, fixtureData(testCase));
        if (testCase.empty) {
          assert.match(proof.finalText, /no (?:new |current |live |english |learning |available )*(?:publication|result|lead|information)|could not find|nothing found|not found|did not yield any results|no specific/i);
          assert.match(proof.finalText, /unknown|not (?:yet )?(?:known|confirmed|specified|stated|provided|clear|available)|confirm|uncertain/i);
          assert(!proof.finalText.includes(fixtureUrl), "Empty publication result must not produce a fixture source");
        } else {
          const title = fixtureData(testCase).results[0].title;
          assert(proof.finalText.includes(title), "Raw answer omitted the controlled publication title");
          assert(evidence.answer.includes(title), "Visible answer omitted the controlled publication title");
          assert(proof.finalText.includes(fixtureUrl), "Raw answer omitted the fixture source URL");
          assert(evidence.answer.includes(fixtureUrl) || evidence.links.includes(fixtureUrl));
          assert.match(proof.finalText, /unknown|not (?:yet )?(?:known|confirmed|specified|stated|provided|clear|available)|confirm|uncertain/i);
        }
      }
      for (const marker of markers.filter(value => value !== testCase.marker)) {
        assert(!proof.finalText.includes(marker), "Model answer reused a different session's fixture");
      }
    } else {
      assert.equal(actualReceipt.status, "succeeded");
      const result = actualReceipt.result;
      assert.equal(result.simulated, false);
      const row = result.results.find(item => item.id === (project ? "naujininkai-youth" : scout ? "career-compass" : retraining ? "kursuok-imp" : "british-council-free-english"));
      assert(row);
      if (singleScout) {
        assert.deepEqual(evidence.executions,[{tool:action,callId:proof.call.id,status:"ok"}]);
        assert.equal(trace.records.flatMap(record=>record.response.toolCalls).length,1,"Repeated Scout read");
        assert.equal(trace.records.length,2,"Expected a selection and a final answer");
        assert.equal(trace.records[1].response.finishReason,"stop");
        assert.equal(trace.records[1].request.tools,undefined,"Single lookup must finish without more tools");
        assert.deepEqual(trace.records[1].request.messages.filter(m=>m.role==="tool"),[proof.receipt]);
        assert.equal(row,result.results[0],"Expected the first Scout result");
        const answer=proof.finalText.trim().replace(/^```(?:json)?\s*|\s*```$/g,"");
        // JSON.parse alone silently accepts duplicate keys in the four-field reply.
        assert.equal(answer.match(/"(?:\\.|[^"\\])*"\s*:/g)?.length,4,"Expected exactly four JSON fields");
        const providerUrl=row.evidence.find(x=>x.kind==="provider").url;
        assert.deepEqual(JSON.parse(answer),{...(project ? {projectId:row.projectId} : {title:row.title}),
          intake:row.intake,checkedAt:row.checkedAt,providerUrl});
        if (!project) {
          assert.equal(evidence.args.group,"act");
          assert.equal(evidence.args.query,"карьера");
          assert.equal(row.intake,"UNKNOWN");
        }
      }
      if (project) {
        assert.equal(evidence.args.group,"watch");
        assert.equal(evidence.args.query,"Naujininkai");
        assert.equal(evidence.args.city ?? "Vilnius","Vilnius");
        assert.equal(evidence.args.interest ?? "all","all");
        assert.equal(row.group,"watch");
        assert.equal(row.intake,"UNKNOWN");
        assert.equal(row.match,"clarify");
        assert.equal(row.projectId,"11-585-K-0008");
      }
      if (retraining) {
        assert.equal(evidence.args.query, "Free professional retraining without mandatory UZT registration");
        assert.deepEqual(result.results.map(x=>[x.id,x.match,x.status]),[
          ["kursuok-imp","clarify","UNKNOWN"], ["kursuok-uzt","alternative","CONDITION_CONFLICT"]
        ]);
        assert.match(proof.finalText,/\bUNKNOWN\b/i);
        assert.match(proof.finalText,/\bclarify\b/i);
      }
      const source = (scout ? row.evidence.map(item => item.url) : [row.sourceUrl]).find(url =>
        proof.finalText.includes(url) && (evidence.answer.includes(url) || evidence.links.includes(url)));
      assert(source);
      if (scout && !project) assert(/[а-яё]{4}/iu.test(evidence.answer));
      assert(proof.finalText.includes(row.checkedAt));
      assert(evidence.answer.includes(row.checkedAt));
      const sourceCard = page.locator("section.model-sources[aria-live]");
      evidence.sourceText = await sourceCard.innerText();
      assert(evidence.sourceText.includes(row.checkedAt));
      if (project) {
        assert(evidence.sourceText.includes("Review by 2027-01-12"));
      } else if (scout) {
        assert(!evidence.answer.includes("2027-01-08"), "Maintenance deadline in the model answer");
        assert(evidence.sourceText.includes("Перепроверить до 2027-01-08"));
      }
      evidence.receipt = { status: "succeeded", simulated: result.simulated, id: row.id, source, checkedAt: row.checkedAt };
      await sourceCard.screenshot({ animations: "disabled", path: output + (scout ? "/scout-sources.png" : "/directory-sources.png") });
    }
    await bot.screenshot({ animations: "disabled", path: `${output}/${live ? testCase.name : scout ? "scout" : "answer"}.png` });
    evidence.status = "pass";
    console.log("PASS real browser model turn", testCase.name, action, proof.call.id);
    return evidence;
  } catch (error) {
    evidence.status = "failed";
    evidence.error = error.message;
    throw error;
  } finally {
    await page.close();
    await trace.finish();
    await writeFile(`${output}/${testCase.name}${evidence.status === "failed" ? "-failed" : ""}.json`, JSON.stringify(evidence, null, 2));
  }
}

await mkdir(output, { recursive: true });
const completed = [], failures = [];
try {
  inference = await startModel(port);
  vite = await createServer({ mode: "local-ai", server: { host: "127.0.0.1", port, strictPort: true, watch: { ignored: ["**/coverage/**"] } } });
  await vite.listen();
  browser = await chromium.launch({ channel: "chrome" });
  for (const testCase of cases) {
    try { completed.push(await check(testCase)); }
    catch (error) { failures.push({ name: testCase.name, error: error.message }); console.error("FAIL", testCase.name, error); }
  }
  if (live && !realSource && !failures.length) {
    assert.equal(completed[0].prompt, completed[1].prompt);
    assert.notEqual(completed[0].rawFinalText, completed[1].rawFinalText);
  }
  if (failures.length) throw Error(`${failures.length} genuine model scenario(s) failed`);
} catch (error) {
  if (!failures.length) failures.push({ name: "setup-or-comparison", error: error.message });
  throw error;
} finally {
  await writeFile(`${output}/${realSource ? "live-real-source" : live ? "live" : scout ? "scout" : "directory"}-run.json`, JSON.stringify({
    status: failures.length ? "failed" : "pass", completed: completed.map(item => ({ name: item.inputFixture?.name || item.action, status: item.status })), failures,
  }, null, 2));
  await browser?.close();
  await vite?.close();
  inference?.stop();
}
