// Match only published facets. A page mentioning English as an instruction
// language, or "no fee stated", is not evidence of free English tuition.
const patterns = {
  intakeQuestion: /^intakequestion$/,
  europeTravel: /^europetravel$/,
  adult: /^(adults?$|взросл)/,
  english: /^(engl(?:ish|sh|ihs)$|англ)/,
  lithuanian: /^(lithuanian$|литов|lietuviu$)/,
  legal: /^(legal$|юридич|правов)/,
  budgeting: /^(budgeting$|бюджет|moneycourse$)/,
  digitalSafety: /^digitalsafety$/,
  studentFunding: /^studentfunding$/,
  mobility: /^(mobility|international|abroad|международ|мобильност)/,
  retraining: /^(reskill|retrain|переподготов|переквалиф)/,
  psychology: /^(psycholog|психолог)/,
  funded: /^(funded|финансируем|субсидир)/,
  evening: /^(evening|вечер)/,
  flexible: /^flexible$/,
  upcoming: /^(upcoming|soon|скоро|откроют|предстоящ)/,
  alternative: /^(alternative|альтернатив|отказал|rejected)/,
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
  career: /^(career|job|employment|карьер|работ)/,
  family: /^(family|parent|семь|семей|родител)/,
  volunteer: /^(volunteer|волонтер|доброволь)/,
  free: /^(free$|бесплат|безвозмезд|nemokam)/,
  online: /^(online$|remote|онлайн|удален|дистанц)/,
  onsite: /^(onsite$|offline$|local$|очн|офф?лайн|лично$)/,
  self: /^(self$|самостоят)/,
  vilnius: /^(vilnius$|vilniuje$|вильнюс)/,
  foreigners: /^(foreigners?$|migrants?$|иностран|мигрант)/,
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
  "разговорный разговорная онлайн офлайн пособия переподготовка консультация консультации"
).split(" "));
const repairs = new Map();
for (const word of vocabulary) {
  for (let i=0; i<word.length; i++) {
    const prefix=word.slice(0,i);
    // A one-letter deletion in a short word can be another word (course → curse).
    const forms=word.length>=7 || ["онлайн","офлайн"].includes(word) ? [prefix+word.slice(i+1)] : [];
    if(i+1<word.length) forms.push(prefix+word[i+1]+word[i]+word.slice(i+2));
    for (const form of forms) {
      if (form.length<4 || vocabulary.has(form)) continue;
      repairs.set(form, repairs.has(form) && repairs.get(form)!==word ? null : word);
    }
  }
}

function parseClause(clause) {
  const tokens = clause.match(/[\p{L}\d]+/gu) || [];
  const wants = new Set();
  const keywords = [];
  for (const word of tokens) {
    if (ignored.test(word) || /^(kalbos|какие|новые|программ[ыеу]|пройти|профессиональн\p{L}*|vocational|program(?:me)?s?|new)$/u.test(word)) continue;
    const tag = Object.keys(patterns).find(key => patterns[key].test(word));
    if (tag) wants.add(tag);
    else keywords.push(word === "redcross" ? "red cross" : word === "ihvprovider" ? "international house" : word);
  }
  const has = (...tags) => tags.some(tag => wants.has(tag));
  const subjects = ["english", "lithuanian"].filter(key => wants.has(key));
  const topics = [];
  if (subjects.length || has("practice", "course", "learning", "beginner", "self", "retraining", "budgeting", "digitalSafety")) topics.push("course");
  if (has("social", "support", "integration", "benefits", "career", "family", "psychology", "legal")) topics.push("support");
  if (has("volunteer")) topics.push("volunteer");
  return { has, subjects, topics, keywords };
}

