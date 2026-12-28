import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";

export const model = "Qwen3-1.7B-Q8_0";
export const digest = "061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a";
const home = join(homedir(),"AppData","Local","SocialBridge","local-model");
const weights = join(home,model+".gguf");
const executable = join(home,"b13733","llama-server.exe");

export async function startModel(port) {
  const sha = createHash("sha256");
  for await (const chunk of createReadStream(weights)) sha.update(chunk);
  if (sha.digest("hex") !== digest) throw Error("Unexpected Qwen model checksum");
  const child = spawn(executable,[
    "--offline","--host","127.0.0.1","--port","18089","--model",weights,
    "--alias",model,"--cors-origins","http://127.0.0.1:"+port,
    "--no-webui","--no-slots","--jinja","--reasoning","off",
    "--ctx-size","8192","--threads","6","--parallel","1","--temp","0","--seed","42",
  ],{windowsHide:true,stdio:["ignore","ignore","pipe"],env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH}});
  const stop = ()=>{ if(child.exitCode===null && !child.killed) child.kill(); };
  process.once("exit",stop);
  process.once("SIGINT",()=>{stop();process.exit(130)});
  process.once("SIGTERM",()=>{stop();process.exit(143)});
  // Never print server request bodies or model prompts.
  let ready=false;
  child.stderr.setEncoding("utf8");
  child.stderr.on("data",line=>{if(line.includes("listening on")) ready=true;});
  try {
    await once(child,"spawn");
    for(let i=0;i<180;i++){
      if(child.exitCode!==null) throw Error("Local llama-server exited. Check port 18089 and model installation.");
      if(ready){
        const r=await fetch("http://127.0.0.1:18089/v1/models",{redirect:"error",signal:AbortSignal.timeout(2500)});
        if(r.ok && (await r.json()).data.some(x=>x.id===model)){
          console.log("Local model ready",model,digest);
          return {stop,child};
        }
      }
      await delay(250);
    }
    throw Error("Local llama-server failed to become ready");
  } catch(error){stop();throw error;}
}
