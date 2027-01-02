import {catalogArea,resolveLocation} from "./geography.mjs";
import {freshness, deadlineMs} from "./freshness.mjs";
// Match only published facets. A page mentioning English as an instruction
// language, or "no fee stated", is not evidence of free English tuition.
const patterns = {
  dogCare: /^dogcare$/,
  employmentProgram: /^employmentprogram$/,
  employer: /^employerlinked$/,
  education: /^education$/,
  intakeOpen: /^openintake$/,
  discovery: /^discovery$/,
  intakeQuestion: /^intakequestion$/,
  europeTravel: /^europetravel$/,
  adult: /^(adults?$|взросл)/,
  english: /^(engl(?:ish|sh|ihs)$|англ|anglu$)/,
  lithuanian: /^(lithuanian$|литов|lietuviu$)/,
  legal: /^(legal$|юридич|правов)/,
  budgeting: /^(budgeting$|бюджет|moneycourse$)/,
  digitalSafety: /^digitalsafety$/,
  digitalSkills: /^digitalskills$/,
  languageStudy: /^(language(s)?$|язык)/,
  jobTraining: /^jobtraining$/,
  studentFunding: /^studentfunding$/,
  mobility: /^(mobility|international|abroad|международ|мобильност|tarptautin)/,
  retraining: /^(reskill|retrain|переподготов|переквалиф|perkvalifikav)/,
  psychology: /^(psycholog|психолог)/,
  funded: /^(funded|финансируем|субсидир)/,
  evening: /^(evening|вечер|vakare$)/,
  flexible: /^flexible$/,
  upcoming: /^(upcoming|future$|soon|скоро|откроют|предстоящ|будущ|busim)/,
  alternative: /^(alternative|альтернатив|отказал|rejected|alternatyv)/,
  excludeOnline: /^excludeonline$/,
  excludeOnsite: /^excludeonsite$/,
  exclusive: /^(only$|только$)/,
  practice: /^(club|speak|spoken|conversation|practi[cs]|meetup|клуб|разговор|поговор|практик|потрениров|общени)/,
  course: /^(tuition$|course|class(es)?$|lesson|курс|урок|kursai)/,
  learning: /^(learn|stud|training|language|resources?$|заняти|занима|обуч|язык|изуч|выуч|учить|ресурс\p{L}*|материал\p{L}*)/u,
  beginner: /^(begin|a1$|начина|нул)/,
  social: /^(social$|социал)/,
  support: /^(help$|support|welfare|aid$|assistance|consult|социал|помощ|поддерж|консульта)/,
  benefits: /^(benefit|пособ|выплат)/,
  integration: /^(integrat|интеграц)/,
  career: /^(career|job|employment|карьер|работ|трудоустрой|karjer|idarbinim)/,
  family: /^(family|parent|семь|семей|родител)/,
  volunteer: /^(volunteer|волонтер|доброволь|savanor)/,
  free: /^(free$|бесплат|безвозмезд|nemokam)/,
  online: /^(online$|remote|онлайн|удален|дистанц|nuotolin)/,
  onsite: /^(onsite$|offline$|local$|очн|офф?лайн|лично$)/,
  self: /^(self$|самостоят)/,
  vilnius: /^(vilnius$|vilniuje$|вильнюс)/,
  lithuania: /^(lithuania|lietuva|lietuvoje|литв[аеыу])$/,
  foreigners: /^(foreigners?$|migrants?$|иностран|мигрант|uzsieniec)/,
  deliveryenglish: /^deliveryenglish$/,
  deliveryrussian: /^deliveryrussian$/,
  deliverylithuanian: /^deliverylithuanian$/,
  noUzt: /^nouzt$/,
  noRegistration: /^noregistration$/,
};
const ignored = /^(a|am|an|and|at|for|i|in|look|looking|me|near|of|options|opportunit(?:y|ies)|the|to|with|find|please|want|need|paced|can|where|how|could|you|get|like|would|do|is|there|any|по|я|для|с|и|в|во|на|мне|хочу|хотел[аи]?|бы|стать|найди(те)?|найти|ищу|где|есть|можно|могу|ли|подскажите|пожалуйста|получить|возможност\p{L}*|нужн\p{L}*)$/u;
const normalize = s => String(s ?? "").toLowerCase().replaceAll("ё", "е")
  .normalize("NFD").replace(/и\u0306/g, "й").replace(/\p{M}/gu, "").trim();

// Only repair a missing letter or a transposition in a known search word.
// Never approximate negations, numbers, short acronyms or arbitrary proper names.
const vocabulary = new Set((
  "dogs собак budgeting бюджета traineeship стажировка поддержка safety безопасность english lithuanian british volunteer volunteers volunteering psychology psychological " +
  "family conversation courses course online offline legal consultation retraining benefits " +
  "career integration support municipal registration europass discovereu learning training " +
  "английский английского английскому английском литовский литовского литовскому литовском " +
  "бесплатно бесплатный бесплатная бесплатные волонтер волонтерство " +
  "психолог психологическая психологическую юридическая юридическую юридический " +
  "разговорный разговорная онлайн офлайн дистанционно пособия переподготовка консультация консультации"
).split(" "));
const repairs = new Map();
for (const word of vocabulary) {
  for (let i=0; i<word.length; i++) {
    const prefix=word.slice(0,i);
    // A one-letter deletion in a short word can be another word (course → curse).
    const forms=word.length>=7 || ["онлайн","офлайн"].includes(word) ? [prefix+word.slice(i+1)] : [];
    if(word.length>=7)forms.push(prefix+word[i]+word.slice(i));
    if(i+1<word.length) forms.push(prefix+word[i+1]+word[i]+word.slice(i+2));
    for (const form of forms) {
      if (form.length<4 || vocabulary.has(form) || patterns.lithuania.test(form)) continue;
      repairs.set(form, repairs.has(form) && repairs.get(form)!==word ? null : word);
    }
  }
}

