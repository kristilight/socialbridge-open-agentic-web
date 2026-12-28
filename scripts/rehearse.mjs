import {spawnSync,execFileSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {chromium} from "playwright-core";

const dir="coverage/rehearsal/"+Date.now();
mkdirSync(dir,{recursive:true});
console.log(dir);
const meta={started:new Date(),head:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
  workingTree:execFileSync("git",["status","--short"],{encoding:"utf8"}),node:process.version,steps:[]};
const browser=await chromium.launch({channel:"chrome"});
meta.chrome=browser.version();
await browser.close();
for(const name of ["configure-peers","model-check","handoff-model-check","demo-replay"]){
  const start=Date.now();
  const result=spawnSync(process.execPath,["scripts/"+name+".mjs"],{stdio:"inherit",
    env:{...process.env,HANDOFF_CASE:"",SB_DEMO_DIR:dir}});
  meta.steps.push({name,exit:result.status,ms:Date.now()-start});
  writeFileSync(dir+"/run.json",JSON.stringify(meta,null,2));
  if(result.status!==0) throw result.error??new Error(name+" failed");
}
console.log("PASS",dir+"/index.html");
