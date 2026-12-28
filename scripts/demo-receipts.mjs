// Isolated loopback test fixtures. Receipts only survive the current server process.
const fixtures = new Map([
  [4174, { serviceId: "NS-ENG-01", session: "18:30", loseReply: true }],
  [4176, { serviceId: "OR-ENG-01", session: "17:00", loseReply: false }],
]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const limit = 1024;

function valid(input, fixture) {
  return input && Object.keys(input).length === 4 &&
    typeof input.key === "string" && uuid.test(input.key) &&
    typeof input.operationId === "string" && uuid.test(input.operationId) &&
    input.serviceId === fixture.serviceId && input.session === fixture.session;
}

export function createDemoReceipts(providerPort, appPort) {
  const fixture = fixtures.get(providerPort);
  if (!fixture || ![5173, 5196].includes(appPort)) return null;
  const origin = "http://127.0.0.1:" + appPort;
  const byKey = new Map();
  const byOperation = new Map();
  return async (req, res) => {
    const end = status => res.writeHead(status).end();
    const h = req.headers;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Vary", "Origin");
    if (h.host !== "127.0.0.1:" + req.socket.localPort || h.origin !== origin ||
        ["authorization", "proxy-authorization", "cookie", "x-api-key"].some(name => name in h))
      return end(403);
    if (req.url !== "/demo/claim" && req.url !== "/demo/check") return end(404);
    res.setHeader("Access-Control-Allow-Origin", origin);
    if (req.method === "OPTIONS") {
      if (h["access-control-request-method"] !== "POST" ||
          h["access-control-request-headers"]?.toLowerCase() !== "content-type") return end(403);
      res.setHeader("Access-Control-Allow-Methods", "POST");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      return end(204);
    }
    if (req.method !== "POST") return end(405);
    if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(h["content-type"] ?? "")) return end(415);
    if (Number(h["content-length"]) > limit) return end(413);
    let body;
    try {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) return end(413);
        chunks.push(chunk);
      }
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch { return end(400); }
    if (!valid(body, fixture)) return end(400);

    // Both indexes and the attempt counter change synchronously before any reply.
    const { operationId, key } = body;
    let row = byKey.get(key);
    const same = row && row === byOperation.get(operationId);
    if (req.url === "/demo/check") {
      // Missing evidence never proves that an earlier submission was not accepted.
      if (!same) return end(404);
    } else if (same) {
      row.attempts++;
    } else {
      if (row || byOperation.has(operationId)) return end(409);
      if (byKey.size >= 1000) return end(503);
      row = { ...body, reference: "SB-" + operationId.slice(0, 8).toUpperCase(),
        acceptedAt: new Date().toISOString(), attempts: 1, accepted: 1 };
      byKey.set(key, row);
      byOperation.set(operationId, row);
      if (fixture.loseReply) return res.destroy();
    }
    const payload = JSON.stringify(row);
    res.writeHead(200, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }).end(payload);
  };
}
