import {spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {setTimeout as delay} from "node:timers/promises";

const home=join(homedir(),"AppData","Local","SocialBridge","local-model");
const [command,...args]=process.argv.slice(2);
const models=new Map([
  ["4b",["Qwen3-4B","7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5"]],
  ["8b",["Qwen3-8B","54fffa050078e984116639c83dfb64b5aa6d4cd474e018b076777c632bbccccd"]],
]);
const embedding=!models.has(command);
if(embedding && !["check","find","answer","ask"].includes(command)) throw Error("Use check, find, answer, ask, 4b or 8b");
const [name,digest]=models.get(command)??["multilingual-e5-small","c2958e1789dab213249d07ce988cbf681334f01b81c84d889ec8cff2641bda00"];
const file=process.env.SCOUT_WEIGHTS??join(home,name+".gguf");
const hash=createHash("sha256");
for await(const chunk of createReadStream(file)) hash.update(chunk);
if(hash.digest("hex")!==digest) throw Error("Unexpected model checksum");
const port=embedding?18093:18094;
const origin="http://127.0.0.1:"+port;
const server=spawn(join(home,"b13733","llama-server.exe"),[
  "--offline","--no-webui","--no-slots","--host","127.0.0.1","--port",String(port),
  "--model",file,"--alias",name,"--threads","6","--parallel","1",
  ...(embedding?["--embedding","--pooling","mean","-c","512"]:
    ["--jinja","--reasoning","off","-c","4096","--seed","42","--temp","0"])
],{windowsHide:true,stdio:"ignore"});
const stop=()=>{if(server.exitCode===null && !server.killed)server.kill();};
process.once("exit",stop);
process.once("SIGINT",()=>process.exit(130));
let generator;
try{
  const until=Date.now()+60000;
  for(;;){
    await delay(400);
    if(server.exitCode!==null || Date.now()>until) throw Error("Model failed to start");
    const info=await fetch(origin+"/v1/models",{redirect:"error",signal:AbortSignal.timeout(1500)})
      .then(r=>r.ok?r.json():null).catch(()=>null);
    if(info?.data?.[0]?.id===name) break;
  }
  if(command==="ask"){
    const {startModel}=await import("../../scripts/local-model.mjs");
    generator=await startModel(5173,console.error);
  }
  const task=!embedding?["scripts/model-evaluation.mjs","--examples",port+"="+name]
    :command==="check"?["tools/scout/semantic-check.mjs"]:["tools/scout/review.mjs",command,...args];
  const child=spawn(process.execPath,task,{cwd:fileURLToPath(new URL("../../",import.meta.url)),
    stdio:"inherit",windowsHide:true});
  process.exitCode=await new Promise((resolve,reject)=>{
    child.once("error",reject);
    child.once("exit",code=>resolve(code??1));
  });
}finally{generator?.stop();stop();}