function parse(query) {
  const text = normalize(query)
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
    .replace(/не онлайн|без онлайна|\b(?:not|no) online\b/g, "excludeonline")
    .replace(/не хочу (?:учиться )?онлайн|\bexclude online\b/g, "excludeonline")
    .replace(/не очно|\b(?:not|no) in[- ]person\b/g, "excludeonsite")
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
    .replace(/(?<!\p{L})без\s+(?:регистраци\p{L}*\s+(?:в|на)\s+)?(?:uzt|служб\p{L}*\s+занятости)(?:\s+регистраци\p{L}*)?/gu, "nouzt")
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
  return { ...intent, forOffer, keywordsFor };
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
    .replace(/\bemployer linked\b|с работодателем/g, "")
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

export function searchOpportunities(offers, query, filter = "all", city = "Vilnius", language = "en") {
  const original = normalize(query);
  // The directory cannot verify an employer partnership. Avoid a false exact hit.
  const employer = /\bemployer linked\b|с работодателем/.test(original);
  const direct = searchDirectory(offers, query, filter, city, language, "");
  if ((direct.results.length && !employer) || !query) return direct;
  const related = relatedQuery(query);
  if (!related.trim() || related === original) return direct;
  const intent = parse(related);
  if (!intent.topics.length && !intent.keywords.length) return direct;
  const fallback = searchDirectory(offers, related, filter, city, language, original);
  return fallback.results.length || employer ? fallback : direct;
}

function searchDirectory(offers, query, filter, city, language, reformulated) {
  const { has: requested, subjects, topics, forOffer, keywordsFor } = parse(query);
  const ru = language === "ru";
  if ((requested("exclusive") && requested("online") && requested("onsite")) ||
      (requested("excludeOnline") && requested("online")) ||
      (requested("excludeOnsite") && requested("onsite"))) {
    return {results: [], summary: ru ? "Условия формата противоречат друг другу. Выберите один формат." : "Conflicting format requirements. Choose one format."};
  }
  if (requested("alternative") && !topics.length) return {results: [], summary: ru
    ? "Что вы искали и какое условие помешало? Укажите цель и ограничения без личных данных."
    : "What was your goal and which condition ruled you out? Omit personal details."};
  const local = !normalize(city) || patterns.vilnius.test(normalize(city)) || requested("vilnius");
  const results = [];
  const seen = new Set();
  for (const offer of offers) {
    const f = offer.facets;
    if (!f || offer.isSimulation !== false || !matchesOpportunityCategory(offer, filter)) continue;
    if (reformulated) {
      if (/not a cv builder|не конструктор/.test(reformulated) && f.selfService) continue;
      if (/no formal courses|без формальных курсов/.test(reformulated) && f.kind !== "club") continue;
      if (/no dog walking|без выгула собак/.test(reformulated) && /dog walking/i.test(offer.title)) continue;
      if (/\bemployer linked\b|с работодателем/.test(reformulated) && f.kind !== "retraining") continue;
    }
    if (topics.length && !topics.includes(f.topic)) continue;
    const has = forOffer(f);
    if(!has) continue;
    const keywords=keywordsFor(f.topic);
    if (has("excludeOnline") && !["both", "onsite"].includes(f.format)) continue;
    if (has("excludeOnsite") && !["both", "online"].includes(f.format)) continue;
    if (["legal","budgeting","digitalSafety"].some(theme=>has(theme) && f.theme!==theme)) continue;
    if (has("studentFunding") && !f.studentFunding) continue;
    if (has("retraining") && f.kind !== "retraining") continue;
    if (has("europeTravel") && f.kind !== "mobility") continue;
    if (has("funded") && !f.fundedPublished && f.kind !== "retraining" && !has("europeTravel")) continue;
    if (has("adult") && !/\badults?\b/i.test([offer.title, ...(offer.criteria ?? [])].join(" "))) continue;
    const enrollment = enrollmentStatus(offer);
    if (has("intakeQuestion") && !topics.length && !keywords.length && enrollment !== "UPCOMING") continue;
    if (has("upcoming") && enrollment !== "UPCOMING") continue;
    if (f.topic === "course" && subjects.length && !subjects.includes(f.subject)) continue;
    if (f.topic === "support" && has("benefits", "integration", "career", "family", "psychology") && !has(f.kind)) continue;
    if (has("social","support") && f.selfService && !has("career")) continue;
    if (has("mobility") && !f.international) continue;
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
    if (reformulated && /\bemployer linked\b|с работодателем/.test(reformulated))
      mark("clarify", "Employer involvement is unconfirmed.", "Участие работодателя не подтверждено.");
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
    if (!local && f.format !== "online") mark("alternative", "This listing is for Vilnius.", "Предложение для Вильнюса.");
    if (has("onsite") && f.format === "online") mark("alternative", "Online only.", "Только онлайн.");
    if (has("online") && f.format === "onsite") mark("alternative", "In person only.", "Только очно.");
    if (has("online", "onsite") && f.format === "unknown") mark("clarify", "Ask about the format.", "Уточните формат.");
    if (has("free") && !f.freePublished) mark("clarify", "Check the price first.", "Сначала уточните стоимость.");
    const delivery = ["english", "russian", "lithuanian"].filter(value => has("delivery" + value));
    if (delivery.length) {
      const languages = f.deliveryLanguages || [];
      if (!languages.length) mark("clarify", "Ask about the service's language.", "Уточните язык оказания услуги.");
      else if (!delivery.some(value => languages.includes(value))) mark("alternative", "The requested service language is not listed.", "Запрошенный язык услуги не указан.");
      else if (f.deliveryScope === "limited") mark("clarify", "This language is listed for certain groups only.", "Этот язык указан только для отдельных групп.");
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
      if (has("course") && f.kind === "materials") mark("partial", "Free study materials. A structured course is not included.", "Доступны бесплатные материалы для самостоятельной работы. Учебной программы нет.");
      if (has("course") && f.kind === "club") mark("alternative", "Conversation club.", "Разговорный клуб.");
      if (has("practice") && f.kind !== "club") mark("alternative", "No conversation club confirmed.", "Разговорный клуб не указан.");
      if (has("self") && f.kind === "club") mark("alternative", "Group practice.", "Групповая практика.");
      if (has("self") && f.format === "both") mark("clarify", "Check for self-study.", "Уточните возможность самообучения.");
      if (has("beginner") && !f.beginnerPublished) mark("partial", "Check the starting level.", "Уточните начальный уровень.");
      if (f.kind === "club") reasons.push(ru ? "Уточните дату встречи у организатора." : "Ask the organiser for the next date.");
      if (f.format === "both") reasons.push(ru ? "Уточните набор и формат группы." : "Check enrollment and group format.");
    }
    const status = has("noUzt") && f.uztStatus === "required" ? "NOT_ELIGIBLE"
      : has("noUzt") && f.uztStatus !== "not-required" ? "UNKNOWN"
      : match === "exact" ? "MATCH" : match === "alternative" ? "UNKNOWN" : "POSSIBLE";
    if (enrollment === "CLOSED") reasons.push(ru ? "Набор закрыт." : "Registration has closed.");
    results.push({ ...offer, match, status, enrollment, matchLabel: labels[match][Number(ru)], matchReason: reasons.join(" ") });
  }
  // A grant for training and a retraining programme share a facet.
  // Prefer the title that explicitly describes the requested service.
  const employerTraining = reformulated && /\bemployer linked\b|с работодателем/.test(reformulated) && requested("retraining");
  const titleScore = row => Number(!!employerTraining && /\bretraining\b/i.test(row.title));
  results.sort((a, b) => Number(a.enrollment === "CLOSED") - Number(b.enrollment === "CLOSED")
    || priority[a.match] - priority[b.match] || titleScore(b) - titleScore(a));
  const count = results.filter(x => x.match === "exact" && x.enrollment !== "CLOSED").length;
  if (!results.length && requested("upcoming")) return {results, summary: ru
    ? "Нет подтверждённых будущих наборов. Проверьте анонсы в Scout."
    : "No upcoming intake confirmed. Check announcements in Scout."};
  const summary = !results.length
    ? (ru ? "В каталоге нет совпадений. Попробуйте другую категорию или более короткий запрос." : "No directory matches. Try another category or fewer keywords.")
    : count
      ? (ru ? "Совпадений по описанию: " + count + ". Проверьте набор и условия у организации." : "Matching descriptions: " + count + ". Check intake and eligibility with the provider.")
      : (ru ? "Нет точных совпадений. " : "No exact matches. ") + results[0].matchReason;
  return { results, summary };
}

const priority = { exact: 0, clarify: 1, partial: 2, alternative: 3 };

function enrollmentStatus(offer) {
  const deadline = offer.registrationDeadline;
  if (deadline && (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(deadline)
    || !Number.isFinite(Date.parse(deadline))
    || new Date(deadline.slice(0,10)).toISOString().slice(0,10) !== deadline.slice(0,10))) return "UNKNOWN";
  if (deadline && Date.parse(deadline) <= Date.now()) return "CLOSED";
  const state = offer.facets.enrollment;
  return ["OPEN", "UPCOMING", "WAITLIST", "CLOSED", "ONGOING"].includes(state) ? state : "UNKNOWN";
}

export function matchesExactOpportunity(offer, query) {
  return searchOpportunities([offer], query).results[0]?.match === "exact";
}

// Legacy directory inclusion also permits partial matches such as materials.
export function matchesOpportunitySearch(offer, query) {
  const result = searchOpportunities([offer], query).results[0];
  return !!result && ["exact", "partial"].includes(result.match) && result.enrollment !== "CLOSED";
}
