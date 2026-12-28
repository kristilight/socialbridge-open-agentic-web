import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createServer, preview } from "vite";
import { AddressGuard } from "../conformance/address_guard.mjs";
import { CheckSiteCommand } from "../conformance/check_site.mjs";
import { NodeHttpFetch } from "../conformance/node_http_fetch.mjs";
import { createPeerServers } from "./peer-sites.mjs";
import { isHostedBuild, verifyReleaseArtifacts } from "./release-artifacts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const filesOnly = args.includes("--files-only");
const showBrowser = args.includes("--show-browser");
const dist = args.includes("--dist");
const explicitTarget = args.find((argument) => !argument.startsWith("--"));
if (dist && explicitTarget) throw new Error("--dist starts its own local preview; do not supply a URL.");
const target = explicitTarget || (dist ? "http://127.0.0.1:5197/" : "http://127.0.0.1:5173/");
const targetUrl = new URL(target);
const local = ["127.0.0.1", "localhost", "::1"].includes(targetUrl.hostname);
let peers;
let vite;
try {
  if (dist) {
    const built = await verifyReleaseArtifacts(path.join(root, "dist"), {
      hosted: isHostedBuild() || args.includes("--hosted"),
    });
    console.log("Checking the existing dist artifact (no rebuild or peer-link regeneration).");
    const fixtures = new Set(["http://127.0.0.1:4174", "http://127.0.0.1:4175", "http://127.0.0.1:4176"]);
    if (built.origins.some(origin => fixtures.has(origin))) {
      peers = createPeerServers();
      await peers.listen();
    }
    vite = await preview({
      configFile: path.join(root, "vite.config.ts"),
      preview: { host: "127.0.0.1", port: 5197, strictPort: true },
    });
  } else if (!explicitTarget) {
    execFileSync(process.execPath, ["scripts/configure-peers.mjs"], { cwd: root, stdio: "inherit" });
    peers = createPeerServers();
    await peers.listen();
    vite = await createServer({ configFile: path.join(root, "vite.config.ts"), server: { host: "127.0.0.1", port: 5173, strictPort: true } });
    await vite.listen();
  }
  const checkArgs = filesOnly ? [target, "--files-only"] : [target, ...(local ? ["--local-site"] : []), "--scripted-only", ...(showBrowser ? ["--show-browser"] : [])];
  process.exitCode = await CheckSiteCommand.main(checkArgs, fetch, console.log, NodeHttpFetch.fetch, null, console.error, new AddressGuard());
} finally {
  if (vite) await vite.close();
  if (peers) peers.close();
}
