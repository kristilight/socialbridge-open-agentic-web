import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright-core";

const dir=process.env.SB_DEMO_DIR;
assert(dir);
const read=name=>JSON.parse(readFileSync(dir+"/"+name+".json","utf8"));
const north="language_programs-allow", open="backup_courses-allow", decline="backup_courses-decline";
const e=read("evidence"), a=read(north), b=read(open), d=read(decline);
const spans=[...e.spans,...a.models,...b.models,...d.models,...a.unknownRead.spans,...a.statusRead.spans];
assert(spans.every(s=>s.verifiedReal && !s.mock && s.respModel===e.model));
for(const x of [a,b,d]){
  assert.equal(x.digest,e.digest);
  assert.equal(x.contactsBeforeConsent,0);
  assert.deepEqual(x.blocked,[]);
}
assert.deepEqual(d.contacts,[]);
assert.equal(a.first.id,a.last.id);
assert.equal(a.failedCheck,"outcome_unknown");
assert.equal(a.unknownRead.op.state,"outcome_unknown");
assert.equal(a.statusRead.op.state,"succeeded");
assert.deepEqual(a.requests,["/demo/claim","/demo/check"]);
assert.deepEqual(b.requests,["/demo/claim"]);
for(const x of [a,b]){
  assert(x.cancelledBeforeSend);
  assert.equal(x.accepted,1);
  assert.equal(x.attempts,1);
}
const frames=[
 [0,"Discovery","Can I learn English for free?","The directory lists British Council learning resources. Free materials do not establish free tuition or an open place.","directory-sources",e.action],
 [18,"Open Routes","Decline a lookup","The assistant asks before contacting the fictional site. Declining ends this path with zero partner requests.",decline+"-consent","backup_courses · 0 contacts"],
 [32,"Northstar","Allow one lookup","A different fictional site returns an evening schedule. The assistant reads it through the site’s own graph.",north+"-consent","language_programs · "+a.contacts.length+" discovery reads"],
 [45,"Human decision","Review the exact request","Escape cancels with zero writes. Reopening and confirming sends one synthetic claim. Only the person can approve it.",north+"-review",a.fixture+" · 18:30"],
 [60,"Lost response","Did it go through?","Northstar accepts the claim and drops the reply. After reload, Qwen reads the unresolved state. The first receipt check is interrupted. Resubmission stays blocked.",north+"-offline","website_get_handoff_status · outcome_unknown"],
 [80,"Recovery","Check the original receipt","A separately approved read finds the same operation. Qwen reads the confirmed state. One claim, one accepted record.",north+"-receipt",a.last.proof.reference+" · succeeded"],
 [95,"Open Routes","Compare a direct reply","In a fresh session the person approves Open Routes. Its receipt arrives immediately. Both sites used one local model.",open+"-receipt",b.last.proof.reference+" · 1 accepted"]
];
const escape=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const audit=[
  ["Directory",e.callId,e.receipt.source+" · checked "+e.receipt.checkedAt],
  ["Declined",d.callId,d.toolResponse],
  ["Northstar",a.callId,a.answer],
  ["Request",a.first.id,a.requests.join(" → ")],
  ["Before verification",a.unknownRead.callId,a.unknownRead.reply],
  ["After verification",a.statusRead.callId,a.statusRead.reply],
  ["Open Routes",b.callId,b.answer]
];
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SocialBridge | Evidence replay</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1160px;background:#08292e;color:#f5fbf7;font:18px/1.45 system-ui;padding:3vw}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
b,small,output{color:#8ce5c5}article:not([hidden]){display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:5%;min-height:68vh}
h1{font-size:clamp(30px,4vw,60px);line-height:1.04;letter-spacing:-.04em;margin:.4em 0}
img{max-width:100%;max-height:56vh;border-radius:12px;justify-self:center}code{font-size:14px;overflow-wrap:anywhere;color:#fdd388}
button{color:#08292e;background:#baf3dd;font:inherit;border:0;border-radius:8px;padding:8px 14px;cursor:pointer}
progress{width:100%;accent-color:#83e0bb}p{color:#cee1df} @media(max-width:720px){article:not([hidden]){display:block}img{margin:18px auto;display:block}}
</style>
<header><strong>SocialBridge</strong><small>Evidence replay · fictional partners · ${escape(e.model)}</small></header>
${frames.map(([start,label,title,desc,img,proof],i)=>`<article hidden><div><b>0${i+1} / 07 &nbsp; ${label}</b><h1>${title}</h1><p>${desc}</p><code>${escape(proof)}</code></div><img alt="${label} browser capture" src="data:image/png;base64,${readFileSync(dir+"/"+img+".png").toString("base64")}"></article>`).join("")}
<progress max="105" value="0" aria-label="Elapsed seconds"></progress>
<footer><div><button>Previous</button> <button>Play</button> <button>Next</button></div><output></output><small>${spans.length} inference calls · ${escape(e.at.slice(0,10))}</small></footer>
<details style="margin-top:24px;overflow-wrap:anywhere"><summary>Inspect captured calls and model replies</summary>
<p>Raw model wording can be imprecise. An unknown outcome gives no evidence that processing continues. Use the ledger and provider receipt.</p>
${audit.map(([label,id,value])=>`<h3>${label}</h3><code>${escape(id)}</code><p>${escape(value)}</p>`).join("")}</details>
<script>
const starts=${JSON.stringify(frames.map(f=>f[0]))},buttons=document.querySelectorAll("button");
let time=0,base=null,index=0;
function render(){
 if(base!==null) time=Math.min(105,(performance.now()-base)/1000);
 if(time>=105) base=null;
 index=starts.findLastIndex(t=>t<=time);
 document.querySelectorAll("article").forEach((a,i)=>a.hidden=i!==index);
 document.querySelector("progress").value=time;
 document.querySelector("output").textContent=Math.floor(time)+" / 105 s";
 buttons[1].textContent=base!==null?"Pause":time>=105?"Replay":"Play";
}
buttons[1].onclick=()=>{if(time>=105)time=0;base=base===null?performance.now()-1000*time:null;render()};
for(const i of [0,2])buttons[i].onclick=()=>{base=null;time=starts[Math.max(0,Math.min(index+i-1,starts.length-1))];render()};
render();setInterval(render,100);
</script></html>`;
const file=dir+"/index.html";
writeFileSync(file,html);
const browser=await chromium.launch({channel:"chrome"});
try{
 const page=await browser.newPage({offline:true});
 await page.clock.install();
 await page.goto(pathToFileURL(file).href);
 assert(await page.evaluate(()=>[...document.images].every(i=>i.naturalWidth>0)));
 for(const width of [1280,390]){
   await page.setViewportSize({width,height:800});
   for(let i=0;i<frames.length;i++){
     assert.equal(await page.locator("article:visible h1").innerText(),frames[i][2]);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     if(i<6)await page.getByText("Next",{exact:true}).click();
   }
   await page.reload();
 }
 await page.getByText("Play",{exact:true}).click();
 await page.clock.fastForward(105200);
 await page.getByText("Replay",{exact:true}).waitFor({timeout:3000});
}finally{await browser.close()}
