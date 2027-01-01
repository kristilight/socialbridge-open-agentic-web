export const liveTopics = ["english", "learning", "support", "volunteering", "russian", "career", "family"] as const;
export type LiveTopic = typeof liveTopics[number];
type Pathway = { project:string; organisation:string; funding:"travel"|"unknown"; window:"published"|"closed"|"unknown"; deadline:string };
export type LiveLead = { pathway?: Pathway; title: string; url: string; source: string; status: "lead"; publishedAt?: string; sourceLanguage?: string };
export type LiveResult = {
  liveWebSearch: true; simulated: false; searchedAt: string; topic: LiveTopic;
  snapshot?: {retrievedAt:string; sources:string[]; results:LiveLead[]};
  results: LiveLead[]; sources: Array<{ source: string; status: "ok" | "unavailable"; count: number }>;
};
const origins = new Set(["https://foreigners.vilnius.lt", "https://www.kursuok.lt", "https://redcross.lt", "https://lnb.lt", "https://vilnius.lt", "https://uzt.lt", "https://socmin.lrv.lt", "https://eures.europa.eu", "https://youth.europa.eu"]);

export function inferLiveTopic(query: string): LiveTopic {
  const text = query.toLowerCase();
  if (/uzt|career|работ|карьер/.test(text)) return "career";
  if (/volunteer|волонт|добровол|savanor|bénévolat|wolontariat|voluntariado|volontariato|voluntariat|ehrenamt|freiwilligenarbeit|\besc\b/.test(text)) return "volunteering";
  if (/family|семь|семей|родител/.test(text)) return "family";
  if (/russian|русск/.test(text)) return "russian";
  if (/support|foreign|integration|help|помощ|поддерж|иностран|интеграц/.test(text)) return "support";
  if (/english|англ/.test(text)) return "english";
  return "learning";
}

export async function searchOfficialSources(topic: LiveTopic, signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<LiveResult> {
  if (!liveTopics.includes(topic)) throw new Error("Invalid search topic.");
  const response = await fetchImpl("/api/search?topic=" + topic, { method: "GET", signal, cache: "no-store", credentials: "omit", redirect: "error" });
  if (!response.ok) throw new Error("Publication search is unavailable. The search failed before it could check for publications. Whether any leads exist is unknown. Enrollment is unknown.");
  const data = await response.json() as LiveResult;
  if (data.liveWebSearch !== true || data.simulated !== false || data.topic !== topic ||
    !Number.isFinite(Date.parse(data.searchedAt)) || !Array.isArray(data.results) || !Array.isArray(data.sources)) {
    throw new Error("Invalid official search response.");
  }
  const results = data.results.filter(item => {
    try {
      const url = new URL(item.url);
      const path=item.pathway;
      if(path!==undefined){
        if(!path || topic!=="volunteering" || !/^https:\/\/youth\.europa\.eu\/solidarity\/opportunity\/\d+_en$/.test(item.url) ||
          !/^20\d\d-\d-LT\d\d-ESC51-VTJ-\d{9}$/.test(path.project) ||
          typeof path.organisation!=="string" || !path.organisation.trim() || path.organisation.length>160 ||
          !["travel","unknown"].includes(path.funding) || !["published","closed","unknown"].includes(path.window) ||
          typeof path.deadline!=="string" || (path.deadline && (!/^20\d\d-\d\d-\d\d$/.test(path.deadline) ||
          new Date(path.deadline).toISOString().slice(0,10)!==path.deadline)) ||
          (path.window==="published" && !(Date.parse(path.deadline)>Date.parse(data.searchedAt)+14*3600000)))return false;
      }
      return item.status === "lead" && origins.has(url.origin) && !url.username && !url.password &&
        typeof item.title === "string" && item.title.length > 0 && typeof item.source === "string";
    } catch { return false; }
  });
  if (results.length !== data.results.length ||
    data.sources.some(source => typeof source.source !== "string" || !["ok", "unavailable"].includes(source.status) ||
      !Number.isInteger(source.count) || source.count < 0)) throw new Error("Invalid official search entry.");
  if(data.snapshot!==undefined){
    const saved=data.snapshot;
    const hosts:Record<string,string>={
      "Vilnius":"vilnius.lt","Foreigners in Vilnius":"foreigners.vilnius.lt",
      "Socialinės apsaugos ir darbo ministerija":"socmin.lrv.lt","Užimtumo tarnyba":"uzt.lt"
    };
    const age=Date.parse(data.searchedAt)-Date.parse(saved?.retrievedAt);
    if(!Number.isFinite(age)||age<0||age>=7*86400000||!Array.isArray(saved.sources)||
      !saved.sources.every(name=>Object.hasOwn(hosts,name)&&data.sources.some(s=>s.source===name&&s.status==="unavailable"))||
      !Array.isArray(saved.results)||saved.results.some(item=>{
        const url=new URL(item.url);
        return !saved.sources.includes(item.source)||url.origin!=="https://"+hosts[item.source]||
          url.username||url.password||item.status!=="lead"||typeof item.title!=="string"||!item.title.trim();
      }))throw Error("Invalid saved publication");
  }
  return { ...data, results };
}

export function liveSearchAction(args: Record<string, unknown>, context?: {signal?: AbortSignal}) {
  if (typeof args.topic !== "string" || !liveTopics.includes(args.topic as LiveTopic)) throw new Error("Invalid search topic.");
  return searchOfficialSources(args.topic as LiveTopic, context?.signal);
}
