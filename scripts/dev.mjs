import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPeerServers } from "./peer-sites.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const peers = createPeerServers();
await peers.listen();
const viteCli = path.join(root, "node_modules/vite/bin/vite.js");
const web = spawn(process.execPath, [viteCli, "--host", "127.0.0.1"], { cwd: root, stdio: "inherit", env: process.env });
const stop = () => { web.kill("SIGTERM"); peers.close(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
web.on("exit", (code) => { stop(); process.exitCode = code || 0; });
console.log("SocialBridge demo sites: main http://127.0.0.1:5173 · Northstar http://127.0.0.1:4174 · Welcome Desk http://127.0.0.1:4175 · Open Routes http://127.0.0.1:4176");
