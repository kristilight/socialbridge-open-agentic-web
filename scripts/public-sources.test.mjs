import test from "node:test";
import assert from "node:assert/strict";
import {parseDocument} from "htmlparser2";
import {extractPathway} from "../src/lib/public-sources.mjs";
import {searchPublications} from "../api/search.js";
import {compareClaim} from "../src/lib/meaning.mjs";

const card='<div class="opportunity-detail"><h1 class="od-title">Example</h1><h3>Host</h3>'+
 '<h6>Project code</h6><p>2026-1-LT02-ESC51-VTJ-000000001</p>'+
 '<p>Project provides a travel costs reimbursement.</p>'+
 '<h6>Deadline for applications</h6><p>Application deadline: 15/01/2027 12:00</p>'+
 '<a class="modal-trigger" href="#modal_box">Apply</a></div>';
const path=(html,date="2027-01-01")=>extractPathway(parseDocument(html),new Date(date))?.pathway;
test("one project, one host and explicit intake evidence",()=>{
 assert.equal(path(card).window,"published");
 assert.equal(path(card).funding,"travel");
 assert.equal(path(card.replace("Apply","Info")).window,"unknown");
 assert.equal(path(card.replace("15/01","31/02")).window,"unknown");
 assert.equal(path(card,"2027-01-15").window,"unknown");
 assert.equal(path(card,"2027-01-18").window,"closed");
 assert.equal(path(card.replace("Example","Applications are closed")).window,"closed");
 assert.equal(path(card+card),undefined);
 assert.equal(path(card.replace("Host","Host</h3><h3>Other")),undefined);
 assert.equal(path(card.replace("provides","does not provide")).funding,"unknown");
});
test("public sources isolate failures and reject links leaving the publisher",async()=>{
 const batch=await searchPublications("career",{fetchImpl:async(url,init)=>{
   assert.equal(init.redirect,"error");
   if(String(url)!=="https://vilnius.lt/naujienos")throw Error("offline");
   return new Response('<a href="//other.invalid/naujienos/a">Jobs now</a><a href="/naujienos/b">Darbininkų g. 39</a><a href="/naujienos/c">Career fair</a>',{headers:{"content-type":"text/html"}});
 }});
 assert.deepEqual(batch.results.map(x=>x.title),["Career fair"]);
 assert.ok(batch.sources.some(x=>x.status==="unavailable"));
});
test("high neural scores cannot change roles, prices or obligations",()=>{
 for(const [a,b] of [
  ["Students can borrow library books for free","Преподаватели могут бесплатно брать книги в библиотеке"],
  ["Staff walk dogs at the shelter","Волонтёры выгуливают собак в приюте"],
  ["Materials are free","Обучение бесплатно"],
  ["Students may apply","Students must apply"],
  ["Only students may apply","Students may apply"]]){
   assert.ok(!["inferred","paraphrase","equivalent"].includes(compareClaim(b,[a],[.999],.999).kind));
 }
});