// A preference applies only to the immediately following condition.
// In particular it cannot weaken a registration exclusion or a later "only".
const preferenceTags = new Set(["online","onsite","free","evening","deliveryenglish","deliveryrussian","deliverylithuanian"]);
const preferenceMarker = /^(prefer|preferably|ideally|желательно|предпочтительно|pageidautina)$/;
function parseClause(clause) {
  const tokens = clause.match(/[\p{L}\d]+/gu) || [];
  const wants = new Set();
  const keywords = [];
  const preferred = new Set();
  for (const [index, word] of tokens.entries()) {
    if (word === "studymaterials") {
      wants.add("learning");
      wants.add("materials");
      continue;
    }
    if (preferenceMarker.test(word)) continue;
    if (ignored.test(word) || /^(kalbos|какие|новые|программ[ыеу]|пройти|профессиональн\p{L}*|vocational|program(?:me)?s?|new)$/u.test(word)) continue;
    const tag = Object.keys(patterns).find(key => patterns[key].test(word));
    if (preferenceTags.has(tag) && preferenceMarker.test(tokens[index-1])
        && !patterns.exclusive.test(tokens[index+1])) preferred.add(tag);
    else if (tag) wants.add(tag);
    else keywords.push(word === "redcross" ? "red cross" : word === "ihvprovider" ? "international house" : word);
  }
  const has = (...tags) => tags.some(tag => wants.has(tag));
  const subjects = ["english", "lithuanian"].filter(key => wants.has(key));
  const topics = [];
  if (subjects.length || has("practice", "course", "learning", "languageStudy", "education", "beginner", "self", "retraining", "budgeting", "digitalSafety", "digitalSkills")) topics.push("course");
  if (has("social", "support", "integration", "benefits", "career", "employmentProgram", "family", "psychology", "legal")) topics.push("support");
  if (has("volunteer")) topics.push("volunteer");
  return { has, subjects, topics, keywords, required:[...wants], preferences:[...preferred].filter(tag=>!wants.has(tag)) };
}

// Translate only known search terms. Unknown conditions stay in the query.
const aliases = new Map();
for (const [replacement, terms] of Object.entries({
  free: "kostenlos kostenlose kostenlosen kostenloser gratis gratuit gratuits gratuite gratuites gratuito gratuitos gratuita gratuitas bezpłatne darmowe безкоштовні безкоштовно безоплатні gratuiti gratuite",
  "english courses": "englischkurs englischkurse englischkursen",
  courses: "kurs kurse kursen cours kursy cursos corso corsi курси курсів cursuri",
  studymaterials: "materials materiały materialy ressources ressource materialien materiales materiali матеріали материалы материалов",
  english: "englisch anglais ingles angielski angielskiego inglese англійської англійська engleza",
  lithuanian: "litauisch lituanien lituano litewskiego литовської",
  "lithuanian courses": "litauischkurs litauischkurse",
  evening: "abends soir sera wieczorem ввечері",
  onsite: "präsenzunterricht stacjonarne очні presenciales",
  volunteer: "ehrenamt freiwilligenarbeit bénévolat wolontariat voluntariado volontariato волонтерство voluntariat",
  retraining: "umschulung reconversion przekwalifikowanie перекваліфікація riqualificazione",
  funded: "gefördert geförderte financée financé finanziata dofinansowane фінансована",
  support: "hilfe aide pomoc ayuda assistenza допомога ajutor",
  family: "familie famille rodziny familia famiglia",
  only: "nur uniquement solo tylko лише doar",
  vilnius: "wilno wilnie вільнюс вільнюсі",
})) {
  for (const word of terms.split(" ")) aliases.set(normalize(word), replacement);
}

