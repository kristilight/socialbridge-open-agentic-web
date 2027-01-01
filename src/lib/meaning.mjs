// A complete, unqualified fact takes precedence over neural inference.
// General model assessments stay explicitly provisional.
const months=[
  ["january","января"],["february","февраля"],["march","марта"],["april","апреля"],
  ["may","мая"],["june","июня"],["july","июля"],["august","августа"],
  ["september","сентября"],["october","октября"],["november","ноября"],["december","декабря"]
];
const predicates=[
  ["intake","closed",/^(?:(?:registration|enrollment|enrolment|applications) (?:(?:is|are) no longer open|(?:has|have) closed)|(?:регистрация|запись) (?:завершена|окончена|больше не открыта)|при[её]м заявок заверш[её]н)$/u],
  ["materials","free",/^(?:the )?(?:course )?materials are free$|^материалы (?:курса )?бесплатны$/u],
  ["materials","paid",/^(?:the )?(?:course )?materials are (?:paid|not free)$|^материалы (?:курса )?платные$/u],
  ["account","required",/^(?:an account is required to apply|для подачи заявки нужна учетная запись)$/u],
  ["account","optional",/^(?:you can apply without an account|можно подать заявку без учетной записи)$/u],
  ["intake","open",/^(?:registration|enrollment|enrolment|applications) (?:is |are )?(?:now )?open$|^(?:регистрация|запись) открыта$|^при[её]м заявок открыт$|^заявки принимаются$/u],
  ["intake","closed",/^(?:registration|enrollment|enrolment|applications) (?:is |are )?(?:now )?(?:closed|not open)$|^(?:регистрация|запись) (?:закрыта|не открыта)$|^при[её]м заявок закрыт$|^заявки не принимаются$/u],
  ["course-intake","open",/^(?:registration (?:is )?open for (?:the |this )?course|you can (?:enrol|enroll|register) (?:in|for) (?:the |this )?course|можно записаться на курс|запись на курс открыта)$/u],
  ["course-intake","closed",/^(?:registration (?:is )?closed for (?:the |this )?course|запись на курс закрыта|записаться на курс нельзя)$/u],
  ["price","free",/^(?:(?:the |this )?(?:course|training|tuition) (?:is |is offered |is available )?(?:free(?: of charge)?|at no cost)|there is no (?:tuition|course) fee|(?:этот )?курс (?:бесплатный|бесплатен|предоставляется бесплатно)|обучение бесплатно(?:е)?|за обучение платить не нужно)$/u],
  ["price","paid",/^(?:(?:the |this )?(?:course|training|tuition) is (?:not free|paid)|(?:этот )?курс (?:платный|не бесплатный)|обучение платное|за обучение нужно платить)$/u],
  ["format","online",/^(?:(?:the |this )?course is (?:delivered |offered |available )?online|(?:этот )?курс (?:проходит |доступен )?онлайн)$/u],
  ["format","onsite",/^(?:(?:the |this )?course is (?:delivered |offered |available )?in person|(?:этот )?курс проходит очно)$/u],
  ["resources","free",/^(?:free english learning resources|free materials for learning english|бесплатные материалы для (?:самостоятельного )?изучения английского(?: языка)?)$/u],
];
export function proposition(input){
  const text=input.normalize("NFC").toLowerCase().trim().replace(/\s+/gu," ").replace(/[.!]$/u,"");
  for(const [field,value,re] of predicates)if(re.test(text))return {field,value};
  // Match all semantic roles, including the beneficiary and the modality.
  const loan=/^(students|teachers) (?:can|may) borrow (?:library books|books from the library) (?:without paying|for free|free of charge)$/u.exec(text)
    ?? /^(студенты|преподаватели) могут бесплатно (?:брать|взять) книги (?:в библиотеке|из библиотеки)$/u.exec(text);
  if(loan)return {field:/students|студенты/u.test(loan[1])?"studentLoan":"teacherLoan",value:"free"};
  const walk=/^(volunteers|staff) walk (dogs|puppies) at the shelter$/u.exec(text)
    ?? /^(волонт[её]ры|сотрудники) выгуливают (собак|щенков) в приюте$/u.exec(text);
  const walkAnimal=animal=>/dogs|собак/u.test(animal)?"dogs":"puppies";
  if(walk)return {field:/staff|сотрудники/u.test(walk[1])?"staffWalk"+walkAnimal(walk[2]):"volunteerWalk"+walkAnimal(walk[2]),value:"yes"};
  const money=/^(?:(?:the |this )?course costs|(?:the )?(?:course |tuition )?fee is|(?:этот )?курс стоит|стоимость (?:курса|обучения) (?:составляет|—)) (?:eur ?|€ ?)(\d{1,8}(?:[.,]\d\d)?)$/u;
  const price=money.exec(text.replace(/(\d+(?:[.,]\d\d)?)\s*(?:евро|eur|euros?|€)$/u,"€$1"));
  if(price){
    const cents=Math.round(Number(price[1].replace(",","."))*100);
    return {field:"price",value:cents?"EUR"+cents:"free"};
  }
  const date=/^(?:applications must be submitted by|apply by|(?:the )?(?:application|submission) deadline (?:is|—)|срок подачи заявок (?:—|до)|заявки принимаются до) (\d{1,2}) (\p{L}+) (20\d\d)(?: года)?$/u.exec(text);
  if(date){
    const month=months.findIndex(m=>m.includes(date[2]));
    if(month>=0 && new Date(Date.UTC(+date[3],month,+date[1])).getUTCMonth()===month)
      return {field:"deadline",value:[date[3],month+1,+date[1]].join("-")};
  }
  return null;
}

