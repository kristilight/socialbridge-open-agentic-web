import { describe, expect, it, vi } from "vitest";
import { scoutAction, scoutSignals, searchScout, validateScout } from "./scout";

describe("Scout evidence and matching", () => {
  it("keeps all reviewed evidence structurally valid", () => {
    expect(validateScout()).toEqual([]);
    expect(new Set(scoutSignals.map(item => item.id)).size).toBe(scoutSignals.length);
  });
  it("keeps actual services separate from funding and procurement", () => {
    expect(searchScout("", "act").map(item => item.id)).toEqual(["kopa-family-support","vcb-digital-skills", "career-compass"]);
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
    for (const q of ["Lithuania online","в Литве онлайн","nuotolinis Lietuvoje"])
      expect(searchScout(q).map(item=>item.id)).toEqual(["career-compass"]);
    expect(searchScout("Lithuanian").every(item=>item.region==="vilnius")).toBe(true);
  });
  it("keeps registry projects distinct from provider services",()=>{
    expect(searchScout("youth employment").map(x=>x.id)).toEqual(["vilnius-youth-digital"]);
    expect(searchScout("job training for foreigners")[0]?.id).toBe("vilnius-job-training-tender");
    for (const q of ["free language courses","бесплатные языковые курсы"])
      expect(searchScout(q).map(x=>x.id)).toEqual(["vilnius-lithuanian-january-2027","vilnius-language-cafes"]);
    const youth=searchScout("youth in Vilnius");
    expect(youth.map(x=>x.projectId)).toEqual(["11-586-K-0006","11-585-K-0008"]);
    expect(youth.every(x=>x.group==="watch" && x.match==="clarify" && x.cost==="unknown")).toBe(true);
    expect(searchScout("free youth in Vilnius")).toEqual([]);
    expect(searchScout("Naujininkai")[0].evidence.map(e=>e.kind)).toEqual(["funding","provider"]);
    expect(validateScout([youth[0],{...youth[0],id:"copy"}])).toContain("copy: duplicate project");
  });
  it("shares multilingual constraints and preserves uncertainty about registration",()=>{
    for (const query of ["Free digital skills in Vilnius","Бесплатные компьютерные курсы в Вильнюсе","Nemokami skaitmeninio raštingumo mokymai Vilniuje"]){
      expect(scoutAction({query,interest:"learning"}).results.map(row=>row.id)).toEqual(["vcb-digital-skills"]);
      expect(scoutAction({query,interest:"support"}).results).toEqual([]);
    }
    for (const query of ["Digital skills without mandatory UZT registration","Цифровые навыки без обязательной регистрации UZT"]){
      expect(searchScout(query)[0]).toMatchObject({catalogId:"vcb-digital-skills",match:"clarify",matchReason:expect.stringContaining("UZT")});
    }
    expect(searchScout("Digital skills in Russian")[0].match).toBe("clarify");
    expect(searchScout("Digital skills preferably online")[0].matchReason).toContain("preferences");
    expect(searchScout("Digital skills online only")).toEqual([]);
    expect(()=>scoutAction({query:"youth",interest:"all",extra:true})).toThrow();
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

it("honors a signal conflict and its own earlier deadline even with a current linked entry",()=>{
  const signal=scoutSignals.find(s=>s.id==="vcb-digital-skills")!;
  const original={...signal};
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-12-30T12:00Z"));
    for (const fields of [{reviewRequired:true},{deadline:"2026-12-30T18:00Z"},{nextCheckAt:"2026-12-30"}]) {
      Object.assign(signal,fields);
      expect(scoutAction({query:"free digital skills"}).results[0]).toMatchObject({
        id:signal.id,reviewDue:true,match:"clarify",intake:"UNKNOWN"
      });
      delete signal.reviewRequired;
      delete signal.deadline;
      delete signal.nextCheckAt;
    }
  } finally {Object.assign(signal,original);vi.useRealTimers()}
});

it("keeps a dated service visible without an exact match when its review falls due",()=>{
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2027-01-11T23:59:59Z"));
    expect(searchScout("free digital skills")[0]).toMatchObject({reviewDue:false,match:"exact"});
    vi.setSystemTime(new Date("2027-01-12T00:00:00Z"));
    for (const language of ["en","ru"] as const) {
      const row=searchScout("free digital skills","all",language)[0];
      const result=scoutAction({query:"free digital skills",language}).results[0];
      expect(result).toMatchObject({id:row.id,reviewDue:true,match:"clarify",intake:"UNKNOWN",matchReason:row.matchReason});
      expect(row.matchReason).toMatch(/review due|перепроверить/);
    }
  } finally {vi.useRealTimers()}
});

describe("exact funding references",()=>{
  it("keeps the five PMIF activities separate",()=>{
    const rows=searchScout("pmif-2.01-v-03-16");
    expect(rows).toHaveLength(5);
    expect(rows.every(x=>x.intake==="UNKNOWN" && x.match!=="exact")).toBe(true);
    expect(rows.filter(x=>x.evidence.some(e=>e.kind==="award"))).toHaveLength(1);
    expect(searchScout("PMIF-2.01-V-03-16","act")).toEqual([]);
    expect(searchScout("PMIF-2.01-V-03-16 free job")).toEqual([]);
    expect(searchScout("PMIF-2.01-V-03-160")).toEqual([]);
    expect(searchScout("11-586-K-0006 11-585-K-0008")).toEqual([]);
    expect(scoutAction({query:"07-007-P-0001"}).results.map(x=>x.id)).toEqual(["kopa-family-support"]);
  });
  it("does not propagate an award or link conflicting evidence",async()=>{
    const {projectRoutes,fundingReference}=await import("./trail.mjs");
    const a=scoutSignals.find(s=>s.id==="vilnius-job-training-tender")!;
    expect(projectRoutes(a,scoutSignals)).toHaveLength(4);
    expect(fundingReference({...a,projectId:"11-585-K-0008"})).toBeNull();
    expect(projectRoutes(a,[{...a,id:"other",evidence:a.evidence.map(e=>({...e,url:"https://example.org/"}))}])).toEqual([]);
  });
});

it("resolves official procurement keys without conflating notices with awards",()=>{
  const results=scoutAction({query:"noticeId=9861533 PMIF-2.01-V-03-16"}).results;
  expect(results.map(x=>x.id)).toEqual(["vilnius-job-training-tender"]);
  expect(results[0].intake).toBe("UNKNOWN");
  expect(searchScout("documentId=9969473").map(x=>x.id)).toEqual(["vilnius-literacy-training-tender"]);
  expect(searchScout("resourceId=7691421").map(x=>x.id)).toEqual(["vilnius-lithuanian-january-2027"]);
  expect(searchScout("noticeId=7691421")).toEqual([]);
  expect(searchScout("noticeId=9861533 07-007-P-0001")).toEqual([]);
  expect(searchScout("noticeId=9861533 free job")).toEqual([]);
});
