import {publicationBackup} from "../src/lib/publication-backup.mjs";
import {latestSnapshot} from "../src/lib/publication-feed.mjs";
import {failureCode,rejectedResponse} from "../src/lib/source-failure.mjs";
// Public, keyless search of official providers. Only a fixed topic is accepted;
// no visitor utterance, location, profile, cookies or credentials go upstream.
import {searchInstitutions} from "../src/lib/public-sources.mjs";
const MAX_SOURCE_BYTES = 128 * 1024;
const MAX_SOURCE_RESULTS = 4;
const SOURCE_TIMEOUT_MS = 6500;
const CACHE_MS = 60_000;

const providers = [
  { source: "Foreigners in Vilnius", origin: "https://foreigners.vilnius.lt" },
  { source: "Kursuok", origin: "https://www.kursuok.lt" },
  { source: "Lithuanian Red Cross", origin: "https://redcross.lt" },
];
const library = {
  source: "National Library of Lithuania",
  origin: "https://lnb.lt",
  feed: "https://lnb.lt/en/news?format=feed&type=rss",
};

const topics = {
  english: {
    queries: ["English", "anglų", "anglų"],
    match: /english|anglų|angl[ių]|англ/iu,
  },
  learning: {
    queries: ["language", "mokymai", "mokymai"],
    match: /language|learn|education|course|training|english discussion club|mokym|kalb|kurs(?!uo)|šviet|образован|обуч|язык|курс|навчан/iu,
  },
  support: {
    queries: ["integration", "finansavimas", "integracija"],
    match: /support|help|counsel|consult|benefit|integration|orientat|funding|param|pagalb|integracij|konsult|finansav|помощ|поддерж|консультац|интеграц|ориентац|допомог/iu,
  },
  volunteering: {
    queries: ["volunteer", "savanorystė", "savanorystė"],
    match: /volunt|savanor|волонт|добровол/iu,
  },
  russian: {
    queries: ["Russian", "rusų", "rusų"],
    match: /russian|rusų|rusu|русск|російськ/iu,
  },
  career: {
    queries: ["employment", "karjeros", "darbas"],
    match: /career|job|employment|karjer|darb(?!ininkų g\.)|работ|трудоустрой|карьер|робот/iu,
  },
  family: {
    queries: ["family", "šeima", "šeima"],
    match: /famil|child|parent|šeim|vaik|семь|семей|дет[иес]|родител|сім'|діт/iu,
  },
};

export function parseTopicRequest(request) {
  if (request?.method !== "GET") return { error: "method_not_allowed", status: 405 };
  if (typeof request.url !== "string" || !request.url.startsWith("/")) {
    return { error: "invalid_topic", status: 400 };
  }
  let url;
  try { url = new URL(request.url, "http://local.invalid"); }
  catch { return { error: "invalid_topic", status: 400 }; }
  const entries = Array.from(url.searchParams.entries());
  if (url.origin !== "http://local.invalid" || url.pathname !== "/api/search" || url.hash ||
      entries.length !== 1 || entries[0][0] !== "topic" || !Object.hasOwn(topics, entries[0][1])) {
    return { error: "invalid_topic", status: 400 };
  }
  if (request.headers?.["transfer-encoding"] ||
      (request.headers?.["content-length"] !== undefined && request.headers["content-length"] !== "0")) {
    return { error: "invalid_topic", status: 400 };
  }
  return { topic: entries[0][1] };
}

function plainTitle(value) {
  if (typeof value !== "string") return "";
  const entities = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
  return value
    .replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (whole, entity) => {
      if (!entity.startsWith("#")) return entities[entity.toLowerCase()] ?? whole;
      const codePoint = entity.toLowerCase().startsWith("#x")
        ? Number.parseInt(entity.slice(2), 16)
        : Number.parseInt(entity.slice(1), 10);
      return Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint) : "";
    })
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/gu, " ").trim().slice(0, 240);
}

function normalizeResults(items, provider, match) {
  if (!Array.isArray(items)) throw new Error("invalid_source_response");
  const records = [];
  const seen = new Set();
  for (const item of items) {
    if (!item || item.type !== "post" || typeof item.url !== "string" || item.url.length > 2000) continue;
    let url;
    try { url = new URL(item.url); } catch { continue; }
    if (url.origin !== provider.origin || url.protocol !== "https:" || url.username || url.password ||
        url.search || url.pathname.startsWith("/wp-json/") ||
        (provider.feed && !url.pathname.startsWith("/en/news/"))) continue;
    url.hash = "";
    const title = plainTitle(item.title);
    if (!title || !match.test(title) || seen.has(url.href)) continue;
    seen.add(url.href);
    const language = typeof item.subtype === "string" ? /_(en|ru|ua)$/u.exec(item.subtype)?.[1] : undefined;
    records.push({
      title, url: url.href, source: provider.source,
      ...(language ? { sourceLanguage: language === "ua" ? "uk" : language } : {}),
      ...(provider.feed && item.publishedAt ? { publishedAt: item.publishedAt } : {}),
      status: "lead",
    });
    if (records.length === MAX_SOURCE_RESULTS) break;
  }
  return records;
}

