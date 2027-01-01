import { describe, expect, it } from "vitest";
import catalog from "../../data/verified-opportunities.json";
import { matchesOpportunitySearch, matchesOpportunityCategory, matchesExactOpportunity, parseOpportunityQuery, searchOpportunities } from "./opportunity-search.mjs";

import { snapshot } from "../Radar";

it("Radar records enrollment and review changes even with identical prose",()=>{
  const offer=catalog.opportunities[0];
  const entry=snapshot([offer]).entries[0];
  const updated=structuredClone(offer);
  updated.nextCheckAt="2027-01-03";
  updated.facets.enrollment="CLOSED";
  const changed=snapshot([updated]).entries[0];
  expect(changed.terms).toBe(entry.terms);
  expect(changed.intake).toBe("CLOSED");
  expect(changed.due).not.toBe(entry.due);
});

it("profile breaks ties without changing the match or hiding results",()=>{
  const base=catalog.opportunities[0];
  const rows=[base,{...base,id:"other",criteria:["For minors"],facets:{...base.facets,deliveryLanguages:["russian"]}}];
  const rank=(age:string,preferredLanguage:string)=>searchOpportunities(rows,"","all","Vilnius","en",{profile:{age,preferredLanguage}}).results;
  expect(rank("18+","Any").map(x=>x.id)).toEqual([base.id,"other"]);
  expect(rank("Under 18","Any").map(x=>x.id)).toEqual(["other",base.id]);
  expect(rank("Prefer not to say","Russian")).toEqual(rank("18+","Any").reverse());
});