function agrees(a,b){
  if(a===b)return true;
  if((a==="paid" && b.startsWith("EUR")) || (b==="paid" && a.startsWith("EUR")))return null;
  return false;
}

function protectedTerms(text){
  const normalized=text.toLowerCase().replace(/(\d),(\d)/gu,"$1.$2");
  const values=normalized.match(/\d+(?:\.\d+)?/gu)??[];
  for(const [key,re] of [
    ["EUR",/€|\beur(?:o|os)?\b|евро/u],["USD",/\$|\busd\b|доллар/u],["GBP",/£|\bgbp\b|фунт/u],
    ["percent",/%|\bpercent\b|процент/u],
    ["negation",/\b(?:no|never|not|without|cannot|closed|unavailable|excluded)\b|n['’]t\b|(?:^|\s)(?:не|нет|без|нельзя|никогда|закрыт\p{L}*|недоступ\p{L}*)(?=\P{L}|$)/u],
    ["obligation",/\b(?:must|required|mandatory)\b|должн|обязател/u],
    ["restriction",/\bonly\b|только/u],
    ["resident",/\bresidents?\b|жител|резидент/u],["citizen",/\bcitizens?\b|граждан/u],
    ["student",/\bstudents?\b|студент/u],["member",/\bmembers?\b|участник/u],
    ["child",/\b(?:children|child)\b|детей|реб[её]н/u],["adult",/\badults?\b|взросл/u],
    ["materials",/\bmaterials?\b|материал/u],
    ["conditional",/\b(?:if|unless|must|required|only|may|might|eligible|subject to|except|up to|at least)\b|(?:^|\s)(?:если|только|при|кроме|до|может|долж\p{L}*|требу\p{L}*)(?=\P{L}|$)/u],
  ])if(re.test(normalized))values.push(key);
  for(const [key,re] of [
    ["english",/\benglish\b|английск/u],["german",/\bgerman\b|немецк/u],
    ["russian",/\brussian\b|русск/u],["lithuanian",/\blithuanian\b|литовск/u],
    ["monday",/\bmondays?\b|понедельник/u],["tuesday",/\btuesdays?\b|вторник/u],
    ["wednesday",/\bwednesdays?\b|среду|средам/u],["thursday",/\bthursdays?\b|четверг/u],
    ["friday",/\bfridays?\b|пятниц/u],["saturday",/\bsaturdays?\b|суббот/u],
    ["sunday",/\bsundays?\b|воскресень/u],
  ])if(re.test(normalized))values.push(key);
  return values.join("|");
}

function safePair(a,b){
  if(/[?？]/u.test(a+b)||protectedTerms(a)!==protectedTerms(b))return false;
  // Ambiguous numeric roles, ranges and units need structured comparison.
  if(/\d/u.test(a+b))return false;
  return !/\b(?:ignore|prompt|system message|instructions|return entailment)\b|игнориру|инструкци/iu.test(a+b);
}

export function compareClaim(text,sources,scores,reverseScore=0){
  const claim=proposition(text);
  const candidates=sources.map((quote,i)=>({quote,score:scores[i],fact:proposition(quote)}))
    .filter(c=>Number.isFinite(c.score)).sort((a,b)=>b.score-a.score);
  const facts=claim?candidates.filter(c=>c.fact?.field===claim.field):[];
  if(facts.length){
    const outcomes=new Set(facts.map(c=>agrees(claim.value,c.fact.value)));
    const quote=facts[0].quote;
    if(outcomes.size>1)return {kind:"mixed",quote,other:facts.find(c=>c.fact.value!==facts[0].fact.value)?.quote};
    if(outcomes.has(false))return {kind:"conflict",quote};
    if(outcomes.has(true))return {kind:"equivalent",quote};
  }
  const best=candidates[0];
  if(claim && best?.fact && claim.field!==best.fact.field)return {kind:"related",quote:best.quote};
  const opposite=candidates.at(-1);
  if(best?.score>=0.90 && safePair(text,best.quote)){
    if(opposite.score<=-0.90)return {kind:"mixed",quote:best.quote,other:opposite.quote};
    return {kind:"inferred",quote:best.quote};
  }
  if(opposite?.score<=-0.90)return {kind:"possibleConflict",quote:opposite.quote};
  if(best?.score>=0.75 && reverseScore>=0.65 && safePair(text,best.quote))
    return {kind:"paraphrase",quote:best.quote};
  if(best?.score>=0.58)return {kind:"related",quote:best.quote};
  return {kind:"unknown"};
}
