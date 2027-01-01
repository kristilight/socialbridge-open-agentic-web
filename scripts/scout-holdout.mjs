import assert from "node:assert/strict";
import {searchOpportunities} from "../src/lib/opportunity-search.mjs";
import catalog from "../data/verified-opportunities.json" with {type:"json"};
import prior from "./search-stress.json" with {type:"json"};
import more from "./qwen-search.json" with {type:"json"};
const cases=[
 ["My Europass profile","europass-profile"],
 ["Профиль Europass онлайн","europass-profile"],
 ["Erasmus internship abroad","erasmus-traineeship"],
 ["Стажировка Erasmus за рубежом","erasmus-traineeship"],
 ["Darmowe kursy angielskiego online","british-council-free-english"],
 ["Cours gratuits anglais en ligne","british-council-free-english"],
 ["Kostenlose Rechtshilfe Vilnius","vilnius-primary-legal-aid"],
 ["Ayuda jurídica gratis Vilnius","vilnius-primary-legal-aid"],
 ["Consulenza legale gratuita Vilnius","vilnius-primary-legal-aid"],
 ["Ajutor psihologic Vilnius","micenter-psychology"],
 ["Психологічна допомога Вільнюс","micenter-psychology"],
 ["Teisinė pagalba Vilniuje","vilnius-primary-legal-aid"],
 ["Europasss CV","europass-profile"],
 ["English courses without English language classes",null],
 ["Europass CV underwater welding",null],
 ["Курс японского в Токио для пилотов",null]
];
let hits=0,unexpected=0;
for(const [query,target] of cases){
 assert.ok(![...prior,...more].some(c=>c.query.toLowerCase()===query.toLowerCase()),query);
 const {results}=searchOpportunities(catalog.opportunities,query,"all","Vilnius",/[ыэё]/i.test(query)?"ru":"en");
 const rank=results.findIndex(r=>r.id===target)+1;
 const ok=target?rank>0&&rank<=3:!results.length;
 if(!ok){console.log(query,results.slice(0,3).map(r=>r.id));if(!target)unexpected++;}
 else hits++;
}
console.log({hits,total:cases.length,unexpected});
process.exitCode=Number(hits!==cases.length);
