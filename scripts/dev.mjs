import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPeerServers } from "./peer-sites.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const localEnvFile = path.join(root, ".env.local");
if (existsSync(localEnvFile)) process.loadEnvFile(localEnvFile);
const localMode=process.argv.includes("--local-ai");
const existing=process.argv.find(arg=>arg.startsWith("--existing-model="));
process.env.VITE_SB_LOCAL_MODEL="";
if(existing) {
  if(!localMode) throw Error("Use --existing-model with --local-ai");
  const {checkLocalModel}=await import("./model-profile.mjs");
  const selected=await checkLocalModel(existing.slice("--existing-model=".length));
  process.env.VITE_SB_LOCAL_MODEL=selected.model;
}
const peers = createPeerServers(process.argv.includes("--local-ai") ? {handoffPort:5173} : {});
await peers.listen();
let local;
try {
  if(localMode && !existing) local=await (await import("./local-model.mjs")).startModel(5173);
} catch(error) {
  peers.close();
  throw error;
}
const viteCli = path.join(root, "node_modules/vite/bin/vite.js");
const web = spawn(process.execPath, [viteCli, ...(localMode ? ["--mode","local-ai"] : []), "--host", "127.0.0.1"], { cwd: root, stdio: "inherit", env: process.env });
const stop = () => { web.kill("SIGTERM"); peers.close(); local?.stop(); };
local?.child.once("exit",stop);
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
web.on("exit", (code) => { stop(); process.exitCode = code || 0; });
console.log("SocialBridge demo sites: main http://127.0.0.1:5173 · Northstar http://127.0.0.1:4174 · Welcome Desk http://127.0.0.1:4175 · Open Routes http://127.0.0.1:4176");
