import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDemoReceipts } from "./demo-receipts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const peers = [
  { port: 4174, dir: path.join(root, "sites/language-school") },
  { port: 4175, dir: path.join(root, "sites/community-desk") },
  { port: 4176, dir: path.join(root, "sites/alternative-school") },
];
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8" };

export function createPeerServers({ handoffPort } = {}) {
  const receipts = peers.map(({ port }) => createDemoReceipts(port, handoffPort));
  const servers = peers.map(({ dir }, index) => createServer((req, res) => {
    if (receipts[index] && req.url?.startsWith("/demo/")) return receipts[index](req, res);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }
    if (req.method !== "GET") { res.writeHead(405).end("Method not allowed"); return; }
    let urlPath;
    try { urlPath = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname); }
    catch { res.writeHead(400).end("Invalid path"); return; }
    if (urlPath === "/") urlPath = "/index.html";
    if (urlPath.startsWith("/agents/")) urlPath = `/${path.basename(urlPath)}`;
    const file = path.resolve(dir, `.${urlPath}`);
    if (!file.startsWith(`${dir}${path.sep}`) && file !== path.join(dir, "index.html")) { res.writeHead(403).end(); return; }
    try {
      const size = statSync(file).size;
      res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream", "Content-Length": size, "Cache-Control": "no-store" });
      createReadStream(file).pipe(res);
    } catch { res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found"); }
  }));
  return {
    async listen() {
      for (let index = 0; index < servers.length; index += 1) {
        await new Promise((resolve, reject) => {
          servers[index].once("error", reject);
          servers[index].listen(peers[index].port, "127.0.0.1", resolve);
        });
      }
    },
    close() { for (const server of servers) server.close(); },
  };
}