// Match complete lexical units, longest first, without discarding unknown filters.
const phrases=new Map();
for(const [term,variants] of Object.entries({
  "european solidarity corps":"esc",
  europe:"европа|европе|європа|europa|in europa|en europa|en europe|w europie",
  abroad:"im ausland|uzsienyje|a l’etranger|a l'etranger|za granica|en el extranjero|all’estero|all'estero|in strainatate|за кордоном|за рубежом",
  "traineeship abroad":"auslandspraktikum",
  traineeship:"internship|internships|praktika|praktikum|stage|staz|practicas|tirocinio|stagiu|стажування",
  funded:"finansuojama|gefordertes|dofinansowany|financiadas|finanziato|finantat|фінансоване",
  studentfunding:"scholarships|scholarship|стипендии|stipendijos|stipendien|bourses|stypendia|becas|borse di studio|burse|стипендії",
  masters:"magistrantura|programme de master|studia magisterskie|masterat|магістратура",
  joint:"совместный диплом|jungtinis laipsnis|gemeinsamer abschluss|diplome conjoint|wspolny dyplom|titulo conjunto|titolo congiunto|diploma comuna|спільний диплом",
  profile:"профиль|профіль|profilis|mon profil|moj profil|perfil|profilo|profil personal",
  cv:"gyvenimo aprasymas|lebenslauf|mon cv|moje cv|curriculum|il mio cv|cv personal|моє резюме",
  online:"internetu|in rete|pe internet",
  dog:"dogs|собаки|sunys|hunde|chiens|psy|perros|cani|caini",
  "dog walking":"sunu vedziojimas|hunde ausfuhren|promener les chiens|wyprowadzanie psow|pasear perros|portare a spasso i cani|plimbat caini|вигул собак",
  "dog dogcare":"догляд за собаками|dog care",
  budgeting:"biudzetas|haushaltsbudget|budget|budzet|presupuesto|bilancio|buget|мій бюджет|personal finance|личные финансы|asmeniniai finansai|private finanzen|finances personnelles|finanse osobiste|finanzas personales|finanze personali|finante personale|особисті фінанси|money management|управление деньгами|pinigu valdymas|geld verwalten|gerer son argent|zarzadzanie pieniedzmi|gestion del dinero|gestione del denaro|gestionarea banilor|управління грошима",
  digitalsafety:"безопасность онлайн|saugumas internete|internetsicherheit|securite en ligne|bezpieczenstwo online|seguridad en linea|sicurezza online|siguranta online|безпека онлайн|skaitmeninio saugumo|securite numerique|bezpieczenstwa cyfrowego|seguridad digital|sicurezza digitale|siguranta digitala|цифровоі безпеки|интернет-безопасность|interneto saugumas|netzsicherheit|securite internet|bezpieczenstwo w sieci|seguridad en internet|sicurezza in rete|siguranta pe internet|інтернет-безпека",
  courses:"kurse fur|cours de|cursos de|corsi di|cursuri de",
  psychological:"psichologine|psichologas|psicologica|psicologo|psicologia|psiholog|psihologie|psihologic",
  legal:"teisine|rechtshilfe|rechtsberatung|juridique|prawna|juridica|legale|juridic|juridica|юридична",
  consultation:"konsultacija|conseil|porada|consulta|consulenza|consiliere|консультація",
  free:"безкоштовна|bezpłatna"
}))for(const variant of variants.split("|"))phrases.set(normalize(variant),term);
const phrasePattern=new RegExp("(?<![\\p{L}\\d])(?:"+[...phrases.keys()].sort((a,b)=>b.length-a.length).join("|")+")(?![\\p{L}\\d])","gu");
function internationalTerms(query) {
  return normalize(query).replace(phrasePattern,key=>phrases.get(key))
    .replace(/\b(?:ich suche|je cherche|szukam|busco|cerco|caut)\s+/g,"")
    .replace(/(?<!\p{L})шукаю\s+/gu,"")
    .replace(/\b(?:d['’ ]|de |di )(?=anglais\b|ingles\b|inglese\b|engleza\b|lituanien\b|lituano\b)/g,"")
    .replace(/\b(?:en ligne|en linea)\b/g,"online")
    .replace(/\b(?:w wilnie|a vilnius|en vilnius)\b/g,"vilnius")
    .replace(/(?<!\p{L})(?:у|в) вільнюсі(?!\p{L})/gu,"vilnius")
    .replace(/(?<!\p{L})(англійськоі|литовськоі) мови(?!\p{L})/gu,"$1")
    .replace(/[\p{L}\d]+/gu, word => aliases.get(word) ?? word);
}

function parse(query) {
  const text = internationalTerms(query)
    .replace(/\s+/g," ")
    .replace(/\bdigital (?:skills|literacy)\b|\bcomputer (?=classes|courses|training)|цифров\p{L}* (?:навык|грамотност)\p{L}*|компьютерн\p{L}* (?=курс|заняти)|\b(?:skaitmeninio|informacinio) rastingumo\b/gu,"digitalskills ")
    .replace(/\b(?:job(?:[ -]search)?|employment) training\b|\b(?:training|courses?)(?: program(?:me)?s?)? for employment\b|(?:обучени|курс)\p{L}* для трудоустройства|обучение поиску работы|\bmokymai idarbinimui\b/gu,"retraining jobtraining")
    .replace(/\buzimtumo tarnyb(?:a|oje|os)\b/g,"uzt")
    .replace(/\bbe (?:privalomos )?registracijos uzt\b|\bbe (?:privalomos )?uzt registracijos\b/g,"nouzt")
    .replace(/\b(without|no) (?:mandatory|required|compulsory) /g,"$1 ")
    .replace(/без обязательн\p{L}* /gu,"без ")
    .replace(/\bemployer[- ]linked\b|\bwith (?:an )?employer\b|с работодателем|\bsu darbdaviu\b/g,"employerlinked")
    .replace(/\b(?:vocational|professional) training\b|профессиональн\p{L}* обучени\p{L}*|\bprofesinis mokymas\b/gu,"retraining")
    .replace(/\b(?:professional|vocational|profesinis) (?=retraining|perkvalifikav)/g,"")
    .replace(/\b(?:employment|job) (?:program(?:me)?s?|schemes?|opportunities)\b|(?:программ\p{L}*|возможности) (?:для |по )?трудоустройств\p{L}*|\bidarbinimo programos\b/gu,"employmentprogram")
    .replace(/с покрытием расходов|\bsu finansavimu\b/g,"funded")
    .replace(/образовательн\p{L}*|\bsvietimo\b/gu,"education")
    .replace(/\bprogramos\b/g,"programs")
    .replace(/\bmokymai\b|\bmokymasis\b/g,"learning")
    .replace(/\bpagalba\b/g,"help")
    .replace(/\bpokalbiu klubas\b/g,"club")
    .replace(/\b(rusu|anglu|lietuviu) kalba\b/g,(_,lang)=>({rusu:"deliveryrussian",anglu:"deliveryenglish",lietuviu:"deliverylithuanian"})[lang])
    .replace(/\b(?:open (?:enrollment|intake|registration)|accepting applications|enrollment open)\b|открыт\p{L}* набор\p{L}*|идет набор/gu,"openintake")
    .replace(/\b(upcoming|future) intakes?\b|(предстоящ\p{L}*|будущ\p{L}*) набор\p{L}*/gu,"upcoming")
    .replace(/\bhidden opportunities(?: i never knew about)?\b|возможности о которых я не знал[а]?|\bnezinomos galimybes\b/g,"discovery")
    .replace(/\bif i am not eligible to take\b|при несоответствии условиям|\bjei neatitinku reikalavimu kursams\b/g,"")
    .replace(/[\p{L}\d]+/gu, word => repairs.get(word) ?? word)
    .replace(/\b(?:personal (?:budgeting|finance)|budgeting)\b|(?:личн\p{L}* )?бюджет\p{L}*/gu,"moneycourse")
    .replace(/безопасност\p{L}* в интернет\p{L}*/gu,"digitalsafety")
    .replace(/\b(?:walk(?:ing)? dogs?|dogs? walking)\b|(?:выгул|выгулива\p{L}*) собак\p{L}*/gu,"dog walking")
    .replace(/\bcats\b|кошк\p{L}*/gu,"cat")
    .replace(/помогать (?=cat|dog)/gu,"volunteer ")
    .replace(/приют\p{L}*/gu,"shelter")
    .replace(/\binternational house\b/g,"ihvprovider")
    .replace(/резюме/gu,"cv")
    .replace(/жиль[еям]\p{L}*/gu,"housing")
    .replace(/приезж\p{L}*/gu,"newcomers")
    .replace(/стажиров\p{L}*/gu,"traineeship")
    .replace(/\boverseas\b|за границ\p{L}*/gu,"abroad")
    .replace(/проездн\p{L}*/gu,"pass")
    .replace(/весн(?:а|ой|у)(?!\p{L})/gu,"spring")
    .replace(/ваучер\p{L}*/gu,"voucher")
    .replace(/библиотек\p{L}*/gu,"library")
    .replace(/\bstructured (?=(?:english |lithuanian )?courses?\b)/g,"")
    .replace(/структурированн\p{L}* (?=курс)/gu,"")
    .replace(/\b(english|lithuanian) speaking club\b/g,"$1 conversation club")
    .replace(/\bwhen is the next\b/g,"next")
    .replace(/\bnext ([\p{L}\d]+) intake\b/gu,"$1 intakequestion")
    .replace(/\bwithout employment registration\b/g, "nouzt")
    .replace(/(?<!\p{L})(?:когда\s+)?следующ(?:ий|его)\s+набор(?:а)?(?!\p{L})|\b(?:when is the )?next intake\b/gu, "intakequestion")
    .replace(/(?<!\p{L})и какие условия\s*\??$/u, " ")
    .replace(/\btravel in europe\b|поездк\p{L}* по европе/gu, "europetravel travel")
    .replace(/(?<!\p{L})(?:от\s+)?муниципал(?:ьн\p{L}*|итет\p{L}*)(?!\p{L})/gu, "municipal")
    .replace(/\b(?:what|which programmes?) opens? soon\b/g, "upcoming")
    .replace(/\b(?:online|digital|internet) safety\b|цифров\p{L}* безопасност\p{L}*/gu, "digitalsafety")
    .replace(/\bfinancial literacy\b|финансов\p{L}* грамотност\p{L}*/gu, "moneycourse")
    .replace(/\b(?:grants?|funding|scholarships?) for students\b|(?:грант\p{L}*|стипенди\p{L}*) для студент\p{L}*/gu, "studentfunding")
    .replace(/\buzimtumo tarnyba\b|\bthe employment service\b/g, "uzt")
    .replace(/\bnot registered (?:with|at) (?:the )?employment service\b/g, "nouzt")
    .replace(/не состою на учете в (?:uzt|службе занятости)/g, "nouzt")
    .replace(/не зарегистрирован[аы]? (?:в|на) uzt|(?:not|isn't) registered (?:with|at) uzt/g, "nouzt")
    .replace(/вечером или онлайн|онлайн или вечером|\bevenings? or online\b|\bonline or evenings?\b/g, "flexible")
    .replace(/\b(?:face[- ]to[- ]face|on[- ]site)\b/g,"onsite")
    .replace(/(?<!\p{L})(?:вживую|в классе)(?!\p{L})/gu,"очно")
    .replace(/\bbez zajec online\b/g,"excludeonline")
    .replace(/(?<!\p{L})(?:не онлайн|без онлайна?|(?:not|no|without|nicht|pas|bez|sin|senza|nie) (?:online|remote|virtual)|не дистанционно)(?!\p{L})/gu, "excludeonline")
    .replace(/не хочу (?:учиться )?онлайн|\bexclude online\b/g, "excludeonline")
    .replace(/(?<!\p{L})(?:не очно|без очных занятий|(?:not|no|without|nicht|pas|bez|sin|senza|nie) (?:in[- ]person|onsite|offline))(?!\p{L})/gu, "excludeonsite")
    .replace(/для работы|\bfor work\b/g, " ")
    .replace(/\bi['’](m|d)\b/g, "i")
    .replace(/\b(live|living|based) in\b|(?<!\p{L})(живу|проживаю|живем) в(?!\p{L})/gu, " ")
    .replace(/\bhelp me (find|locate)\b/g, "find")
    .replace(/\bin[\s-]+person\b/g, "onsite")
    .replace(/\b(no cost|without charge)\b/g, "free")
    // Delivery language is a separate constraint from the language studied.
    .replace(/\b(?:in|taught in|delivered in)\s+(english|russian|lithuanian)\b|\b(english|russian|lithuanian)[\s-]+speaking\b/g, (_, first, second) => "delivery" + (first || second))
    .replace(/(?<!\p{L})на\s+английском(?:\s+языке)?(?!\p{L})/gu, "deliveryenglish")
    .replace(/(?<!\p{L})на\s+русском(?:\s+языке)?(?!\p{L})/gu, "deliveryrussian")
    .replace(/(?<!\p{L})на\s+литовском(?:\s+языке)?(?!\p{L})/gu, "deliverylithuanian")
    .replace(/\bforeign\s+(?:nationals?|residents?)\b/g, "foreigners")
    .replace(/\b(?:without|no)\s+(?:(?:registration|registering)\s+(?:with|at|in)\s+)?(?:uzt|employment service)(?:\s+registration)?\b/g, "nouzt")
    .replace(/(?<!\p{L})без\s+(?:регистраци\p{L}*\s+(?:(?:в|на)\s+)?)?(?:uzt|служб\p{L}*\s+занятости)(?:\s+регистраци\p{L}*)?/gu, "nouzt")
    .replace(/\b(?:without|no)\s+(?:(?:an?)\s+)?(?:registration|registering|account)\b/g, "noregistration")
    .replace(/(?<!\p{L})без\s+(?:регистраци\p{L}*|аккаунт\p{L}*)(?!\p{L})/gu, "noregistration")
    .replace(/\b(lithuanian\s+)?red\s+cross\b|(?<!\p{L})(литовск\p{L}*\s+)?красн\p{L}*\s+крест\p{L}*/gu, "redcross");
  const intent = parseClause(text);
  // Keep the city and provider global, but bind price and format to each
  // request when the visitor joins separate needs with "and" or "и".
  const clauses = text.split(/(?<!\p{L})(?:and|и)(?!\p{L})|[,;]/u).map(parseClause);
  const themes = ["budgeting","digitalSafety","legal","family","psychology","benefits","career","integration"];
  const separateSubjects = clauses.length > 1 && clauses.every(c=>themes.some(t=>c.has(t))) &&
    themes.filter(t=>intent.has(t)).length > 1;
  const separateProviders = intent.topics.length > 1 && clauses.every(c=>
    c.topics.length===1 && c.keywords.some(k=>k==="municipal" || k==="red cross"));
  function forOffer(f) {
    if (separateSubjects) {
      const related=clauses.filter(c=>themes.some(t=>c.has(t) && (t===f.theme || t===f.kind)));
      if (!related.length) return null;
      return (...tags)=>related.some(c=>c.has(...tags));
    }
    return forTopic(f.topic);
  }
  function keywordsFor(topic) {
    if (!separateProviders) return intent.keywords;
    return clauses.flatMap(c=>c.keywords.filter(k=>c.topics.includes(topic) || !["red cross","municipal"].includes(k)));
  }
  function forTopic(topic) {
    if(intent.topics.length < 2) return intent.has;
    const related = clauses.filter(c => !c.topics.length || c.topics.includes(topic));
    return related.length ? (...tags) => related.some(c => c.has(...tags)) : intent.has;
  }
  function preferencesFor(topic) {
    if (intent.topics.length < 2) return intent.preferences;
    return [...new Set(clauses.filter(c=>!c.topics.length || c.topics.includes(topic)).flatMap(c=>c.preferences))];
  }
  return { ...intent, forOffer, keywordsFor, preferencesFor };
}

export function parseOpportunityQuery(query) {
  const {required, preferences, subjects, topics, keywords} = parse(query);
  return {required, preferences, subjects, topics, keywords};
}

function preferenceMet(f, tag) {
  if (tag === "free") return f.freePublished === true;
  if (tag === "evening") return f.eveningPublished === true;
  if (tag.startsWith("delivery")) return f.deliveryScope === "confirmed" && f.deliveryLanguages?.includes(tag.slice(8));
  return f.format === "both" || f.format === tag;
}

// Embeddings may broaden a topic, never an explicit cost, language or format.
export function semanticCandidates(offers,query,filter,city,language){
  const {required}=parseOpportunityQuery(query);
  const tags=required.filter(t=>["free","onsite","online","evening","deliveryenglish","deliverylithuanian","deliveryrussian"].includes(t));
  const excluded=required.includes("excludeOnline"),remote=required.includes("excludeOnsite");
  if((excluded&&remote)||(excluded&&tags.includes("online"))||(remote&&tags.includes("onsite")))return [];
  return searchOpportunities(offers,"",filter,city,language).results.filter(o=>
    o.enrollment!=="CLOSED" && o.match!=="alternative" &&
    (!excluded||preferenceMet(o.facets,"onsite")) && (!remote||preferenceMet(o.facets,"online")) &&
    tags.every(tag=>preferenceMet(o.facets,tag)));
}

export function matchesOpportunityCategory(offer, filter) {
  const key = filter === "learning" ? "course" : filter === "volunteering" ? "volunteer" : filter;
  return key === "all" || offer.facets?.topic === key;
}

const labels = {
  exact: ["Published details match", "Условия поиска совпадают"],
  clarify: ["Check with provider", "Нужно уточнить"],
  partial: ["Partial match", "Частичное совпадение"],
  alternative: ["Alternative", "Альтернатива"],
};

// Retry empty searches with synonyms. Preserve unknown words, location,
// negatives and provider names. Never promote a reformulation to an exact hit.
function relatedQuery(query) {
  let text = normalize(query)
    .replace(/по-английски/g, "english")
    .replace(/[\p{L}\d]+/gu, word => repairs.get(word) ?? word)
    .replace(/\bmaterials?\b/g, "resources")
    .replace(/новичк\p{L}*/gu, "beginner")
    .replace(/\b(?:chat|conversation) group\b|поболтать/gu, "club")
    .replace(/\bfamilies\b/g, "family")
    .replace(/\bsocial payments?\b/gu, "benefits")
    .replace(/разъяснени\p{L}*/gu, "consultation")
    .replace(/мэри\p{L}*/gu, "municipal")
    .replace(/\bwithout tuition fees\b/g, "free")
    .replace(/\bcity\b|от города/g, "municipal")
    .replace(/профориентаци\p{L}*/gu, "career")
    .replace(/\bservices?\b|услуг\p{L}*/gu, "support")
    .replace(/\badvice\b/g, "consultation")
    .replace(/\bpolishing\b|улучшить|\bfeedback\b/gu, "consultation")
    .replace(/помогите/g, "help")
    .replace(/\bgrants?\b|финансировани\p{L}*/gu, "funding")
    .replace(/конкурсн\p{L}*/gu, "competitive")
    .replace(/каритас/g, "caritas")
    .replace(/\brenting a flat\b|снять квартиру/g, "housing")
    .replace(/\bresume\b/g, "cv")
    .replace(/навык\p{L}*/gu, "skills")
    .replace(/юрист\p{L}*/gu, "legal")
    .replace(/\bwalk shelter dogs\b|\btake shelter dogs out for a stroll\b|гулять с собаками/gu, "dog walking shelter")
    .replace(/\bkittens?\b|котят\p{L}*|кошек/gu, "cat")
    .replace(/ухаживать за|кормить|\bfeed\b/g, "care")
    .replace(/первая часть/g, "1")
    .replace(/\b(?:manage )?household finances\b|семейн\p{L}* финанс\p{L}*/gu, "moneycourse")
    .replace(/\bstaying safe online\b/g, "digitalsafety")
    .replace(/европейском корпусе солидарности/g, "european solidarity corps")
    .replace(/командн\p{L}*/gu, "team")
    .replace(/\bwork placement\b/g, "traineeship")
    .replace(/практика за границей/g, "traineeship abroad")
    .replace(/\bsemester\b|семестр|обмену/g, "exchange")
    .replace(/за рубежом/g, "abroad")
    .replace(/эразмус/g, "erasmus").replace(/мундус/g, "mundus")
    .replace(/\bmaster['’]s\b|магистратур\p{L}*/gu, "masters")
    .replace(/совместн\p{L}*/gu, "joint")
    .replace(/\btrain ticket\b|билет на поезд/g, "rail")
    .replace(/\bafter work\b|после работы/g, "evening")
    .replace(/\bcounselling\b/g, "consultation")
    .replace(/для приезжих/g, "migrants")
    .replace(/безопасност\p{L}* в интернет\p{L}*/gu, "digitalsafety")
    .replace(/\bfor (?:a )?tenant\b|для арендатора/g, "")
    .replace(/\bfree of charge\b/g, "free")
    .replace(/\b(?:my|as|from|on|through|under|via|about|out|another country|guidance|talk|newly arrived|level|first|make|creation|part|placement|university|degree|price unknown is ok)\b/g, " ")
    .replace(/(?<!\p{L})(?:в группе|о|ведения|через|недавно прибывшего|при|из|от|уровня|поможет|создать|составить|первая|по выходным|для студента|в интернете|цена не важна)(?!\p{L})/gu, " ");
  if (/\bvolunteer|волонтер/.test(text)) {
    text = text.replace(/\bhelp newcomers\b|для помощи приезж\p{L}*/gu, "");
  }
  if (/\bcv\b|резюме/.test(text)) {
    text = text.replace(/\bnot a cv builder\b|а не конструктор/g, "");
  }
  if (/\bclub\b|клуб/.test(text)) {
    text = text.replace(/\bno formal courses\b|без формальных курсов/g, "");
  }
  if (/\bcats?\b|кошк/.test(text)) {
    text = text.replace(/\bno dog walking\b|без выгула собак/g, "");
  }
  return text;
}

export function searchOpportunities(offers, query, filter = "all", city = "Vilnius", language = "en", options = {}) {
  const agePhrase = /(?<!\p{L})(?:i am|i['’]m|мне)\s+(\d{1,3})(?:\s+(?:years? old|лет|год[а]?))?(?![\p{L}\d])/iu;
  query = String(query ?? "");
  const age = query.match(agePhrase);
  if (age) {
    options = {...options, statedAge:Number(age[1])};
    query = query.replace(agePhrase," ");
  }
  query = query.replace(/\bgive me\b/gi," ");
  const original = normalize(query);
  const direct = searchDirectory(offers, query, filter, city, language, "", options);
  if (direct.results.length || !query) return direct;
  const related = relatedQuery(query);
  if (!related.trim() || related === original) return direct;
  const intent = parse(related);
  if (!intent.topics.length && !intent.keywords.length) return direct;
  const fallback = searchDirectory(offers, related, filter, city, language, original, options);
  return fallback.results.length ? fallback : direct;
}

function profileScore(offer, profile) {
  if (!profile) return 0;
  const f = offer.facets;
  const language = profile.preferredLanguage.toLowerCase();
  const languageScore = f.deliveryScope === "confirmed" && f.deliveryLanguages?.includes(language) ? 1 : 0;
  const audience = [offer.title,...(offer.criteria ?? [])].join(" ");
  const adult = /\badults?\b/i.test(audience);
  const minor = /\bminors?\b/i.test(audience);
  const ageScore = profile.age === "Under 18" ? (minor ? 1 : adult ? -1 : 0)
    : profile.age === "18+" && adult ? 1 : 0;
  return ageScore + languageScore;
}

function searchDirectory(offers, query, filter, city, language, reformulated, {confirmedOnly,profile,statedAge}) {
  const { has: requested, subjects, topics, forOffer, keywordsFor, preferencesFor } = parse(query);
  const ru = language === "ru";
  if ((requested("excludeOnline") && requested("excludeOnsite")) ||
      (requested("exclusive") && requested("online") && requested("onsite")) ||
      (requested("excludeOnline") && requested("online")) ||
      (requested("excludeOnsite") && requested("onsite"))) {
    return {results: [], summary: ru ? "Условия формата противоречат друг другу. Выберите один формат." : "Conflicting format requirements. Choose one format."};
  }
  if (requested("discovery") && !topics.length) return {results: [], summary: ru
    ? "Что вам интересно — обучение, карьера или волонтёрство? В Scout можно посмотреть анонсы."
    : "Which topic interests you — learning, careers or volunteering? Explore announcements in Scout."};
  if (requested("alternative") && (!topics.length || /not eligible|несоответствии|neatitinku/.test(normalize(query)))) return {results: [], summary: ru
    ? "Что вы искали и какое условие помешало? Укажите цель и ограничения без личных данных."
    : "What was your goal and which condition ruled you out? Omit personal details."};
  const location = resolveLocation(city || "");
  const local = !normalize(city) || requested("vilnius") || location?.city==="Vilnius";
  const results = [];
  const scores = new Map();
  const profileScores = new Map();
  const seen = new Set();
  for (const offer of offers) {
    const f = offer.facets;
    if (!f || offer.isSimulation !== false || !matchesOpportunityCategory(offer, filter)) continue;
    if (reformulated) {
      if (/not a cv builder|не конструктор/.test(reformulated) && f.selfService) continue;
      if (/no formal courses|без формальных курсов/.test(reformulated) && f.kind !== "club") continue;
      if (/no dog walking|без выгула собак/.test(reformulated) && /dog walking/i.test(offer.title)) continue;
    }
    if (topics.length && !topics.includes(f.topic)) continue;
    const has = forOffer(f);
    if(!has) continue;
    const keywords=keywordsFor(f.topic);
    // Scout retains its stricter price and format filters, scoped to this need.
    if (confirmedOnly && ["free","online","onsite"].some(tag=>has(tag) && !preferenceMet(f,tag))) continue;
    if (has("excludeOnline") && !["both", "onsite"].includes(f.format)) continue;
    if (has("excludeOnsite") && !["both", "online"].includes(f.format)) continue;
    if (["legal","budgeting","digitalSafety","digitalSkills"].some(theme=>has(theme) && f.theme!==theme)) continue;
    if (has("studentFunding") && !f.studentFunding) continue;
    if (has("retraining","employer") && f.kind !== "retraining" &&
        !(has("jobTraining") && !has("employer") && f.kind==="jobTraining")) continue;
    if (has("languageStudy") && !["english","lithuanian"].includes(f.subject)) continue;
    if (has("employmentProgram") && f.kind !== "career") continue;
    if (has("education") && f.kind !== "course" && !f.studentFunding) continue;
    if (has("europeTravel") && f.kind !== "mobility") continue;
    if (has("funded") && !f.fundedPublished && f.kind !== "retraining" && !has("europeTravel")) continue;
    if (has("adult") && !/\badults?\b/i.test([offer.title, ...(offer.criteria ?? [])].join(" "))) continue;
    const reviewDue = !!freshness(offer).reason;
    const published = enrollmentStatus(offer);
    const enrollment = reviewDue && published!=="CLOSED" ? "UNKNOWN" : published;
    if (has("intakeQuestion") && !topics.length && !keywords.length && enrollment !== "UPCOMING") continue;
    if (has("upcoming") && enrollment !== "UPCOMING") continue;
    if (has("upcoming","intakeOpen") && has("course","learning") && !["course","retraining"].includes(f.kind)) continue;
    if (f.topic === "course" && subjects.length && !subjects.includes(f.subject)) continue;
    if (f.topic === "support" && has("benefits", "integration", "career", "family", "psychology") && !has(f.kind)) continue;
    if (has("social","support") && f.selfService) continue;
    if (has("mobility") && !f.international) continue;
    if (f.kind === "mobility" && has("learning","course","education") && !has("europeTravel") && !f.studentFunding) continue;
    if (f.kind === "mobility" && has("learning","course","funded") && !has("mobility","upcoming") && !keywords.length) continue;
    if (has("foreigners") && !f.foreignResidentTarget) continue;
    const text = normalize([offer.provider, offer.title, offer.category, offer.place].join(" "));
    if (!keywords.every(word => text.includes(word))) continue;
    if (seen.has(offer.id)) continue;
    if (offer.id) seen.add(offer.id);

    const reasons = [];
    let match = "exact";
    function mark(status, en, translation) {
      // Format conflicts outweigh uncertain fees and incomplete level information.
      if (priority[status] > priority[match]) match = status;
      reasons.push(ru ? translation : en);
    }
    if (statedAge !== undefined) {
      const range = offer.criteria?.join(" ").match(/\baged (\d+)[–-](\d+)(?:,|\.|$)/i);
      if (range && (statedAge < Number(range[1]) || statedAge > Number(range[2]))) continue;
      mark("clarify", "Confirm age and other eligibility requirements with the provider.",
        "Уточните возрастные и другие условия участия у организатора.");
    }
    if (has("employer"))
      mark("clarify", "Employer involvement is unconfirmed.", "Участие работодателя не подтверждено.");
    if (has("retraining","course","learning","employer") && f.kind === "retraining" && f.fundedPublished)
      mark("clarify", "Funding route. Confirm the specific programme and intake.", "Вариант финансирования. Уточните конкретную программу и набор.");
    if (has("course","learning","education") && !has("europeTravel") && f.kind === "mobility")
      mark("clarify", "Confirm the course and intake with the host institution.", "Уточните курс и набор в принимающей организации.");
    if (has("employmentProgram")) mark("alternative",
      f.selfService ? "CV tool, not a placement programme." : "Career advice. Job placement is unconfirmed.",
      f.selfService ? "Конструктор резюме. Программа трудоустройства не указана." : "Карьерная консультация. Трудоустройство не подтверждено.");
    if (has("funded") && f.international) mark("clarify",
      "Check the funding amount, uncovered expenses and application dates.",
      "Уточните размер финансирования, непокрытые расходы и сроки подачи.");
    if (has("intakeOpen") && enrollment !== "OPEN") mark(enrollment === "CLOSED" ? "alternative" : "clarify",
      "Open enrollment is unconfirmed.", "Открытый набор не подтверждён.");
    if (has("dogCare") && !text.includes("care")) mark("alternative", "Dog walking only. Other care tasks are unconfirmed.", "Только выгул собак. Другой уход не подтверждён.");
    if (reformulated) mark("clarify",
      "Related result. Confirm all requested conditions with the provider.",
      "Похожий результат. Уточните все условия у организатора.");
    if (has("intakeQuestion") && enrollment !== "UPCOMING")
      mark("clarify", "Confirm the next intake with the provider.", "Уточните дату следующего набора у организатора.");
    if (has("europeTravel"))
      mark("clarify", "Check eligible routes, age and student requirements. Student status alone does not guarantee a pass.", "Проверьте маршруты, возраст и условия участия. Статус студента не гарантирует проездной.");
    if (has("studentFunding")) mark("clarify", "Confirm the grant conditions and application period.", "Уточните условия финансирования и сроки подачи.");
    if (has("funded") && !f.fundedPublished) mark("clarify", "Funding is unconfirmed.", "Финансирование не подтверждено.");
    if ((has("evening") || (has("flexible") && !["both","online"].includes(f.format))) && !f.eveningPublished)
      mark("clarify", "Confirm evening access.", "Уточните возможность заниматься вечером.");
    if (has("vilnius") && f.international) mark("alternative","International programme. No Vilnius placement confirmed.","Международная программа. Место в Вильнюсе не подтверждено.");
    const area=catalogArea(offer);
    const nearby=area.city ? area.city===(requested("vilnius") ? "Vilnius" : location?.city) : local;
    if (!nearby && normalize(city) && f.format !== "online") {
      if (f.international) mark("alternative", "International mobility. Check eligible destinations.", "Международная мобильность. Уточните доступные направления.");
      else if (area.city==="Vilnius") mark("alternative", "This listing is for Vilnius.", "Предложение для Вильнюса.");
      else mark("alternative", "Availability in your city is unconfirmed.", "Доступность в вашем городе не подтверждена.");
    }
    if (has("onsite") && f.format === "online") mark("alternative", "Online only.", "Только онлайн.");
    if (has("online") && f.format === "onsite") mark("alternative", "In person only.", "Только очно.");
    if (has("online", "onsite") && !["online","onsite","both"].includes(f.format)) mark("clarify", "Ask about the format.", "Уточните формат.");
    if (has("free") && f.freePublished !== true) mark("clarify", "Check the price first.", "Сначала уточните стоимость.");
    const delivery = ["english", "russian", "lithuanian"].filter(value => has("delivery" + value));
    if (delivery.length) {
      const languages = f.deliveryLanguages || [];
      if (!languages.length) mark("clarify", "Ask about the service's language.", "Уточните язык оказания услуги.");
      else if (!delivery.every(value => languages.includes(value))) mark("alternative", "Not all requested service languages are listed.", "Указаны не все запрошенные языки услуги.");
      else if (f.deliveryScope !== "confirmed") mark("clarify", "Confirm language availability for your group.", "Уточните доступность языка для вашей группы.");
    }
    if (has("noUzt") && f.uztStatus === "required") {
      mark("alternative", "The published requirements include UZT registration.", "В опубликованных требованиях указана регистрация в UZT.");
    } else if (has("noUzt") && f.uztStatus !== "not-required") {
      const independent = f.registrationRoute === "public-access" || f.registrationRoute === "provider-account";
      mark("clarify",
        independent ? "A direct provider access route is published. UZT requirements are not explicitly stated." :
          "Ask whether UZT registration is required.",
        independent ? "Опубликован способ прямого доступа у поставщика. Требования UZT явно не указаны." :
          "Уточните, требуется ли регистрация в UZT.");
    }
    if (has("noRegistration") && f.registrationRoute !== "public-access") {
      mark(f.registrationRoute === "provider-account" || f.registrationRoute === "appointment" ? "alternative" : "clarify",
        "Check whether you can participate without registration.", "Уточните возможность участия без регистрации.");
    }
    if (f.topic === "course") {
      if (has("materials") && !has("course") && f.kind !== "materials")
        mark("alternative", "Standalone study materials are not confirmed.", "Отдельные учебные материалы не подтверждены.");
      if (has("course") && f.kind === "materials") mark("partial", "Free study materials. A structured course is not included.", "Доступны бесплатные материалы для самостоятельной работы. Учебной программы нет.");
      if (has("course") && f.kind === "club") mark("alternative", "Conversation club.", "Разговорный клуб.");
      if (has("practice") && f.kind !== "club") mark("alternative", "No conversation club confirmed.", "Разговорный клуб не указан.");
      if (has("self") && f.kind === "club") mark("alternative", "Group practice.", "Групповая практика.");
      if (has("self") && f.format === "both") mark("clarify", "Check for self-study.", "Уточните возможность самообучения.");
      if (has("beginner") && !f.beginnerPublished) mark("partial", "Check the starting level.", "Уточните начальный уровень.");
      if (f.kind === "club") reasons.push(ru ? "Уточните дату встречи у организатора." : "Ask the organiser for the next date.");
      if (f.format === "both") reasons.push(ru ? "Уточните набор и формат группы." : "Check enrollment and group format.");
    }
    const preferences = preferencesFor(f.topic);
    const score = preferences.filter(tag=>preferenceMet(f,tag)).length;
    if (score < preferences.length) reasons.push(ru ? "Не все пожелания подтверждены." : "Some preferences are unconfirmed.");
    scores.set(offer.id, score);
    profileScores.set(offer.id,profileScore(offer,profile));
    if (reviewDue) mark("clarify","Source review due. Reconfirm published terms.", "Пора перепроверить источник. Уточните опубликованные условия.");
    const status = has("noUzt") && f.uztStatus === "required" ? "CONDITION_CONFLICT"
      : reviewDue || (has("noUzt") && f.uztStatus !== "not-required") ? "UNKNOWN"
      : match === "exact" ? "MATCH" : match === "alternative" ? "UNKNOWN" : "POSSIBLE";
    if (enrollment === "CLOSED") reasons.push(ru ? "Набор закрыт." : "Registration has closed.");
    results.push({ ...offer, reviewDue, match, status, enrollment, matchLabel: labels[match][Number(ru)], matchReason: reasons.join(" ") });
  }
  // A grant for training and a retraining programme share a facet.
  // Prefer the title that explicitly describes the requested service.
  const employerTraining = requested("employer");
  const titleScore = row => Number(!!employerTraining && /\bretraining\b/i.test(row.title));
  results.sort((a, b) => Number(a.enrollment === "CLOSED") - Number(b.enrollment === "CLOSED")
    || priority[a.match] - priority[b.match] || scores.get(b.id) - scores.get(a.id) || titleScore(b) - titleScore(a)
    || profileScores.get(b.id) - profileScores.get(a.id));
  const count = results.filter(x => x.match === "exact" && x.enrollment !== "CLOSED").length;
  if (!results.length && requested("upcoming")) return {results, summary: ru
    ? "Нет подтверждённых будущих наборов. Проверьте анонсы в Scout."
    : "No upcoming intake confirmed. Check announcements in Scout."};
  const summary = !results.length
    ? (ru ? "Нет совпадений. Уточните тему, город или обязательные условия. Для цены можно указать «бесплатно»." : "No directory matches. Check the topic, city or required conditions. For price, try “free”.")
    : count
      ? (ru ? "Совпадений по описанию: " + count + ". Проверьте набор и условия у организации." : "Matching descriptions: " + count + ". Check intake and eligibility with the provider.")
      : (ru ? "Нет точных совпадений. " : "No exact matches. ") + summarizeReasons(results, ru, requested);
  return { results, summary };
}

function summarizeReasons(results, ru, requested) {
  const groups = new Map();
  for (const {matchReason} of results) groups.set(matchReason, (groups.get(matchReason) ?? 0) + 1);
  if (groups.size === 1) return results[0].matchReason;
  const online = results.filter(row=>row.facets.format === "online");
  const clubs = results.filter(row=>row.facets.format === "onsite" && row.facets.kind === "club");
  if (requested("onsite","practice") && requested("free") &&
      !requested("noUzt","noRegistration","deliveryenglish","deliverylithuanian","deliveryrussian","intakeOpen","intakeQuestion","evening") &&
      online.length && clubs.length && online.length + clubs.length === results.length) {
    return ru ? "Онлайн — " + online.length + ", очные клубы — " + clubs.length + ". Уточните цену и дату встречи у организатора."
      : "Online options — " + online.length + ", in-person clubs — " + clubs.length + ". Check the meeting date and price with the organiser.";
  }
  const examples = [...groups].slice(0,2).map(([reason,n])=>n + " — " + reason).join(" ");
  return examples + (groups.size > 2 ? (ru ? " Остальные причины указаны в карточках." : " See cards for other conditions.") : "");
}

const priority = { exact: 0, clarify: 1, partial: 2, alternative: 3 };

export function enrollmentStatus(offer) {
  const deadline = offer.registrationDeadline;
  if (deadline != null && !Number.isFinite(deadlineMs(deadline))) return "UNKNOWN";
  if (deadline && Date.parse(deadline) <= Date.now()) return "CLOSED";
  const state = offer.facets.enrollment;
  return ["OPEN", "UPCOMING", "WAITLIST", "CLOSED", "ONGOING"].includes(state) ? state : "UNKNOWN";
}

export function matchesExactOpportunity(offer, query) {
  const row = searchOpportunities([offer], query).results[0];
  return row?.match === "exact" && row.enrollment !== "CLOSED";
}

// Legacy directory inclusion also permits partial matches such as materials.
export function matchesOpportunitySearch(offer, query) {
  const result = searchOpportunities([offer], query).results[0];
  return !!result && ["exact", "partial"].includes(result.match) && result.enrollment !== "CLOSED";
}
