import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { AddressGuard } from "../conformance/address_guard.mjs";
import { CheckSiteCommand } from "../conformance/check_site.mjs";
import { NodeHttpFetch } from "../conformance/node_http_fetch.mjs";
import { createPeerServers } from "./peer-sites.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const filesOnly = args.includes("--files-only");
const showBrowser = args.includes("--show-browser");
const target = args.find((argument) => !argument.startsWith("--")) || "http://127.0.0.1:5173/";
const targetUrl = new URL(target);
const local = ["127.0.0.1", "localhost", "::1"].includes(targetUrl.hostname);
const peers = createPeerServers();
let vite;
let peersStarted = false;
try {
  if (local) {
    await peers.listen(); peersStarted = true;
    vite = await createServer({ configFile: path.join(root, "vite.config.ts"), server: { host: "127.0.0.1", port: 5173, strictPort: true } });
    await vite.listen();
  }
  const checkArgs = filesOnly ? [target, "--files-only"] : [target, ...(local ? ["--local-site"] : []), "--scripted-only", ...(showBrowser ? ["--show-browser"] : [])];
  process.exitCode = await CheckSiteCommand.main(checkArgs, fetch, console.log, NodeHttpFetch.fetch, null, console.error, new AddressGuard());
} finally {
  if (vite) await vite.close();
  if (peersStarted) peers.close();
}