// The library publishes a small RSS 2.0 news feed. Extract only its item fields,
// never descriptions or external entities. An RSS publication date is not an
// event date, registration deadline or proof a place is still available.
function libraryFeedItems(text) {
  if (!/<rss(?:\s|>)/i.test(text) || !/<\/rss>/i.test(text) || !/<channel(?:\s|>)/i.test(text) ||
      !/<\/channel>/i.test(text) || /<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("invalid_source_response");
  return Array.from(text.matchAll(/<item>([\s\S]*?)<\/item>/gi), match => {
    const field = name => {
      const value = new RegExp(`<${name}>([\\s\\S]*?)<\/${name}>`, "i").exec(match[1])?.[1]?.trim() ?? "";
      return value.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1");
    };
    const date = Date.parse(field("pubDate"));
    return {
      type: "post", subtype: "news_en", title: field("title"), url: field("link"),
      ...(Number.isFinite(date) ? { publishedAt: new Date(date).toISOString() } : {}),
    };
  });
}

async function readBoundedText(response, maxBytes, mimeType) {
  if (!response.ok || !response.headers.get("content-type")?.toLowerCase().includes(mimeType) ||
      !response.body || Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    throw rejectedResponse(response,maxBytes);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error("source_too_large");
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally { reader.releaseLock(); }
}

export async function searchOfficialSources(topic, options = {}) {
  if (typeof topic !== "string" || !Object.hasOwn(topics, topic)) throw new Error("invalid_topic");
  const { fetchImpl = globalThis.fetch, timeoutMs = SOURCE_TIMEOUT_MS, maxBytes = MAX_SOURCE_BYTES } = options;
  const config = topics[topic];
  const activeProviders = ["english", "learning"].includes(topic) ? [...providers, library] : providers;
  const resultsBySource = await Promise.all(activeProviders.map(async (provider, index) => {
    const searchUrl = new URL(provider.feed || "/wp-json/wp/v2/search", provider.origin);
    if (!provider.feed) {
      searchUrl.searchParams.set("search", config.queries[index]);
      searchUrl.searchParams.set("per_page", "8");
      searchUrl.searchParams.set("_fields", "id,title,url,type,subtype");
    }
    const mimeType = provider.feed ? "application/rss+xml" : "application/json";
    try {
      const response = await fetchImpl(searchUrl.href, {
        method: "GET", headers: { Accept: mimeType }, credentials: "omit",
        redirect: "error", cache: "no-store", referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.redirected || (response.url && new URL(response.url).origin !== provider.origin)) {
        await response.body?.cancel();
        throw new Error("source_redirected");
      }
      const body = await readBoundedText(response, maxBytes, mimeType);
      const items = provider.feed ? libraryFeedItems(body) : JSON.parse(body);
      const results = normalizeResults(items, provider, config.match);
      return { results, source: { source: provider.source, status: "ok", count: results.length } };
    } catch (error) {
      return { results: [], source: { source: provider.source, status: "unavailable", reason: failureCode(error), count: 0 } };
    }
  }));
  return {
    liveWebSearch: true, simulated: false, searchedAt: new Date().toISOString(), topic,
    results: resultsBySource.flatMap(record => record.results),
    sources: resultsBySource.map(record => record.source),
  };
}

export async function searchPublications(topic,options={}){
  if(typeof topic!=="string"||!Object.hasOwn(topics,topic))throw Error("invalid_topic");
  const send=options.fetchImpl ?? fetch;
  const bounded={...options,async fetchImpl(url,init){
    const first=await send(url,init);
    // One idempotent retry within the original timeout. Respect publisher backoff.
    if(![502,503,504].includes(first.status) || first.headers.has("retry-after") ||
       first.redirected || (first.url && first.url!==url))return first;
    await first.body?.cancel();
    await new Promise(resolve=>setTimeout(resolve,250));
    init.signal.throwIfAborted();
    return send(url,init);
  }};
  const [base,more]=await Promise.all([searchOfficialSources(topic,bounded),
    searchInstitutions(topic,topics[topic].match,readBoundedText,bounded)]);
  return {...base,searchedAt:new Date().toISOString(),results:[...base.results,...more.flatMap(s=>s.results)],
    sources:[...base.sources,...more.map(s=>s.source)]};
}

// Coalesce repeated topic requests and spare third-party public sites from
// needless bursts. The cache is bounded by the fixed topic set, with no user keys.
const cache = new Map();
async function cachedSearch(topic) {
  const previous = cache.get(topic);
  if (previous && (previous.pending || previous.expiresAt > Date.now())) return previous.promise;
  const entry = { pending: true, expiresAt: 0 };
  entry.promise = searchPublications(topic).then(async result=>{
    if(!result.sources.some(s=>s.status==="unavailable"))return result;
    const snapshot=publicationBackup(topic,result.sources,Date.parse(result.searchedAt),await latestSnapshot());
    return snapshot?{...result,snapshot}:result;
  }).catch(error=>{
    cache.delete(topic);
    throw error;
  }).finally(() => {
    entry.pending = false;
    entry.expiresAt = Date.now() + CACHE_MS;
  });
  cache.set(topic, entry);
  return entry.promise;
}

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const parsed = parseTopicRequest(req);
  if (parsed.error) {
    if (parsed.status === 405) res.setHeader("Allow", "GET");
    res.statusCode = parsed.status;
    return res.end(JSON.stringify({ error: parsed.error }));
  }
  const result = await cachedSearch(parsed.topic);
  res.statusCode = 200;
  return res.end(JSON.stringify(result));
}
