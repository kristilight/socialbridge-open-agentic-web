import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../data/verified-opportunities.json" with {type:"json"};
import {searchOpportunities,semanticCandidates} from "../src/lib/opportunity-search.mjs";

const find=query=>searchOpportunities(catalog.opportunities,query,"course","Vilnius","en").results;
for(const query of ["English without online classes","английский без онлайн занятий",
  "cours anglais pas en ligne","Englisch nicht online","angielski bez online","ingles sin online",
  "English classes not virtual","английский не дистанционо","angielski bez zajęć online"]){
  test("exclude remote-only services: "+query,()=>{
    const rows=find(query);
    assert.ok(rows.some(x=>x.id==="adomas-mickevicius-english-club"));
    assert.ok(rows.every(x=>["onsite","both"].includes(x.facets.format)));
  });
}
test("delivery synonyms retain the original result IDs and caveats",()=>{
  const grades=q=>find(q).map(x=>[x.id,x.match]);
  for(const [query,canonical] of [["English classes face-to-face","English classes in person"],
    ["English tuition on-site","English tuition onsite"],["английский вживую","английский очно"]]){
    assert.ok(find(canonical).length);
    assert.deepEqual(grades(query),grades(canonical));
  }
});
test("opposite and impossible format constraints",()=>{
  assert.ok(find("English no in-person").some(x=>x.id==="usa-learns-free-english-courses"));
  assert.deepEqual(find("English not online not in person"),[]);
});
test("semantic topics preserve explicit constraints before model scoring",()=>{
  const related=q=>semanticCandidates(catalog.opportunities,q,"course","Vilnius","en");
  const rows=related("free English online");
  assert.ok(rows.some(x=>x.id==="usa-learns-free-english-courses"));
  assert.ok(rows.every(x=>x.facets.freePublished&&["online","both"].includes(x.facets.format)));
  assert.ok(related("Englisch nicht online").every(x=>x.facets.format!=="online"));
  assert.deepEqual(related("English online not online"),[]);
});