describe("multilingual constraints and alternatives",()=>{
  const search = (query:string)=>searchOpportunities(catalog.opportunities,query);
  it.each([
    "kostenlose Englischkurse", "cours gratuits d’anglais", "bezpłatne kursy angielskiego",
    "cursos gratuitos de inglés", "corsi gratuiti di inglese", "cursuri gratuite de engleză",
    "Безкоштовні курси англійської мови",
  ])("returns the same graded directory rows for %s", query => {
    const baseline = search("free English courses").results;
    expect(baseline).toHaveLength(5);
    expect(search(query).results).toEqual(baseline);
  });
  it("preserves extra conditions and unknown locations", () => {
    expect(parseOpportunityQuery("Ich suche kostenlose Englischkurse nur abends in Vilnius").required)
      .toEqual(expect.arrayContaining(["free","english","course","exclusive","evening","vilnius"]));
    expect(search("cours gratuits d’anglais à Berlin").results).toEqual([]);
    expect(search("kostenlose Englischkurse nicht online").results.some(row=>row.match==="exact")).toBe(false);
    expect(search("wolontariat w Wilnie").results).toEqual(search("volunteering in Vilnius").results);
    expect(search("Безкоштовні курси англійської мови у Вільнюсі").results).toEqual(search("free English courses in Vilnius").results);
  });
  it("distinguishes mobility, national and municipal listings outside Vilnius", () => {
    const rows = searchOpportunities(catalog.opportunities,"","all","Berlin").results;
    const reason = (id:string)=>rows.find(row=>row.id===id)?.matchReason;
    expect(reason("erasmus-study")).toContain("International mobility");
    expect(reason("kursuok-imp")).toContain("your city is unconfirmed");
    expect(reason("adomas-mickevicius-english-club")).toContain("for Vilnius");
  });
  it.each([
    ["Free English courses in Vilnius","Бесплатные курсы английского в Вильнюсе","Nemokami anglų kalbos kursai Vilniuje",5,3],
    ["Training without mandatory UZT registration","Обучение без обязательной регистрации UZT","Mokymai be registracijos Užimtumo tarnyboje",13,0],
    ["Free professional retraining","Бесплатная профессиональная переподготовка","Nemokamas profesinis perkvalifikavimas",2,0],
    ["Help for foreigners in Russian","Помощь иностранцам на русском языке","Pagalba užsieniečiams rusų kalba",7,1],
    ["Employment programs","Программы для трудоустройства","Įdarbinimo programos",3,0],
    ["International funded education programs","Международные образовательные программы с покрытием расходов","Tarptautinės švietimo programos su finansavimu",3,0],
    ["Volunteering in Vilnius","Волонтёрство в Вильнюсе","Savanorystė Vilniuje",4,3],
    ["Free online evening learning","Бесплатное онлайн-обучение вечером","Nemokamas nuotolinis mokymasis vakare",13,0],
  ] as const)("preserves ranked evidence across languages for %s",(en,ru,lt,size,exact)=>{
    const rows = search(en).results;
    expect(rows).toHaveLength(size);
    expect(rows.filter(row=>row.match==="exact")).toHaveLength(exact);
    for (const q of [ru,lt]) expect(search(q).results).toEqual(rows);
  });
  it("separates wishes from exclusions and ranks confirmed formats first",()=>{
    expect(parseOpportunityQuery("Free English preferably online")).toMatchObject({required:["free","english"],preferences:["online"]});
    for(const q of ["English preferably in person","Английский желательно очно"]){
      expect(search(q).results[0].id).toBe("adomas-mickevicius-english-club");
      expect(search(q).results.filter(x=>x.match==="exact")).toHaveLength(5);
    }
    expect(search("English preferably online without UŽT registration").results.every(x=>x.status==="UNKNOWN")).toBe(true);
    expect(search("English only online").results.find(x=>x.facets.kind==="club")?.match).toBe("alternative");
  });
  it("keeps funding, open intake, education, jobs and language requirements distinct",()=>{
    for (const q of ["Job training","Employment training","Free training programs for employment","Курсы для трудоустройства","Mokymai įdarbinimui"])
      expect(search(q).results.map(x=>[x.id,x.match])).toEqual([["kursuok-imp","clarify"],["kursuok-uzt","clarify"]]);
    for(const q of ["International courses","Международные курсы","Upcoming courses","Būsimi kursai"])
      expect(search(q).results.some(x=>x.id==="discovereu-spring-2027")).toBe(false);
    expect(search("Upcoming courses").summary).toContain("Scout");
    for(const q of ["Job opportunities","Open enrollment English courses","Переподготовка с работодателем","Employer-linked vocational training"]){
      const rows=search(q).results;
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every(x=>x.match!=="exact" && x.matchReason)).toBe(true);
    }
    expect(search("Help in English and in Russian").results.find(x=>x.id==="kursuok-career-compass")?.match).toBe("alternative");
    expect(search("Career consultation").results.some(x=>x.facets.selfService)).toBe(false);
  });
  it("distinguishes mixed formats and retains negative evidence in summaries",()=>{
    const item=catalog.opportunities[1];
    for (const fields of [{format:undefined},{freePublished:"unknown"}])
      expect(searchOpportunities([{...item,facets:{...item.facets,...fields}}],"Free online English courses").results[0]?.match).toBe("clarify");
    expect(search("Free in-person English courses Vilnius").summary).toMatch(/Online options.*4.*in-person clubs.*1.*price/);
    expect(search("English courses without mandatory UZT registration").summary).toContain("UZT");
    expect(search("Alternatives if I am not eligible to take courses").summary).toContain("goal");
    expect(search("Nežinomos galimybės").summary).toContain("Scout");
  });
});

