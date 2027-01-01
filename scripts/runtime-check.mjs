// Browser integration of the actual app, its registered actions and the published
// synthetic peer. The model transport is scripted. No inference or API key needed.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { createServer as createVite } from "vite";

const read = async path => JSON.parse(await readFile(new URL("../" + path, import.meta.url), "utf8"));
const peerFiles = new Map();
for (const name of ["agent-manifest.json", "language_programs.network.json", "links.json"]) {
  peerFiles.set("/" + name, await read("sites/language-school/" + name));
}
const links = await read("public/links.json");
const original = new URL(links.networks.social_helper.language_partner).origin;
const supportTarget = links.networks.social_helper.support_partner;
const search = "website_search_verified_opportunities";
const scout = "website_search_scout_signals";
const live = "website_search_live_opportunities";
const partner = "language_programs";
const assess = "eligibility_assessor";
const request = "Compare synthetic language groups";
const privateProbe = "private-context-canary";
const authProbe = "scripted-transport-canary";
const app = "http://127.0.0.1:5194";
const modelEndpoint = (await read("public/agent-manifest.json")).llm_router.base_url + "/chat/completions";
const contacts = [];
const offlist = "http://127.0.0.1:59999";
let mode;

const peer = createServer((req, res) => {
  contacts.push({ method: req.method, path: req.url, headers: req.headers });
  const file = structuredClone(peerFiles.get(req.url));
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");
  if (!file || mode === "outage") return res.writeHead(503).end("{}");
  if (req.url === "/agent-manifest.json") {
    if (mode === "redirect") return res.writeHead(302, {Location: offlist + "/manifest"}).end();
    if (mode === "offlist") file.networks[0].hocon = offlist + "/foreign-network.json";
    if (mode === "wrong-name") file.networks[0].name = "unexpected_network";
    if (mode === "cycle") file.llm_router.base_url = "https://invalid.example/test";
    if (mode === "nested-policy") file.peer_policy.deny_origins = [new URL(supportTarget).origin];
  }
  if (mode === "cycle" && req.url === "/language_programs.network.json") {
    file.tools[0].tools = [app + "/social_helper"];
  }
  if (mode === "nested-policy" && req.url === "/language_programs.network.json") file.tools[0].tools = [supportTarget];
  if (mode === "mcp" && req.url === "/language_programs.network.json") {
    file.tools[0].tools = [{ url: offlist + "/mcp", tools: ["send"] }];
  }
  if (mode === "mcp-alias" && req.url === "/language_programs.network.json") {
    const alias = offlist + "/mcp";
    file.tools[0].tools = [alias];
    file.tools.push({name:alias, function:{description:"synthetic"},instructions:"synthetic"});
  }
  res.end(JSON.stringify(file));
});
peer.listen(0, "127.0.0.1");
await once(peer, "listening");
const origin = "http://127.0.0.1:" + peer.address().port;

function call(name, args) {
  return { tool_calls: [{ index: 0, id: "call_" + name, type: "function",
    function: { name, arguments: JSON.stringify(args) } }] };
}

// Each reply exercises the normal OpenAI-compatible streaming parser. A model
// response cannot count as evidence that the site actually executed the graph:
// assert on the next request's tool messages and the runtime trace below.
function script({ messages, tools = [] }) {
  const instructions = messages[0].content;
  const replies = messages.filter(message => message.role === "tool");
  if (instructions.includes("NS-ENG-01")) {
    if (mode === "nested-policy" && tools.length && !replies.length) return call(tools[0].function.name, { request });
    return { content: "peer fixture reply" };
  }
  const action = tools.find(t => t.function.name === search);
  if (!action) return { content: "internal fixture reply" };
  if (mode === "step-limit") return call("website_get_handoff_status", {});
  if (mode === "scout" && !replies.length) return call(scout, {query:"career",language:"en",group:"all"});
  if (mode === "live" && !replies.length) return call(live, {topic:"english"});
  if (mode === "local") {
    const args = { city: "Vilnius", interest: "learning" };
    const fields = action.function.parameters.properties;
    if (fields.query) args.query = "English";
    if (fields.language) args.language = "en";
    if (!replies.length) return call(search, args);
    if (replies.length === 1) return call(assess, { request: "Compare published criteria" });
  } else if (!["scout","live"].includes(mode) && (!replies.length || (mode === "budget" && replies.length === 1))) {
    return call(partner, { request });
  }
  return { content: "script complete" };
}

