import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../data/verified-opportunities.json" with {type:"json"};
import {searchOpportunities,semanticCandidates} from "../src/lib/opportunity-search.mjs";

const find=query=>searchOpportunities(catalog.opportunities,query,"course","Vilnius","en").results;
test("standalone materials and structured courses have different priorities",()=>{
  for(const query of ["English materials","материалы для английского",
    "Darmowe materiały angielskiego online","Ressources gratuites anglais en ligne"]){
    const rows=find(query);
    assert.equal(rows[0]?.id,"british-council-free-english",query);
    assert.equal(rows[0].match,"exact");
    assert.equal(rows.find(x=>x.id==="usa-learns-free-english-courses")?.match,"alternative");
  }
  for(const query of ["English courses","курсы английского","kursy angielskiego","cours anglais"]){
    const rows=find(query);
    assert.equal(rows[0].match,"exact");
    assert.equal(rows.find(x=>x.id==="british-council-free-english")?.match,"partial");
  }
  assert.equal(find("English materials underwater welding").length,0);
});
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
test("conversational requests retain topic, age uncertainty and exclusions",()=>{
  for(const query of ["волонтёрство в Европе","I am 28, find volunteering opportunities in Europe",
    "Мне 28 лет, найди волонтёрство в Европе","I'm 28 and want volunteering in Europe",
    "I am 28 years old, please find volunteering in Europe","найдите пожалуйста волонтерство в Европе"]){
    const row=searchOpportunities(catalog.opportunities,query).results.find(o=>o.id==="esc-volunteering");
    assert.ok(row,query);
    if(query.includes("28")) assert.equal(row.match,"clarify",query);
  }
  for(const query of ["give me free English courses in Vilnius","I am 28 and want free English classes",
    "Please give me free English classes","Мне 28, хочу бесплатные курсы английского",
    "I'm 28, find free English classes","I am 28 years old and want free English classes"])
    assert.ok(find(query).some(o=>o.id==="usa-learns-free-english-courses"),query);
  assert.ok(!searchOpportunities(catalog.opportunities,"I am 35, find volunteering in Europe").results.some(o=>o.id==="esc-volunteering"));
});
