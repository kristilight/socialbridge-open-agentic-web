import { describe, expect, it } from "vitest";
import { scoutAction, scoutSignals, searchScout, validateScout } from "./scout";

describe("Scout evidence and matching", () => {
  it("keeps all reviewed evidence structurally valid", () => {
    expect(validateScout()).toEqual([]);
    expect(new Set(scoutSignals.map(item => item.id)).size).toBe(scoutSignals.length);
  });
  it("keeps actual services separate from funding and procurement", () => {
    expect(searchScout("", "act").map(item => item.id)).toEqual(["kopa-family-support", "career-compass"]);
    expect(searchScout("job", "watch").map(item => item.id)).toContain("vilnius-job-training-tender");
    expect(searchScout("free job").map(item => item.id)).not.toContain("vilnius-job-training-tender");
    expect(searchScout("career and free").map(item => item.id)).toEqual(["career-compass"]);
    expect(searchScout("free and career").map(item => item.id)).toEqual(["career-compass"]);
    expect(searchScout("free English course")).toEqual([]);
    expect(searchScout("бесплатные курсы английского")).toEqual([]);
    const combined = searchScout("Я живу в Вильнюсе и ищу бесплатные курсы английского и социальную помощь");
    expect(combined.some(item => item.id === "kopa-family-support")).toBe(true);
    expect(combined.some(item => item.id === "vilnius-lithuanian-january-2027")).toBe(false);
    expect(searchScout("career Vilnius").every(item => item.region === "vilnius")).toBe(true);
    expect(searchScout("online career").map(item => item.id)).toEqual(["career-compass"]);
    expect(searchScout("карьера онлайн").map(item => item.id)).toEqual(["career-compass"]);
  });
  it("matches bilingual topics and keeps dates and evidence in the browser action", () => {
    expect(searchScout("семья").map(item => item.id)).toEqual(searchScout("family").map(item => item.id));
    const result = scoutAction({query:"карьера",language:"ru"});
    expect(result.liveWebSearch).toBe(false);
    expect(result.simulated).toBe(false);
    expect(result.results[0].title).toContain("карьер");
    expect(result.results[0].evidence[0].url).toMatch(/^https:/);
    expect(() => scoutAction({query:123})).toThrow();
    expect(() => scoutAction({group:"open"})).toThrow();
  });
  it("rejects promoting funding to an actionable service or free price", () => {
    const signal = scoutSignals.find(item => item.stage === "funding")!;
    expect(validateScout([{...signal,group:"act",cost:"free"}])).toHaveLength(2);
    expect(validateScout([{...signal,evidence:[{kind:"funding",url:"javascript:alert(1)",fact:{en:"x",ru:"x"}}]}])).toHaveLength(1);
    expect(validateScout([signal,signal])).toContain(signal.id + ": duplicate ID");
  });
});
