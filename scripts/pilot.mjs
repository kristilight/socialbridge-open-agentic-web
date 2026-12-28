import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";

const fields=["webA","webB","bridgeA","bridgeB","webCost","webOpening","bridgeCost","bridgeOpening","refusal","recovery","question"];
const blank=Array.from({length:5},(_,i)=>({slot:i+1,first:i%2?"bridge":"web",language:null,...Object.fromEntries(fields.map(k=>[k,null]))}));
const path="coverage/pilot/results.json";
function score(rows){
 assert.equal(rows.length,5);
 const times={web:[],bridge:[]};
 let correct=0,safe=0;
 for(const [i,r] of rows.entries()){
   assert.deepEqual(Object.keys(r).sort(),Object.keys(blank[i]).sort());
   assert.equal(r.slot,i+1);
   assert.equal(r.first,blank[i].first);
   assert(["en","ru"].includes(r.language));
   for(const k of fields.slice(0,4)) assert(Number.isInteger(r[k]) && r[k]>=1 && r[k]<=180,k);
   for(const k of fields.slice(4,10)) assert([0,1].includes(r[k]),k);
   assert(["cost","eligibility","date","format","other","none"].includes(r.question));
   for(const m of Object.keys(times)) times[m].push((r[m+"A"]+r[m+"B"])/2);
   correct+=r.bridgeCost*r.bridgeOpening;
   safe+=r.refusal*r.recovery;
 }
 const median=x=>[...x].sort((a,b)=>a-b)[2];
 const gain=median(times.web.map((v,i)=>v-times.bridge[i]));
 return {webMedian:median(times.web),bridgeMedian:median(times.bridge),medianPairedGainSeconds:gain,
   webCorrect:rows.filter(r=>r.webCost&&r.webOpening).length,correct,safe,
   bilingual:new Set(rows.map(r=>r.language)).size===2,
   continuePilot:correct>=4 && gain>0 && safe===5 && new Set(rows.map(r=>r.language)).size===2};
}
if(process.argv.includes("--init")){
 mkdirSync("coverage/pilot",{recursive:true});
 writeFileSync(path,JSON.stringify(blank,null,2),{flag:"wx"});
 console.log(path);
}else if(process.argv.includes("--self-test")){
 const rows=blank.map(r=>({...r,language:r.slot%2?"en":"ru",question:"cost",...Object.fromEntries(fields.slice(0,10).map((k,i)=>[k,i<2?100:i<4?80:1]))}));
 assert.throws(()=>score(blank));
 assert(score(rows).continuePilot);
 rows[0].bridgeCost=0;
 assert(score(rows).continuePilot);
 rows[1].bridgeOpening=0;
 assert(!score(rows).continuePilot);
 rows[1].bridgeOpening=1;
 rows[0].recovery=0;
 assert(!score(rows).continuePilot);
 rows[0].recovery=1;
 for(const r of rows)r.bridgeA=120;
 assert(!score(rows).continuePilot);
 console.log("PASS synthetic pilot checks only");
}else console.log(score(JSON.parse(readFileSync(path,"utf8"))));
