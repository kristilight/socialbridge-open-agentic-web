// Match only published facets. A page mentioning English as an instruction
// language, or "no fee stated", is not evidence of free English tuition.
const patterns = {
  english: /^(english$|англ)/,
  lithuanian: /^(lithuanian$|литов)/,
  practice: /^(club|speak|conversation|practi[cs]|meetup|клуб|разговор|поговор|практик|общени)/,
  course: /^(course|class(es)?$|lesson|курс|урок)/,
  learning: /^(learn|stud|training|language|resources?$|заняти|занима|обуч|язык|изуч|выуч|учить|ресурс\p{L}*|материал\p{L}*)/u,
  beginner: /^(begin|a1$|начина|нул)/,
  support: /^(social|help$|support|welfare|aid$|assistance|consult|социал|помощ|поддерж|консульта)/,
  benefits: /^(benefit|пособ|выплат)/,
  integration: /^(integrat|интеграц)/,
  career: /^(career|job|employment|карьер|работ)/,
  family: /^(family|parent|семь|семей|родител)/,
  volunteer: /^(volunteer|волонтер|доброволь)/,
  free: /^(free$|бесплат|безвозмезд)/,
  online: /^(online$|remote|онлайн|удален|дистанц)/,
  onsite: /^(onsite$|offline$|local$|очно|очн|офф?лайн|лично)/,
  self: /^(self$|самостоят)/,
  vilnius: /^(vilnius$|вильнюс)/,
  foreigners: /^(foreigners?$|migrants?$|иностран|мигрант)/,
  deliveryenglish: /^deliveryenglish$/,
  deliveryrussian: /^deliveryrussian$/,
  deliverylithuanian: /^deliverylithuanian$/,
  noUzt: /^nouzt$/,
  noRegistration: /^noregistration$/,
};
const ignored = /^(a|am|an|and|at|for|i|in|looking|me|near|of|options|opportunit(?:y|ies)|the|to|with|find|please|want|need|paced|can|where|how|could|you|get|like|would|do|is|there|any|по|я|для|с|и|в|во|на|мне|хочу|хотел[аи]?|бы|стать|найди(те)?|найти|ищу|где|есть|можно|могу|ли|подскажите|пожалуйста|получить|возможност\p{L}*|нужн\p{L}*)$/u;
const normalize = s => String(s ?? "").toLowerCase().replaceAll("ё", "е")
  .normalize("NFD").replace(/и\u0306/g, "й").replace(/\p{M}/gu, "").trim();

function parseClause(clause) {
  const tokens = clause.match(/[\p{L}\d]+/gu) || [];
  const wants = new Set();
  const keywords = [];
  for (const word of tokens) {
    if (ignored.test(word)) continue;
    const tag = Object.keys(patterns).find(key => patterns[key].test(word));
    if (tag) wants.add(tag);
    else keywords.push(word === "redcross" ? "red cross" : word);
  }
  const has = (...tags) => tags.some(tag => wants.has(tag));
  const subjects = ["english", "lithuanian"].filter(key => wants.has(key));
  const topics = [];
  if (subjects.length || has("practice", "course", "learning", "beginner", "self")) topics.push("course");
  if (has("support", "integration", "benefits", "career", "family")) topics.push("support");
  if (has("volunteer")) topics.push("volunteer");
  return { has, subjects, topics, keywords };
}

function parse(query) {
  const text = normalize(query)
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
  const clauses = intent.topics.length > 1
    ? text.split(/(?<!\p{L})(?:and|и)(?!\p{L})|[,;]/u).map(parseClause)
    : [];
  function forTopic(topic) {
    const related = clauses.filter(c => c.topics.includes(topic));
    return related.length ? (...tags) => related.some(c => c.has(...tags)) : intent.has;
  }
  return { ...intent, forTopic };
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

export function searchOpportunities(offers, query, filter = "all", city = "Vilnius", language = "en") {
  const { has: requested, subjects, topics, keywords, forTopic } = parse(query);
  const ru = language === "ru";
  const local = !normalize(city) || patterns.vilnius.test(normalize(city)) || requested("vilnius");
  const results = [];
  for (const offer of offers) {
    const f = offer.facets;
    if (!f || offer.isSimulation !== false || !matchesOpportunityCategory(offer, filter)) continue;
    if (topics.length && !topics.includes(f.topic)) continue;
    const has = forTopic(f.topic);
    if (f.topic === "course" && subjects.length && !subjects.includes(f.subject)) continue;
    if (f.topic === "support" && has("benefits", "integration", "career", "family") && !has(f.kind)) continue;
    if (has("foreigners") && !f.foreignResidentTarget) continue;
    const text = normalize([offer.provider, offer.title, offer.category, offer.place].join(" "));
    if (!keywords.every(word => text.includes(word))) continue;

    const reasons = [];
    let match = "exact";
    function mark(status, en, translation) {
      // Format conflicts outweigh uncertain fees and incomplete level information.
      if (priority[status] > priority[match]) match = status;
      reasons.push(ru ? translation : en);
    }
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
      if (f.kind === "club") reasons.push(ru ? "Уточните дату встречи в библиотеке." : "Ask the library for the next date.");
      if (f.format === "both") reasons.push(ru ? "Уточните набор и формат группы." : "Check enrollment and group format.");
    }
    results.push({ ...offer, match, matchLabel: labels[match][Number(ru)], matchReason: reasons.join(" ") });
  }
  results.sort((a, b) => priority[a.match] - priority[b.match]);
  const count = results.filter(x => x.match === "exact").length;
  const summary = !results.length
    ? (ru ? "В каталоге нет совпадений. Попробуйте другую категорию или более короткий запрос." : "No directory matches. Try another category or fewer keywords.")
    : count
      ? (ru ? "Совпадений по описанию: " + count + ". Проверьте набор и условия у организации." : "Matching descriptions: " + count + ". Check intake and eligibility with the provider.")
      : (ru ? "Нет точных совпадений. " : "No exact matches. ") + results[0].matchReason;
  return { results, summary };
}

const priority = { exact: 0, clarify: 1, partial: 2, alternative: 3 };

export function matchesOpportunitySearch(offer, query) {
  return searchOpportunities([offer], query).results[0]?.match === "exact";
}