async function check(browser, scenario) {
  mode = scenario;
  contacts.length = 0;
  const context = await browser.newContext({ serviceWorkers: "block" });
  context.setDefaultTimeout(7500);
  const calls = [];
  const unexpected = [];
  let revoked = false;
  const page = await context.newPage();
  try {
    await context.route("**/*", async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === app && url.pathname === "/api/search") {
        assert.equal(url.search, "?topic=english");
        assert.equal(req.method(), "GET");
        assert(!req.postData());
        return route.fulfill({ json:{liveWebSearch:true,simulated:false,searchedAt:"2026-12-26T00:00:00Z",topic:"english",
          results:[{title:"Synthetic test publication",url:"https://foreigners.vilnius.lt/en/lithuanian-language/",source:"Vilnius (fixture)",status:"lead"}],
          sources:[{source:"Vilnius (fixture)",status:"ok",count:1}]} });
      }
      if (req.url() === modelEndpoint && req.method() === "POST") {
        const body = req.postDataJSON();
        calls.push({ body, authorized: req.headers().authorization === "Bearer " + authProbe });
        const delta = script(body);
        const stream = { model: "neuro-san-mock", choices: [{ delta, finish_reason: delta.tool_calls ? "tool_calls" : "stop" }] };
        return route.fulfill({ contentType: "text/event-stream",
          headers: { "Access-Control-Allow-Origin": "*", "X-Nsdeploy-LLM-Route": "mock" },
          body: "data: " + JSON.stringify(stream) + "\n\ndata: [DONE]\n\n" });
      }
      if (url.origin === app && ["/agent-manifest.json", "/links.json", "/social_helper.network.json"].includes(url.pathname)) {
        // Only rebase the local test fixture. Never change the working tree.
        const json = JSON.parse(JSON.stringify(await read("public" + url.pathname)).replaceAll(original, origin));
        if (url.pathname === "/agent-manifest.json") {
          if (mode === "policy" || (["revoked", "remembered"].includes(mode) && revoked) || (mode === "revoked-after-manifest" && contacts.length) || (mode === "revoked-after-network" && contacts.length >= 2)) json.allowed_peers = [];
          if (mode === "deny-list") json.peer_policy.deny_origins = [origin];
          if (mode === "invalid-policy") json.allowed_peers.push("not-an-origin");
        }
        if (mode === "rebound" && revoked && url.pathname === "/links.json") {
          json.networks.social_helper.language_partner = origin + "/different_network";
        }
        return route.fulfill({ json });
      }
      if (url.origin === app || url.origin === origin) return route.continue();
      unexpected.push(url.origin);
      return route.abort();
    });
    await context.addCookies([{ name: "test_session", value: "private", url: origin }]);
    await page.goto(app);
    await page.locator(".runtime-toggle").click();
    await page.waitForFunction(() => window.__nsweb?.engine.actions.entries.size >= 4);
    const unsolicited = () => page.evaluate(async url => {
      try { await fetch(url + "/agent-manifest.json", { credentials: "omit" }); return "sent"; }
      catch (error) { return error.message; }
    }, origin);
    assert.match(await unsolicited(), /without consent/);
    assert.equal(contacts.length, 0, "direct artifact fetch must not bypass consent");
    const catalog = await page.evaluate(({ authProbe, privateProbe }) => {
      const { engine } = window.__nsweb;
      engine.byokKey = engine.top.llm.apiKey = authProbe;
      const names = [...engine.actions.entries.values()].map(action => action.name);
      engine.runTurn("Test published graph", { slyData: { privateProbe } })
        .then(result => { window.checkTurn = { text: result.text }; },
          error => { window.checkTurn = { error: error.message }; });
      return names;
    }, { authProbe, privateProbe });
    assert(catalog.includes("search_verified_opportunities") && catalog.includes("get_handoff_status") && catalog.includes("search_scout_signals") && catalog.includes("search_live_opportunities"));
    if (["policy", "deny-list", "invalid-policy"].includes(mode)) {
      await page.waitForFunction(() => window.checkTurn || document.querySelector(".ns-consent"));
      assert.equal(await page.locator(".ns-consent").count(), 0, "denied origin must not prompt for consent");
    } else if (!["local", "scout", "live", "step-limit"].includes(mode)) {
      const consent = page.locator(".ns-consent");
      await consent.waitFor();
      assert((await consent.innerText()).includes(new URL(origin).host));
      assert((await consent.innerText()).includes(request));
      assert.equal(contacts.length, 0, "peer contacted before decision");
      if (["revoked", "rebound"].includes(mode)) revoked = true;
      await consent.locator(mode === "decline" ? '[data-d="decline"]' : mode === "remembered" ? '[data-d="always"]' : '[data-d="allow"]').click();
    }
    if (mode === "nested-policy") {
      await page.waitForFunction(() => window.checkTurn || document.querySelectorAll(".ns-consent").length > 1);
      assert.equal(await page.locator(".ns-consent").count(), 1, "denied nested destination must not prompt for consent");
    }
    await page.waitForFunction(() => window.checkTurn);
    const { turn, events } = await page.evaluate(() => ({
      turn: window.checkTurn,
      events: window.__nsweb.trace.events.filter(event => ["end", "note"].includes(event.phase)),
    }));
    assert.deepEqual(unexpected, []);
    assert(calls.length && calls.every(c => c.authorized));
    assert(!JSON.stringify(calls).includes(privateProbe));
    assert(!JSON.stringify(contacts).includes(authProbe) && !JSON.stringify(contacts).includes(privateProbe));
    assert(contacts.every(c => c.method === "GET" && !c.headers.cookie && !c.headers.authorization));
    const ended = (kind, status) => events.filter(e => e.kind === kind && e.status === status);
    const agents = ended("agent", "ok").map(e => e.agent);
    const tools = calls[0].body.tools.map(t => t.function.name);
    assert(tools.includes(search) && tools.includes(scout) && tools.includes(live) && tools.includes(partner) && tools.includes(assess));
    const results = calls.at(-1).body.messages.filter(m => m.role === "tool");
    if (mode === "step-limit") {
      assert.match(turn.error, /used all 10/);
      assert.equal(calls.length, 10);
      assert.equal(contacts.length, 0);
    } else {
      assert.equal(turn.text, "script complete");
      assert(agents.includes("social_helper"));
    }
    if (mode === "local") {
      assert.equal(contacts.length, 0);
      assert(agents.includes(assess));
      assert.equal(results[0].name, search);
      const receipt = JSON.parse(results[0].content);
      assert.equal(receipt.status, "succeeded");
      assert.equal(receipt.result.simulated, false);
      assert(receipt.result.results.some(item => item.sourceUrl === "https://learnenglish.britishcouncil.org/online-courses"));
      assert.equal(JSON.parse(results[1].content).text, "internal fixture reply");
    } else if (mode === "scout") {
      assert.equal(contacts.length, 0);
      assert.equal(results[0].name, scout);
      const receipt = JSON.parse(results[0].content);
      assert.equal(receipt.status, "succeeded");
      assert.equal(receipt.result.liveWebSearch, false);
      assert.equal(receipt.result.simulated, false);
      assert(receipt.result.results.some(item => item.id === "career-compass" && item.group === "act"));
      assert(receipt.result.results.some(item => item.id === "vilnius-job-training-tender" && item.group === "watch"));
    } else if (mode === "live") {
      assert.equal(contacts.length, 0);
      assert.equal(results[0].name, live);
      const receipt = JSON.parse(results[0].content);
      assert.equal(receipt.status, "succeeded");
      assert.equal(receipt.result.results[0].status, "lead");
      assert.equal(receipt.result.topic, "english");
    } else if (mode === "decline") {
      assert.equal(contacts.length, 0);
      assert.match(results[0].content, /declined/);
    } else if (["policy", "deny-list", "invalid-policy", "revoked", "rebound", "revoked-after-manifest", "revoked-after-network", "wrong-name", "outage", "redirect", "offlist", "mcp", "mcp-alias"].includes(mode)) {
      assert.equal(contacts.length, ["policy", "deny-list", "invalid-policy", "revoked", "rebound"].includes(mode) ? 0 : mode.startsWith("mcp") || mode === "revoked-after-network" ? 2 : 1);
      assert.equal(ended("tool", "error").length, 1);
      assert.match(results[0].content, { policy: /not allowed|not in|not listed|blocked/i, "deny-list": /blocked/i, "invalid-policy": /blocked/i, revoked: /blocked/i, rebound: /blocked/i, "revoked-after-manifest": /blocked/i, "revoked-after-network": /blocked/i, "wrong-name": /No published network/, outage: /503/, redirect: /fetch|network|redirect/i, offlist: /outside its approved destination/, mcp: /Unsupported peer graph tools/, "mcp-alias": /Unsupported peer graph tools/ }[mode]);
      assert(!agents.includes("language_advisor"));
    } else if (mode !== "step-limit") {
      assert(agents.includes("language_advisor"));
      const remote = ended("remote_call", "ok");
      assert.equal(remote.length, 1);
      assert.equal(remote[0].network, partner);
      assert.equal(remote[0].requestPayload.user_message.text, request);
      assert.deepEqual(Object.keys(remote[0].requestPayload.sly_data || {}), []);
      assert.equal(JSON.parse(results[0].content).text, "peer fixture reply");
      assert.deepEqual(contacts.map(c => c.path), ["/agent-manifest.json", "/language_programs.network.json", "/links.json"]);
      if (mode === "budget") assert.match(results[1].content, /already consulted/);
      if (mode === "cycle") assert(events.some(e => e.kind === "composition_skip" && e.target === app + "/social_helper"));
      if (mode === "nested-policy") assert(calls.some(call => call.body.messages.some(message => message.role === "tool" && /caller policy/i.test(message.content))));
    }
    if (mode === "remembered") {
      // SDK caches the peer graph and remembers Always allow. Neither may
      // bypass the publisher's subsequently revoked policy on the next turn.
      revoked = true;
      const previousCards = await page.locator(".ns-consent").count();
      await page.evaluate(() => {
        delete window.checkTurn;
        window.__nsweb.engine.runTurn("Check the same fictional partner again")
          .then(result => { window.checkTurn = { text: result.text }; },
            error => { window.checkTurn = { error: error.message }; });
      });
      await page.waitForFunction(() => window.checkTurn);
      assert.equal(await page.locator(".ns-consent").count(), previousCards);
      assert.equal(contacts.length, 3, "remembered approval must not permit new peer contact");
      const rejected = calls.at(-1).body.messages.filter(message => message.role === "tool");
      assert.match(rejected[0].content, /blocked/i);
      revoked = false;
      await page.evaluate(() => {
        delete window.checkTurn;
        window.__nsweb.engine.runTurn("Check the restored fictional partner")
          .then(result => { window.checkTurn = { text: result.text }; },
            error => { window.checkTurn = { error: error.message }; });
      });
      const restored = page.locator('.ns-consent').filter({ has: page.locator('[data-d="decline"]') });
      await restored.waitFor();
      assert.equal(contacts.length, 3, "restored permission requires new consent");
      await restored.locator('[data-d="decline"]').click();
      await page.waitForFunction(() => window.checkTurn);
      assert.equal(contacts.length, 3);
    }
    const beforeUnsolicited = contacts.length;
    assert.match(await unsolicited(), /without consent/);
    assert.equal(contacts.length, beforeUnsolicited, "consent scope must end after resolution");
    console.log("PASS", mode, "scripted model requests", calls.length, "peer GETs", contacts.length);
  } finally { await context.close(); }
}

let server, browser;
try {
  server = await createVite({ server: { host: "127.0.0.1", port: 5194, strictPort: true, hmr: false } });
  await server.listen();
  browser = await chromium.launch({ channel: "chrome" });
  for (const scenario of ["local", "scout", "live", "decline", "approve", "policy", "deny-list", "invalid-policy", "revoked", "rebound", "revoked-after-manifest", "revoked-after-network", "remembered", "wrong-name", "outage", "redirect", "offlist", "mcp", "mcp-alias", "budget", "cycle", "nested-policy", "step-limit"]) {
    try { await check(browser, scenario); }
    catch (error) { console.error("FAIL", scenario, error); process.exitCode = 1; }
  }
} finally {
  await browser?.close();
  await server?.close();
  peer.close();
  peer.closeAllConnections();
}
