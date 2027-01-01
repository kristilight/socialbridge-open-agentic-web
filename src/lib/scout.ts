import {catalogProof,fundingReference,projectPattern,procurementKeys} from "./trail.mjs";
import {freshness} from "./freshness.mjs";
import records from "../../data/scout-signals.json";
import catalog from "../../data/verified-opportunities.json";
import {parseOpportunityQuery, searchOpportunities} from "./opportunity-search.mjs";

type Copy = { en: string; ru: string };
export type ScoutGroup = "act" | "watch" | "clarify";
export type ScoutLanguage = keyof Copy;
export type ScoutSignal = {
  id: string;
  group: ScoutGroup;
  stage: string;
  region: string;
  format: "online" | "onsite" | "both" | "unknown";
  title: Copy;
  summary: Copy;
  next: Copy;
  cost: string;
  keywords: string[];
  evidence: Array<{ kind: string; url: string; fact: Copy }>;
  checkedAt: string;
  reviewBy: string;
  nextCheckAt?: string;
  registrationDeadline?: string;
  deadline?: string;
  reviewRequired?: boolean;
  catalogId?: string;
  projectId?: string;
  executor?: string;
  effectiveAt?: string;
  endsAt?: string;
};

export const scoutGroups: ScoutGroup[] = ["act", "watch", "clarify"];
export const scoutSignals = (records as ScoutSignal[]).map(signal=>
  signal.catalogId && !catalogProof(signal,catalog.opportunities)
    ? {...signal,catalogId:undefined,reviewRequired:true} : signal);
// Project only reviewed facts into the directory matcher. A watch item
// never becomes a directory offer and cannot inherit an open intake.
function indexSignal(signal: ScoutSignal) {
  const linked = catalog.opportunities.find(row=>row.id === signal.catalogId);
  const tags = signal.keywords;
  const facets = linked ? [linked.facets] : [
    ...(tags.includes("support") || tags.includes("career") ? [{
      topic:"support", kind:tags.includes("career") ? "career" : "integration",
      theme:tags.includes("legal") ? "legal" : undefined,
    }] : []),
    ...(tags.some(tag=>["learning","training","language","course"].includes(tag)) ? [{
      topic:"course", kind:tags.includes("club") ? "club" : tags.includes("job-search") ? "jobTraining" : "course",
      subject:tags.includes("lithuanian") ? "lithuanian" : "",
      theme:tags.includes("digital") ? "digitalSkills" : undefined,
    }] : []),
  ];
  return facets.map(f=>({
    signal, checkedAt:signal.checkedAt, reviewBy:signal.reviewBy, nextCheckAt:signal.nextCheckAt,
    registrationDeadline:signal.registrationDeadline, deadline:signal.deadline, reviewRequired:signal.reviewRequired,
    id:signal.id, isSimulation:false, provider:linked?.provider ?? signal.executor,
    title:[signal.title.en,signal.title.ru, ...tags].join(" "),
    category:linked?.category ?? "", place:signal.region,
    facets:{ ...f, foreignResidentTarget:linked?.facets.foreignResidentTarget ?? tags.includes("foreigners"),
      format:signal.format, freePublished:signal.cost==="free",
      enrollment:signal.group==="act" ? linked?.facets.enrollment : "UNKNOWN" }
  }));
}
const index = scoutSignals.flatMap(indexSignal);

export function searchScout(query: string, group: ScoutGroup | "all" = "all", language: ScoutLanguage="en",
  filter="all", city="Vilnius") {
  const notice=/(?<![\p{L}\d])(?:noticeId|resourceId|documentId)=\d{6,12}(?![\p{L}\d])/giu;
  const keys=query.match(notice)??[];
  if(keys.length>1)return [];
  const requestedKey=keys[0]?.toLowerCase();
  if(requestedKey)query=query.replace(notice," ").trim();
  const codes=query.match(projectPattern)??[];
  if(codes.length>1)return [];
  const code=codes[0]?.toUpperCase();
  if(code)query=query.replace(projectPattern," ").trim();
  const {required} = parseOpportunityQuery(query);
  const national = required.includes("lithuania");
  const scoped = index.filter(({signal})=>
    (!requestedKey || procurementKeys(signal).some(key=>key.toLowerCase()===requestedKey)) &&
    (!code || fundingReference(signal)?.id===code) &&
    (group==="all" || group===signal.group) &&
    (!required.includes("vilnius") || signal.region==="vilnius") &&
    (!national || required.includes("vilnius") || signal.region==="lithuania"));
  const ru=language==="ru";
  return searchOpportunities(scoped,query,filter,city,language,{confirmedOnly:true}).results.map(row=>{
    const item=row.signal;
    const linked=catalog.opportunities.find(entry=>entry.id===item.catalogId);
    const reviewDue=row.reviewDue || !!freshness(item).reason || !!(linked && freshness(linked).reason);
    const unconfirmed=item.group!=="act" || reviewDue;
    const match=unconfirmed && row.match==="exact" ? "clarify" : row.match;
    const note=reviewDue && !row.reviewDue ? (ru?"Пора перепроверить источник.":"Source review due.") :
      item.group!=="act" ? (ru?"Набор не подтверждён.":"Intake unconfirmed.") : "";
    const reason=[row.matchReason,note].filter(Boolean).join(" ") ||
      (ru?"Условия совпадают с описанием услуги. Уточните наличие мест.":"Service details match. Confirm availability.");
    return {...item,fundingCode:fundingReference(item)?.id,procurementKeys:procurementKeys(item),match,matchReason:reason,reviewDue,intake:item.stage==="closed"?"CLOSED":"UNKNOWN"};
  }).sort((a,b)=>scoutGroups.indexOf(a.group)-scoutGroups.indexOf(b.group) ||
    Number(b.region==="vilnius")-Number(a.region==="vilnius"));
}

