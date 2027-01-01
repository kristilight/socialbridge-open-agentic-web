import assert from "node:assert/strict";
import {searchOpportunities} from "../src/lib/opportunity-search.mjs";
import catalog from "../data/verified-opportunities.json" with {type:"json"};
import stress from "./search-stress.json" with {type:"json"};
import natural from "./qwen-search.json" with {type:"json"};

// Three requests per topic, independently phrased in ten languages.
const languages=["en","ru","lt","de","fr","pl","es","it","ro","uk"];
const rows=[
 ["europass-profile","Europass","CV|резюме|gyvenimo aprašymas|Lebenslauf|mon CV|moje CV|currículum|il mio CV|CV personal|моє резюме","profile|профиль|profilis|Profil|mon profil|mój profil|perfil|profilo|profil personal|профіль","online CV|резюме онлайн|CV internetu|Online Lebenslauf|CV en ligne|CV online|currículum en línea|CV in rete|CV pe internet|онлайн резюме"],
 ["erasmus-traineeship","Erasmus","internship|стажировка|praktika|Praktikum|stage|staż|prácticas|tirocinio|stagiu|стажування","traineeship abroad|практика за рубежом|praktika užsienyje|Auslandspraktikum|stage à l’étranger|staż za granicą|prácticas en el extranjero|tirocinio all’estero|stagiu în străinătate|стажування за кордоном","funded internship|финансируемая стажировка|finansuojama praktika|gefördertes Praktikum|stage financé|dofinansowany staż|prácticas financiadas|tirocinio finanziato|stagiu finanțat|фінансоване стажування"],
 ["erasmus-mundus","Erasmus Mundus","masters|магистратура|magistrantūra|Master|programme de master|studia magisterskie|máster|corso master|masterat|магістратура","scholarships|стипендии|stipendijos|Stipendien|bourses|stypendia|becas|borse di studio|burse|стипендії","joint degree|совместный диплом|jungtinis laipsnis|gemeinsamer Abschluss|diplôme conjoint|wspólny dyplom|título conjunto|titolo congiunto|diplomă comună|спільний диплом"],
 ["lese-walks","Lese","dogs|собаки|šunys|Hunde|chiens|psy|perros|cani|câini|догляд за собаками","dog walking|выгул собак|šunų vedžiojimas|Hunde ausführen|promener les chiens|wyprowadzanie psów|pasear perros|portare a spasso i cani|plimbat câini|вигул собак","volunteering in Vilnius|волонтёрство в Вильнюсе|savanorystė Vilniuje|Ehrenamt in Vilnius|bénévolat à Vilnius|wolontariat w Wilnie|voluntariado en Vilnius|volontariato a Vilnius|voluntariat Vilnius|волонтерство у Вільнюсі"],
 ["openlearn-money","OpenLearn","budgeting|бюджет|biudžetas|Haushaltsbudget|budget|budżet|presupuesto|bilancio|buget|мій бюджет","personal finance|личные финансы|asmeniniai finansai|private Finanzen|finances personnelles|finanse osobiste|finanzas personales|finanze personali|finanțe personale|особисті фінанси","money management|управление деньгами|pinigų valdymas|Geld verwalten|gérer son argent|zarządzanie pieniędzmi|gestión del dinero|gestione del denaro|gestionarea banilor|управління грошима"],
 ["openlearn-digital-safety","","online safety|безопасность онлайн|saugumas internete|Internetsicherheit|sécurité en ligne|bezpieczeństwo online|seguridad en línea|sicurezza online|siguranță online|безпека онлайн","digital safety courses|курсы цифровой безопасности|skaitmeninio saugumo kursai|Kurse für Internetsicherheit|cours de sécurité numérique|kursy bezpieczeństwa cyfrowego|cursos de seguridad digital|corsi di sicurezza digitale|cursuri de siguranță digitală|курси цифрової безпеки","OpenLearn internet safety|OpenLearn интернет-безопасность|OpenLearn interneto saugumas|OpenLearn Netzsicherheit|OpenLearn sécurité internet|OpenLearn bezpieczeństwo w sieci|OpenLearn seguridad en internet|OpenLearn sicurezza in rete|OpenLearn siguranța pe internet|OpenLearn інтернет-безпека"],
 ["micenter-psychology","","psychological help|психологическая помощь|psichologinė pagalba|psychologische Hilfe|aide psychologique|pomoc psychologiczna|ayuda psicológica|assistenza psicologica|ajutor psihologic|психологічна допомога","psychologist Vilnius|психолог Вильнюс|psichologas Vilniuje|Psychologe Vilnius|psychologue Vilnius|psycholog Wilno|psicólogo Vilnius|psicologo Vilnius|psiholog Vilnius|психолог Вільнюс","MiCenter counselling|MiCenter психолог|MiCenter psichologas|MiCenter Psychologe|MiCenter psychologie|MiCenter psychologia|MiCenter psicología|MiCenter psicologia|MiCenter psihologie|MiCenter психолог Вільнюс"],
 ["vilnius-primary-legal-aid","","legal aid|юридическая помощь|teisinė pagalba|Rechtshilfe|aide juridique|pomoc prawna|ayuda jurídica|assistenza legale|ajutor juridic|правова допомога","legal consultation Vilnius|консультация юриста Вильнюс|teisinė konsultacija Vilniuje|Rechtsberatung Vilnius|conseil juridique Vilnius|porada prawna Wilno|consulta jurídica Vilnius|consulenza legale Vilnius|consiliere juridică Vilnius|юридична консультація Вільнюс","free legal advice|бесплатная юридическая консультация|nemokama teisinė konsultacija|kostenlose Rechtsberatung|conseil juridique gratuit|bezpłatna porada prawna|consulta jurídica gratuita|consulenza legale gratuita|consiliere juridică gratuită|безкоштовна юридична консультація"],
 ["british-council-free-english","British Council","English|английский|anglų|Englisch|anglais|angielski|inglés|inglese|engleză|англійська","free English|бесплатный английский|nemokama anglų|kostenlos Englisch|anglais gratuit|angielski gratis|inglés gratis|inglese gratis|engleză gratis|безкоштовна англійська","English online|английский онлайн|anglų internetu|Englisch online|anglais en ligne|angielski online|inglés en línea|inglese online|engleză online|англійська онлайн"],
 ["esc-volunteering","ESC","volunteering|волонтёрство|savanorystė|Freiwilligenarbeit|bénévolat|wolontariat|voluntariado|volontariato|voluntariat|волонтерство","volunteering abroad|волонтёрство за рубежом|savanorystė užsienyje|Ehrenamt im Ausland|bénévolat à l’étranger|wolontariat za granicą|voluntariado en el extranjero|volontariato all’estero|voluntariat în străinătate|волонтерство за кордоном","Europe|Европа|Europa|in Europa|en Europe|w Europie|en Europa|volontariato in Europa|voluntariat în Europa|Європа"]
];
const cases=[...stress.map(x=>({...x,language:x.id.slice(0,2).toLowerCase(),ids:Object.keys(x.targets)})),...natural.map(x=>({...x,ids:x.target?[x.target]:[]}))];
for(const [target,brand,...groups] of rows)for(const group of groups){
 const phrases=group.split("|");
 assert.equal(phrases.length,languages.length);
 languages.forEach((language,i)=>cases.push({language,ids:[target],query:(brand+" "+phrases[i]).trim()}));
}
const seen=new Set(), totals={};
let failures=0;
for(const {query,ids,language,targets} of cases){
 const key=query.toLowerCase().trim();
 if(seen.has(key))console.log("Duplicate",query);
 seen.add(key);
 const {results}=searchOpportunities(catalog.opportunities,query,"all","Vilnius",language==="ru"?"ru":"en");
 const top=results.slice(0,3);
 const ok=ids.length?ids.every(id=>top.some(r=>r.id===id&&(!targets||r.match===targets[id]))):!results.length;
 const stat=totals[language]??={passed:0,total:0};
 stat.total++;
 if(ok)stat.passed++;
 else {failures++;console.log(query,"=>",ids.join(","),"got",top.map(r=>r.id).join(","));}
}
console.log(totals, "Failures",failures);
assert.equal(seen.size,500);
assert.equal(failures,0);