describe("verified opportunity search", () => {
  it("keeps unfamiliar terms, service language and negative constraints during spelling repair", () => {
    const find = (q: string) => searchOpportunities(catalog.opportunities, q).results;
    expect(find("English curse")).toEqual([]);
    expect(find("Lithunian courses in Atlantis")).toEqual([]);
    expect(find("ангийский без регистрации в UZT").some(r=>r.match==="exact")).toBe(false);
    expect(find("Lithunian classes not online").every(r=>["both","onsite"].includes(r.facets.format))).toBe(true);
    expect(find("курсы литовского на английском")[0]).toMatchObject({id:"vilnius-free-lithuanian-courses",match:"clarify"});
  });

  it("preserves source names and the scope of each service in parallel requests", () => {
    const rows = searchOpportunities(catalog.opportunities, "Family support and legal consultation in Russian").results;
    expect(rows.map(r=>[r.id,r.match])).toEqual([["vilnius-kopa-family-support","exact"],["vilnius-primary-legal-aid","clarify"]]);
    expect(searchOpportunities(catalog.opportunities, "Municipal Lithuanian courses and Red Cross volunteering in Atlantis").results).toEqual([]);
  });
  it.each([
    ["Free self-study English for adults without employment registration", "usa-learns-free-english-courses"],
    ["Когда следующий набор на бесплатные муниципальные курсы литовского в Вильнюсе и какие условия?", "vilnius-free-lithuanian-courses"],
    ["funded travel in Europe for students", "discovereu-spring-2027"],
    ["I am an adult looking for local volunteering in Vilnius", "lithuanian-red-cross-volunteer"],
  ])("returns evidence with unresolved constraints for %s", (query, id) => {
    const result = searchOpportunities(catalog.opportunities, query).results.find(row => row.id === id);
    expect(result?.match).toBe("clarify");
    expect(result?.matchReason).toBeTruthy();
    expect(searchOpportunities(catalog.opportunities, query + " underwater robotics").results).toEqual([]);
  });
  it("finds the same municipal provider in both pilot languages without assuming open intake", () => {
    const search = (query: string) => searchOpportunities(catalog.opportunities, query).results;
    const english = search("Vilnius municipal Lithuanian language courses");
    expect(english.map(item=>item.id)).toEqual(["vilnius-free-lithuanian-courses"]);
    for (const q of ["Муниципальные курсы литовского языка в Вильнюсе", "Курсы литовского от муниципалитета"]) {
      expect(search(q).map(item=>item.id)).toEqual(english.map(item=>item.id));
      expect(search(q)[0].enrollment).not.toBe("OPEN");
    }
    expect(search("Муниципальные курсы литовского British Council")).toHaveLength(0);
  });
  it("finds free English learning in Vilnius without treating an unpriced meetup as free", () => {
    const query = "free English classes in Vilnius";
    // LearnEnglish's "Is LearnEnglish a course?" FAQ explicitly distinguishes the free materials from classes.
    const { results } = searchOpportunities(catalog.opportunities, query);
    expect(results.map(x => [x.id, x.match])).toEqual([
      ["usa-learns-free-english-courses", "exact"],
      ["openlearn-english-1", "exact"],
      ["openlearn-english-2", "exact"],
      ["british-council-free-english", "partial"],
      ["adomas-mickevicius-english-club", "alternative"],
    ]);
    expect(results[4].matchReason).toContain("price");
    expect(catalog.opportunities.filter(x => matchesExactOpportunity(x, query)).map(x => x.id)).toEqual(["usa-learns-free-english-courses","openlearn-english-1","openlearn-english-2"]);
  });

  it("finds official local social support without claiming eligibility", () => {
    const results = catalog.opportunities.filter((offer) => matchesOpportunityCategory(offer, "support") && matchesExactOpportunity(offer, "social support Vilnius"));
    expect(results.map((offer) => offer.id)).toContain("vilnius-social-welfare-guidance");
    expect(results.find((offer) => offer.id === "vilnius-social-welfare-guidance")?.criteria.join(" ")).toContain("depends on legal status");
  });

  it("returns only source-linked real entries, with simulation marked false", () => {
    expect(catalog.opportunities.length).toBeGreaterThanOrEqual(5);
    expect(catalog.opportunities.every((offer) => offer.isSimulation === false && /^https:\/\//.test(offer.sourceUrl) && /^\d{4}-\d{2}-\d{2}$/.test(offer.checkedAt))).toBe(true);
  });
});

// Preserve the original ordered regression fixture as the directory grows.
const originalIds = new Set([
  "british-council-free-english", "usa-learns-free-english-courses",
  "adomas-mickevicius-english-club", "vilnius-social-welfare-guidance",
  "lithuanian-red-cross-integration", "lithuanian-red-cross-volunteer",
  "vilnius-free-lithuanian-courses", "kursuok-career-compass",
  "vilnius-kopa-family-support", "iom-micenter-integration",
]);
const original = catalog.opportunities.filter(o => originalIds.has(o.id));
const search = (query: string, filter = "all", city = "Vilnius") =>
  searchOpportunities(original, query, filter, city, "ru");

describe("expanded directory", () => {
  const run = (query: string) => searchOpportunities(catalog.opportunities, query);
  it("preserves the regression fixture and discovers real retraining routes", () => {
    expect(original).toHaveLength(originalIds.size);
    expect(run("Хочу пройти профессиональную переподготовку").results.map(r => r.id))
      .toEqual(["kursuok-imp", "kursuok-uzt"]);
  });
  it.each(["UŽT", "Užimtumo tarnyba", "the employment service"])("separates missing and conflicting evidence for %s", org => {
    const results = run("funded training without registration at " + org).results;
    expect(results.map(r => [r.id, r.status])).toEqual([["kursuok-imp", "UNKNOWN"], ["kursuok-uzt", "CONDITION_CONFLICT"]]);
  });
  it("keeps conflicting formats and unverified evening access out of exact matches", () => {
    expect(run("online only and onsite only courses").summary).toContain("Conflicting");
    expect(run("Бесплатное онлайн-обучение вечером").results.some(r => r.status === "MATCH")).toBe(false);
    expect(run("Englsh practice, not online").results.map(r => r.id)).toEqual(["adomas-mickevicius-english-club"]);
  });
  it("resolves study and consultation languages independently", () => {
    expect(run("Nemokami lietuvių kalbos kursai Vilniuje").results.map(r => r.id)).toEqual(["vilnius-free-lithuanian-courses", "startlt-courses", "ivaigo-lithuanian-club"]);
    expect(run("Nemokami lietuvių kalbos kursai Vilniuje").results[2].match).toBe("alternative");
    expect(run("Я иностранка, мне нужна помощь на русском языке").results[0]).toMatchObject({id: "iom-micenter-integration", status: "MATCH"});
    expect(run("Я живу в Вильнюсе, хочу бесплатно изучать английский для работы, не зарегистрирована в UZT, могу заниматься вечером или онлайн").results[0]).toMatchObject({status: "UNKNOWN", match: "clarify"});
  });
  it("requires review for expired intake, deduplicates IDs and rejects ambiguous dates", () => {
    const offer = catalog.opportunities[0];
    const closed = {...offer, facets: {...offer.facets, enrollment: "OPEN"}, registrationDeadline:"2001-01-01T10:00:00Z"};
    const results = searchOpportunities([closed, closed], "English").results;
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({status:"UNKNOWN", match:"clarify", reviewDue:true, enrollment:"CLOSED"});
    expect(searchOpportunities([{...closed, registrationDeadline: "2001-01-01"}], "").results[0].enrollment).toBe("UNKNOWN");
  });
  it("does not invent an upcoming intake, rejection reason or free club", () => {
    const query = "Какие новые программы скоро откроются?";
    expect(searchOpportunities(original,query).summary).toContain("Scout");
    expect(run(query).results.map(x=>[x.id,x.enrollment])).toEqual([["discovereu-spring-2027","UPCOMING"]]);
    expect(run("Ищу волонтёрство в Вильнюсе").results.find(x=>x.id==="esc-volunteering")?.match).toBe("alternative");
    expect(run("social support Vilnius").results.some(x=>x.id==="europass-profile")).toBe(false);
    expect(run("Мне отказали в программе. Найди альтернативы.").summary).toContain("goal");
    expect(run("free English club").results[0].matchReason).toContain("price");
    expect(run("Underwater robotics in Vilnius").results).toEqual([]);
  });
});

describe("bilingual discovery", () => {
  it.each([
    "Я живу в Вильнюсе и ищу бесплатные курсы английского и социальную помощь",
    "I live in Vilnius and need free English classes and social support",
    "I’m looking for free English lessons and social assistance in Vilnius.",
    "Подскажите, пожалуйста, где можно найти бесплатные курсы английского и получить социальную поддержку?",
  ])("separates free classes from a second support request: %s", query => {
    expect(search(query).results.map(x => [x.id, x.match])).toEqual([
      ["usa-learns-free-english-courses", "exact"],
      ["vilnius-social-welfare-guidance", "exact"],
      ["lithuanian-red-cross-integration", "exact"],
      ["kursuok-career-compass", "exact"],
      ["vilnius-kopa-family-support", "exact"],
      ["iom-micenter-integration", "exact"],
      ["british-council-free-english", "partial"],
      ["adomas-mickevicius-english-club", "alternative"],
    ]);
  });

  it("keeps price and format constraints with their own request", () => {
    const { results } = search("I need in-person English practice and free social support");
    expect(results[0]).toMatchObject({ id: "adomas-mickevicius-english-club", match: "exact" });
    expect(results.filter(x => x.match === "clarify").map(x => x.id)).toEqual([
      "vilnius-social-welfare-guidance", "lithuanian-red-cross-integration",
    ]);
    expect(results.find(x => x.agent === "lithuanian_red_cross")?.matchReason).not.toContain("формат");
  });

  it.each(["Red Cross", "Lithuanian Red Cross", "Красный Крест", "Литовский Красный Крест"])("recognizes the provider name: %s", query => {
    expect(search(query).results.map(x => x.id)).toEqual([
      "lithuanian-red-cross-integration", "lithuanian-red-cross-volunteer",
    ]);
  });

  it("preserves organization, subject and city restrictions in conversational queries", () => {
    expect(search("Где я могу получить помощь Красного Креста?").results.map(x => x.id)).toEqual(["lithuanian-red-cross-integration"]);
    expect(search("Я хочу стать волонтёром в Красном Кресте").results.map(x => x.id)).toEqual(["lithuanian-red-cross-volunteer"]);
    expect(search("Could you help me find an English conversation club in Vilnius?").results.map(x => x.agent)).not.toContain("lithuanian_red_cross");
    expect(search("I live in Kaunas and need a local conversation club").results).toEqual([]);
    expect(search("Где в Вильнюсе можно бесплатно выучить испанский?").results).toEqual([]);
    expect(search("Red Cross English courses").results).toEqual([]);
  });
  it.each(["Free in-person English practice in Vilnius", "Бесплатная разговорная практика английского в Вильнюсе", "Бесплатно поговорить по-английски очно"])("checks cost independently from format: %s", (query) => {
    const { results, summary } = search(query);
    expect(results[0]).toMatchObject({ id: "adomas-mickevicius-english-club", match: "clarify" });
    expect(results[0].matchReason).toMatch(/цен|стоим/i);
    expect(results.filter(x => x.match === "alternative").map(x => x.agent).sort()).toEqual(["british_council", "usa_learns"]);
    expect(summary).toContain("Нет точных");
  });

  it.each([
    ["English speaking club", "adomas_mickevicius_library"],
    ["Английский для начинающих", "usa_learns"],
    ["Free Lithuanian courses", "vilnius_municipality"],
    ["Бесплатные курсы литовского языка", "vilnius_municipality"],
    ["Social support in Vilnius", "vilnius_municipality"],
    ["Социальная помощь", "vilnius_municipality"],
    ["Volunteering", "lithuanian_red_cross"],
    ["Волонтёрство", "lithuanian_red_cross"],
    ["Хочу стать добровольцем", "lithuanian_red_cross"],
    ["самостоятельно изучать английский с нуля", "usa_learns"],
    ["social benefits", "vilnius_municipality"],
  ])("ranks relevant publishers first: %s", (query, agent) => {
    expect(search(query).results[0]).toMatchObject({ agent, match: "exact" });
  });

  it("distinguishes the language of instruction and excludes volunteer work from support", () => {
    expect(search("English").results.map(x => x.language)).toHaveLength(3);
    expect(search("литовский").results.map(x => x.id)).toEqual(["vilnius-free-lithuanian-courses"]);
    expect(search("", "support").results.map(x => x.category)).toEqual(["Social support", "Social support", "Career support", "Family support", "Social support"]);
    expect(search("free volunteering").results[0].match).toBe("clarify");
    expect(search("Red Cross").results).toHaveLength(2);
  });

  it("handles unknown location, unknown subject and incomplete level evidence", () => {
    expect(search("English club in Kaunas").results.some(x => x.match === "exact")).toBe(false);
    expect(search("social support", "all", "Каунас").results.filter(x => x.match === "exact").map(x => x.id)).toEqual(["kursuok-career-compass"]);
    expect(search("курс испанского").results).toEqual([]);
    expect(search("beginner English").results.find(x => x.agent === "british_council")?.match).toBe("partial");
  });

  it("includes both needs and does not leak simulated data", () => {
    const { results } = search("Бесплатный английский и социальная поддержка");
    expect(results.some(x => x.category === "Social support")).toBe(true);
    expect(results.some(x => x.category === "English learning")).toBe(true);
    expect(searchOpportunities([{ ...catalog.opportunities[0], isSimulation: true }], "").results).toEqual([]);
  });

  it("keeps Cyrillic spelling and separates courses, materials and meetings", () => {
    expect(search("Найди онлайн курсы английского").results[0]?.agent).toBe("usa_learns");
    expect(search("English courses").results.find(x => x.agent === "adomas_mickevicius_library")?.match).toBe("alternative");
    expect(search("English courses").results.find(x => x.agent === "british_council")?.match).toBe("partial");
    expect(search("языковые курсы").results.some(x => x.agent === "vilnius_municipality")).toBe(true);
    expect(search("offline English").results[0]?.agent).toBe("adomas_mickevicius_library");
  });
  it("finds the new provider services by specific bilingual needs", () => {
    expect(search("бесплатная консультация по карьере").results.map(x => x.id)).toEqual(["kursuok-career-compass"]);
    expect(search("free family support").results.map(x => x.id)).toEqual(["vilnius-kopa-family-support"]);
  });

  it.each(["Help for foreigners in Vilnius", "Помощь для иностранцев в Вильнюсе", "социальная помощь мигрантам"])("finds explicit foreign-resident services: %s", query => {
    const results = search(query).results;
    expect(results.map(x => x.id)).toEqual([
      "vilnius-social-welfare-guidance", "lithuanian-red-cross-integration", "iom-micenter-integration",
    ]);
    expect(results.at(-1)?.criteria.join(" ")).toContain("third-country nationals");
  });

  it.each(["Training without UZT registration", "обучение без регистрации в UZT", "курсы без регистрации в службе занятости"])("preserves the unknown UZT requirement: %s", query => {
    const results = search(query).results;
    expect(results.some(x => x.id === "usa-learns-free-english-courses")).toBe(true);
    expect(results.every(x => x.match !== "exact")).toBe(true);
    expect(results.every(x => x.matchReason.includes("UZT"))).toBe(true);
  });

  it.each(["Russian-speaking opportunities", "возможности на русском языке"])("finds known Russian service languages: %s", query => {
    const results = search(query).results;
    expect(results[0]).toMatchObject({ id: "iom-micenter-integration", match: "exact" });
    expect(results.find(x => x.id === "vilnius-free-lithuanian-courses")?.match).toBe("clarify");
  });

  it.each(["English-speaking opportunities", "возможности на английском языке"])("separates English as a service language: %s", query => {
    const results = search(query).results;
    expect(results.find(x => x.id === "iom-micenter-integration")?.match).toBe("exact");
    expect(results.find(x => x.id === "kursuok-career-compass")?.match).toBe("exact");
    expect(results.find(x => x.id === "vilnius-social-welfare-guidance")?.match).toBe("clarify");
  });

  it("uses service language rather than study subject in courses in English and retains unknowns", () => {
    expect(search("English courses").results.some(x => x.id === "vilnius-free-lithuanian-courses")).toBe(false);
    expect(search("courses in English").results.find(x => x.id === "vilnius-free-lithuanian-courses")?.match).toBe("clarify");
  });

  it("does not confuse lack of registration with a provider account", () => {
    const results = search("English resources without an account").results;
    expect(results.find(x => x.id === "british-council-free-english")?.match).toBe("exact");
    expect(results.find(x => x.id === "usa-learns-free-english-courses")?.match).toBe("alternative");
  });

  it("keeps delivery languages with their respective requested topics", () => {
    const results = search("Russian-speaking support and English-speaking volunteering").results;
    expect(results.find(x => x.id === "iom-micenter-integration")?.match).toBe("exact");
    expect(results.find(x => x.id === "kursuok-career-compass")?.match).toBe("alternative");
    expect(results.find(x => x.id === "lithuanian-red-cross-volunteer")?.match).toBe("clarify");
  });

  it("does not apply foreign-resident eligibility to a separate English course request", () => {
    const results = search("free English classes and support for foreigners").results;
    expect(results.find(x => x.id === "usa-learns-free-english-courses")?.match).toBe("exact");
    expect(results.some(x => x.id === "iom-micenter-integration")).toBe(true);
    expect(results.some(x => x.id === "kursuok-career-compass")).toBe(false);
  });

  it("does not apply a second topic's registration constraints to English classes", () => {
    const results = search("free English classes and volunteering without registration").results;
    expect(results.find(x => x.id === "usa-learns-free-english-courses")?.match).toBe("exact");
    expect(results.find(x => x.id === "lithuanian-red-cross-volunteer")?.match).toBe("clarify");
    const uzt = search("free English classes and volunteering without UZT registration").results;
    expect(uzt.find(x => x.id === "usa-learns-free-english-courses")?.match).toBe("exact");
    expect(uzt.find(x => x.id === "lithuanian-red-cross-volunteer")?.matchReason).toContain("UZT");
  });
});

describe("verified opportunity search", () => {
  it("finds free English learning in Vilnius without treating an unpriced meetup as free", () => {
    const results = catalog.opportunities.filter((offer) => matchesOpportunitySearch(offer, "free English classes in Vilnius"));
    expect(results.map((offer) => offer.id)).toEqual(["british-council-free-english", "usa-learns-free-english-courses","openlearn-english-1","openlearn-english-2"]);
  });

  it("finds official local social support without claiming eligibility", () => {
    const results = catalog.opportunities.filter((offer) => matchesOpportunityCategory(offer, "support") && matchesOpportunitySearch(offer, "social support Vilnius"));
    expect(results.map((offer) => offer.id)).toContain("vilnius-social-welfare-guidance");
    expect(results.find((offer) => offer.id === "vilnius-social-welfare-guidance")?.criteria.join(" ")).toContain("depends on legal status");
  });

  it("returns only source-linked real entries, with simulation marked false", () => {
    expect(catalog.opportunities.length).toBeGreaterThanOrEqual(5);
    expect(catalog.opportunities.every((offer) => offer.isSimulation === false && /^https:\/\//.test(offer.sourceUrl) && /^\d{4}-\d{2}-\d{2}$/.test(offer.checkedAt))).toBe(true);
  });
});

it("applies standalone constraints to every topic",()=>{
  const run = (q:string)=>searchOpportunities(catalog.opportunities,q).results;
  expect(run("не зарегистрирована в UZT, переподготовка и поддержка").find(x=>x.id==="kursuok-uzt")?.status).toBe("CONDITION_CONFLICT");
  expect(run("free, online only, English courses and volunteering").find(x=>x.id==="lithuanian-red-cross-volunteer")?.match).toBe("clarify");
});

describe("additional phrasing and evidence topics",()=>{
  it.each([
    ["Upcoming programmes","discovereu-spring-2027"],
    ["What opens soon?","discovereu-spring-2027"],
    ["Is there any English tuition at no cost?","usa-learns-free-english-courses"],
    ["Look for free English lessons","usa-learns-free-english-courses"],
    ["Нужна юридическая помощь","vilnius-primary-legal-aid"],
    ["free budgeting course","openlearn-money"],
    ["Хочу финансовую грамотность","openlearn-money"],
    ["digital safety","openlearn-digital-safety"],
    ["Цифровая безопасность","openlearn-digital-safety"],
    ["grant for students","erasmus-study"],
  ])("%s", (query,id)=>{
    expect(searchOpportunities(catalog.opportunities,query).results[0]?.id).toBe(id);
  });
});

describe("related directory matches", () => {
  const find = (q: string) => searchOpportunities(catalog.opportunities, q).results;
  it("keeps a named provider without guaranteeing unsupported conditions", () => {
    const rows = find("Online career guidance via Kursuok");
    expect(rows[0]?.id).toBe("kursuok-career-compass");
    expect(rows[0]?.match).toBe("clarify");
    expect(rows[0]?.matchReason).toBeTruthy();
    expect(find("Online career guidance via Kursuok in Atlantis")).toEqual([]);
  });
  it("does not claim employer participation or substitute excluded options", () => {
    expect(find("Переподготовка с работодателем").some(x=>x.match==="exact")).toBe(false);
    const rows = find("CV feedback, not a CV builder");
    expect(rows.some(x=>x.id==="ihv-career")).toBe(true);
    expect(rows.some(x=>x.id==="europass-profile")).toBe(false);
    expect(find("no dog walking")).toEqual([]);
  });
});

it("does not claim exact current terms for expired or conflicting evidence",()=>{
  const row=catalog.opportunities[0];
  for (const issue of [{nextCheckAt:"2000-01-01"},{reviewRequired:true}]) {
    const result=searchOpportunities([{...row,...issue}],"British Council").results[0];
    expect(result).toMatchObject({reviewDue:true,enrollment:"UNKNOWN",status:"UNKNOWN",match:"clarify"});
    expect(result.matchReason).toContain("review due");
    expect(result.checkedAt).toBe(row.checkedAt);
  }
});

it("resolves multilingual municipal profiles without broadening unknown queries",()=>{
  const search=(city:string)=>searchOpportunities(catalog.opportunities,"","all",city).results;
  expect(search("Wilno, LT")).toEqual(search("Vilnius"));
  expect(search("Warszawa, PL")).toEqual(search("Berlin"));
  expect(search("Vilnius, DE")).toEqual(search("Berlin"));
});
