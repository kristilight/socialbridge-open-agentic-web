import { randomUUID } from "node:crypto";
import { createServer, request } from "node:http";
import { once } from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
import { createDemoReceipts } from "./demo-receipts.mjs";

const origin = "http://127.0.0.1:5196";
const northstar = { operationId: randomUUID(), key: randomUUID(), serviceId: "NS-ENG-01", session: "18:30" };
const routes = { ...northstar, serviceId: "OR-ENG-01", session: "17:00" };

async function fixture(t, provider) {
  const server = createServer(createDemoReceipts(provider, 5196));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const send = (path, body, headers = {}) => fetch(base + path, {
    method: "POST", headers: { origin, "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { base, send };
}

test("Northstar retains one exact receipt when the first response is lost", async t => {
  const { send } = await fixture(t, 4174);
  assert.equal((await send("/demo/check", northstar)).status, 404);
  await assert.rejects(send("/demo/claim", northstar), /fetch failed/);
  const checked = await send("/demo/check", northstar);
  assert.equal(checked.status, 200);
  const receipt = await checked.json();
  assert.equal(Number(checked.headers.get("content-length")), Buffer.byteLength(JSON.stringify(receipt)));
  assert.equal(new Date(receipt.acceptedAt).toISOString(), receipt.acceptedAt);
  assert.deepEqual(receipt, {
    ...northstar, reference: "SB-" + northstar.operationId.slice(0, 8).toUpperCase(),
    acceptedAt: receipt.acceptedAt, attempts: 1, accepted: 1,
  });
  for (const field of ["operationId", "key"]) {
    const changed = { ...northstar, [field]: randomUUID() };
    assert.equal((await send("/demo/check", changed)).status, 404);
    assert.equal((await send("/demo/claim", changed)).status, 409);
  }
  assert.deepEqual(await (await send("/demo/check", northstar)).json(), receipt);
  const replay = await send("/demo/claim", northstar);
  assert.deepEqual(await replay.json(), { ...receipt, attempts: 2 });
  const restarted = await fixture(t, 4174);
  assert.equal((await restarted.send("/demo/check", northstar)).status, 404);
});

test("Open Routes counts concurrent matching claims and accepts once", async t => {
  const { send } = await fixture(t, 4176);
  const receipts = await Promise.all([1, 2].map(async () => (await send("/demo/claim", routes)).json()));
  assert.deepEqual(receipts.map(r => r.attempts).sort(), [1, 2]);
  const row = await (await send("/demo/check", routes)).json();
  assert.equal(row.accepted, 1);
  assert.equal(row.attempts, 2);
  for (const r of receipts) assert.deepEqual({ ...r, attempts: 2 }, row);
});

test("only the chosen local app can preflight and submit the fixture schema", async t => {
  const { base, send } = await fixture(t, 4176);
  const preflight = await fetch(base + "/demo/check", {
    method: "OPTIONS", headers: { origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
  assert.equal(preflight.headers.get("access-control-allow-credentials"), null);
  for (const headers of [{origin:"http://127.0.0.1:5173"}, {cookie:"fixture=1"}, {authorization:"Bearer test"}, {"x-api-key":"test"}]) {
    const blocked = await send("/demo/claim", routes, headers);
    assert.equal(blocked.status, 403);
    assert.equal(blocked.headers.get("access-control-allow-origin"), null);
  }
  const req = request(base + "/demo/check", { method:"POST", headers:{host:"localhost", origin} });
  req.end();
  const [res] = await once(req, "response");
  assert.equal(res.statusCode, 403);
  res.resume();
  assert.equal((await send("/demo/claim?extra=1", routes)).status, 404);
  assert.equal((await send("/demo/claim", routes, {"content-type":"text/plain"})).status, 415);
  assert.equal((await send("/demo/claim", " ".repeat(2048))).status, 413);
  for (const bad of [null, "{", northstar, { ...routes, session:"18:30" }, { ...routes, key:"bad" }, { ...routes, extra:true }])
    assert.equal((await send("/demo/claim", bad)).status, 400);
  assert.equal((await send("/demo/check", routes)).status, 404);
  assert.equal(createDemoReceipts(4175, 5196), null);
  assert.equal(createDemoReceipts(4176, undefined), null);
  assert.equal(createDemoReceipts(4176, 5000), null);
});
