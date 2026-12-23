import records from "../../data/scout-signals.json";
import catalog from "../../data/verified-opportunities.json";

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
  catalogId?: string;
};

export const scoutGroups: ScoutGroup[] = ["act", "watch", "clarify"];
export const scoutSignals = records as ScoutSignal[];
const normalize = (value: string) => value.toLowerCase().replaceAll("ё", "е").normalize("NFC");
const ignore = /^(find|free|in|for|a|the|of|want|need|looking|i|me|live|living|am|and|vilnius|lithuania|please|can|where|я|живу|проживаю|найти|найди|ищу|мне|нужн\p{L}*|хочу|в|на|для|и|где|можно|получить|пожалуйста|вильнюс\p{L}*|литв\p{L}*|бесплат\p{L}*)$/u;
const stems: Array<[RegExp, string]> = [
  [/^(англ|english)/, "english"], [/^(литов|lithuanian)/, "lithuanian"],
  [/^(кур[с]|course|class|lesson)/, "course"], [/^(обуч|learn|train)/, "learning"],
  [/^(сем[ьей]|family|parent|родител)/, "family"], [/^(работ|employment|job|карьер|career)/, "career"],
  [/^(поддерж|помощ|социал|support|social|help)/, "support"],
  [/^(интеграц|integrat|inclus)/, "integration"], [/^(язык|language)/, "language"],
  [/^(практи|practice|клуб|club)/, "practice"], [/^(грант|grant|финансирован|funding)/, "funding"],
];
const stem = (word: string) => stems.find(([pattern]) => pattern.test(word))?.[1] ?? word;

export function searchScout(query: string, group: ScoutGroup | "all" = "all") {
  const normalized = normalize(query);
  const tokens = normalized.match(/[\p{L}\d]+/gu) ?? [];
  const vilnius = tokens.some(word => /^(vilnius$|вильнюс)/.test(word));
  const national = tokens.some(word => /^(lithuania$|литв)/.test(word));
  const online = tokens.some(word => /^(online$|remote$|онлайн|дистанц)/.test(word));
  const onsite = tokens.some(word => /^(onsite$|offline$|очно|очн|лично)/.test(word));
  const parsed = normalized.replace(/\bin[- ]person\b/g, "onsite").split(/(?<!\p{L})(?:and|и)(?!\p{L})/u).map(clause => {
    const words = clause.match(/[\p{L}\d]+/gu) ?? [];
    return {
      free: words.some(word => /^(free$|бесплат)/.test(word)),
      terms: words.filter(word => !ignore.test(word) && !/^(online$|remote$|onsite$|offline$|онлайн|дистанц|очно|очн|лично)/.test(word)).map(stem),
    };
  });
  const globalFree = parsed.some(clause => clause.free && !clause.terms.length);
  const clauses = parsed.filter(clause => clause.terms.length);
  return scoutSignals.filter(item => {
    if (group !== "all" && item.group !== group) return false;
    if (globalFree && item.cost !== "free") return false;
    if (vilnius && item.region !== "vilnius") return false;
    if (national && !vilnius && item.region !== "lithuania") return false;
    if (online && !["online", "both"].includes(item.format)) return false;
    if ((onsite || /\bin[- ]person\b/.test(normalized)) && !["onsite", "both"].includes(item.format)) return false;
    const tags = item.keywords.flatMap(word => normalize(word).match(/[\p{L}\d]+/gu) ?? []).map(stem);
    return !clauses.length || clauses.some(clause =>
      (!clause.free || item.cost === "free") &&
      clause.terms.every(term => tags.some(tag => tag === term || (term.length >= 4 && tag.startsWith(term)))));
  }).sort((a, b) => scoutGroups.indexOf(a.group) - scoutGroups.indexOf(b.group) ||
    Number(b.region === "vilnius") - Number(a.region === "vilnius"));
}

export function scoutAction(args: Record<string, unknown>) {
  const { query = "", group = "all", language = "en" } = args;
  if (typeof query !== "string" || query.length > 300 ||
      typeof group !== "string" || !["all", ...scoutGroups].includes(group) ||
      (language !== "en" && language !== "ru")) throw new Error("Invalid Scout search options.");
  return {
    liveWebSearch: false, simulated: false,
    notice: language === "ru" ? "Датированные сведения. Набор и право на услугу не гарантированы." :
      "Dated evidence. Intake and individual eligibility are unconfirmed.",
    results: searchScout(query, group as ScoutGroup | "all").map(item => ({
      ...item, title: item.title[language], summary: item.summary[language], next: item.next[language],
      evidence: item.evidence.map(source => ({ ...source, fact: source.fact[language] })),
    })),
  };
}

export function validateScout(signals: ScoutSignal[] = scoutSignals) {
  const errors: string[] = [];
  const ids = new Set<string>();
  const date = /^\d{4}-\d{2}-\d{2}$/;
  for (const signal of signals) {
    const fail = (reason: string) => errors.push(signal.id + ": " + reason);
    if (ids.has(signal.id)) fail("duplicate ID");
    ids.add(signal.id);
    if (!scoutGroups.includes(signal.group)) fail("unknown group");
    if (!["online", "onsite", "both", "unknown"].includes(signal.format)) fail("unknown format");
    if (!date.test(signal.checkedAt) || !date.test(signal.reviewBy) || signal.reviewBy < signal.checkedAt) fail("invalid review dates");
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
