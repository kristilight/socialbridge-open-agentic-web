import { describe, expect, it } from "vitest";
import catalog from "../../data/verified-opportunities.json";
import { matchesOpportunityCategory, matchesOpportunitySearch } from "./opportunity-search.mjs";

describe("verified opportunity search", () => {
  it("finds free English learning in Vilnius without treating an unpriced meetup as free", () => {
    const results = catalog.opportunities.filter((offer) => matchesOpportunitySearch(offer, "free English classes in Vilnius"));
    expect(results.map((offer) => offer.id)).toEqual(["british-council-free-english", "usa-learns-free-english-courses"]);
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
