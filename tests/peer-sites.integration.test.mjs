import test from "node:test";
import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPeerArtifacts } from "../src/lib/peer-network.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sites = [
  { directory: "language-school", network: "language_programs" },
  { directory: "community-desk", network: "community_support" },
  { directory: "alternative-school", network: "backup_courses" },
];
const types = { ".json": "application/json", ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };

test("three separately hosted peer sites publish independent readable agent networks", async (context) => {
  const servers = [];
  const origins = [];
  for (const site of sites) {
    const directory = path.join(root, "sites", site.directory);
    const server = createServer(async (request, response) => {
      response.setHeader("Access-Control-Allow-Origin", "*");
      response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      response.setHeader("Access-Control-Allow-Headers", "Content-Type");
      if (request.method === "OPTIONS") { response.writeHead(204).end(); return; }
      if (request.method !== "GET") { response.writeHead(405).end(); return; }
      const url = new URL(request.url || "/", "http://localhost");
      const file = path.resolve(directory, `.${url.pathname === "/" ? "/index.html" : url.pathname}`);
      if (!file.startsWith(`${directory}${path.sep}`)) { response.writeHead(403).end(); return; }
      try { await stat(file); response.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream"); createReadStream(file).pipe(response); }
      catch { response.writeHead(404).end(); }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    servers.push(server);
    origins.push(`http://127.0.0.1:${server.address().port}`);
  }
  context.after(() => Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve)))));
  assert.equal(new Set(origins).size, sites.length, "each partner must have a separate web origin");
  const reports = await Promise.all(sites.map((site, index) => fetchPeerArtifacts({ url: `${origins[index]}/${site.network}`, allowlistedOrigins: origins })));
  assert.equal(reports.reduce((count, report) => count + report.opportunities.length, 0), 5);
  assert.equal(new Set(reports.map((report) => report.networkName)).size, 3);
  assert.ok(reports.every((report) => /simulat/i.test(report.notice)));
  const body = await readFile(path.join(root, "sites/language-school/catalog.json"), "utf8");
  assert.match(body, /SIMULATED DEMO DATA/);
  assert.match(body, /NS-ENG-01/);
});
