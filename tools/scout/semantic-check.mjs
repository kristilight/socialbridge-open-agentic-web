import {openStore} from "./store.mjs";
import {discover} from "./discovery.mjs";

const cases=[
  ["ru","Мне нужен совет юриста","vilnius-primary-legal-aid"],
  ["pl","Chcę wyprowadzać psy ze schroniska","lese-walks"],
  ["de","Ich möchte meinen Lebenslauf erstellen","europass-profile"],
  ["lt","Man reikia psichologo pagalbos","micenter-psychology"],
  ["fr","Je voudrais faire un stage à l’étranger","erasmus-traineeship"],
  ["es","Quiero aprender a protegerme en internet","openlearn-digital-safety"],
  ["uk","Як керувати особистими фінансами","openlearn-money"],
  ["en","I need counselling for my family","vilnius-kopa-family-support"],
  // Additional cases recorded after fixing the ranking weights.
  ["ru","Как оформить социальные пособия?","vilnius-social-welfare-guidance"],
  ["pl","Chciałabym rozmawiać po litewsku w klubie","ivaigo-lithuanian-club"],
  ["de","Wohnungssuche für neu zugewanderte Menschen","caritas-integration"],
  ["lt","Kur galiu išmokti naudotis kompiuteriu?","vcb-digital-skills"],
  ["fr","Je cherche un pass pour voyager en train","discovereu-spring-2027"],
  ["es","Necesito orientación profesional a distancia","kursuok-career-compass"],
  ["uk","Я хочу вчитися за обміном за кордоном","erasmus-study"],
  ["en","I would like to look after cats at an animal rescue","tautmile-care"]
];
const db=await openStore();
try{
  let hits=0,first=0;
  for(const [lang,query,id] of cases){
    const {mode,results}=await discover(db,query);
    const top=results.slice(0,3).map(r=>r.id);
    console.log(lang,mode,id,top.join(","));
    if(mode==="hybrid"&&top.includes(id)) hits++;
    if(mode==="hybrid"&&top[0]===id) first++;
  }
  console.log("Hit@1",first,"/",cases.length);
  console.log("Hit@3",hits,"/",cases.length);
  if(hits!==cases.length)process.exitCode=1;
}finally{await db.close();}
