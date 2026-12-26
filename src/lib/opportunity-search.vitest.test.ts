import { describe, expect, it } from "vitest";
import catalog from "../../data/verified-opportunities.json";
import { matchesOpportunityCategory, matchesOpportunitySearch, searchOpportunities } from "./opportunity-search.mjs";

describe("verified opportunity search", () => {
  it("finds free English learning in Vilnius without treating an unpriced meetup as free", () => {
    const query = "free English classes in Vilnius";
    // LearnEnglish's "Is LearnEnglish a course?" FAQ explicitly distinguishes the free materials from classes.
    const { results } = searchOpportunities(catalog.opportunities, query);
    expect(results.map(x => [x.id, x.match])).toEqual([
      ["usa-learns-free-english-courses", "exact"],
      ["british-council-free-english", "partial"],
      ["adomas-mickevicius-english-club", "alternative"],
    ]);
    expect(results[2].matchReason).toContain("price");
    expect(catalog.opportunities.filter(x => matchesOpportunitySearch(x, query)).map(x => x.id)).toEqual(["usa-learns-free-english-courses"]);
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

const search = (query: string, filter = "all", city = "Vilnius") =>
  searchOpportunities(catalog.opportunities, query, filter, city, "ru");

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