export function scoutAction(args: Record<string, unknown>) {
  const { query = "", group = "all", language = "en", interest="all",city="Vilnius",...extra } = args;
  if (typeof query !== "string" || query.length > 300 ||
      typeof city!=="string" || !city.trim() || city.length>80 || Object.keys(extra).length ||
      typeof interest!=="string" || !["all","learning","support","volunteering"].includes(interest) ||
      typeof group !== "string" || !["all", ...scoutGroups].includes(group) ||
      (language !== "en" && language !== "ru")) throw new Error("Invalid Scout search options.");
  return {
    liveWebSearch: false, simulated: false,
    notice: language === "ru" ? "Датированные сведения. Набор и право на услугу не гарантированы." :
      "Dated evidence. Intake and individual eligibility are unconfirmed.",
    results: searchScout(query, group as ScoutGroup | "all", language, interest,city).map(item => ({
      providerUrl:item.evidence.filter(source=>source.kind==="provider").at(-1)?.url,
      ...item, title: item.title[language], summary: item.summary[language], next: item.next[language],
      evidence: item.evidence.map(source => ({ ...source, fact: source.fact[language] })),
    })),
  };
}

export function validateScout(signals: ScoutSignal[] = records as ScoutSignal[]) {
  const errors: string[] = [];
  const ids = new Set<string>();
  const projects = new Set<string>();
  const date = /^\d{4}-\d{2}-\d{2}$/;
  for (const signal of signals) {
    const fail = (reason: string) => errors.push(signal.id + ": " + reason);
    if (ids.has(signal.id)) fail("duplicate ID");
    ids.add(signal.id);
    if (signal.projectId) {
      if (projects.has(signal.projectId)) fail("duplicate project");
      projects.add(signal.projectId);
      if (!signal.executor || !signal.effectiveAt || !signal.endsAt || signal.effectiveAt>signal.endsAt ||
          !signal.evidence.some(source=>source.kind==="funding")) fail("incomplete project");
    }
    if (!scoutGroups.includes(signal.group)) fail("unknown group");
    if (!["online", "onsite", "both", "unknown"].includes(signal.format)) fail("unknown format");
    if (!date.test(signal.checkedAt) || !date.test(signal.reviewBy) || signal.reviewBy < signal.checkedAt) fail("invalid review dates");
    if (signal.catalogId && !catalogProof(signal,catalog.opportunities)) fail("unsubstantiated directory link");
    if (!signal.evidence.length) fail("missing evidence");
    if (signal.group === "act" && (signal.stage !== "service" ||
      !signal.evidence.some(source => source.kind === "provider") ||
      !catalog.opportunities.some(offer => offer.id === signal.catalogId && offer.isSimulation === false))) fail("actionable service requires provider and directory record");
    if (signal.cost === "free" && !signal.evidence.some(source => ["provider", "announcement"].includes(source.kind))) fail("price requires participant-facing evidence");
    if (signal.group === "act" && signal.cost === "funding_closed") fail("closed funding cannot be actionable");
    for (const source of signal.evidence) {
      try {
        const url = new URL(source.url);
        if (url.protocol !== "https:" || url.username || url.password) fail("unsafe source link");
      } catch { fail("invalid source URL"); }
      if (!source.fact.en || !source.fact.ru) fail("missing evidence translation");
    }
    if (!signal.title.en || !signal.title.ru || !signal.next.en || !signal.next.ru) fail("missing translation");
  }
  return errors;
}
