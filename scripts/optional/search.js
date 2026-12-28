const MAX_QUERY_LENGTH = 200;
const MAX_RESULTS = 6;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX = 12;
const rateBuckets = new Map();

export function normalizeSearchQuery(value) {
  if (typeof value !== "string") return { error: "invalid_query" };
  const query = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (query.length < 3 || query.length > MAX_QUERY_LENGTH) return { error: "invalid_query" };
  if (/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(query) || /(?:\+?\d[\d\s().-]{7,}\d)/.test(query) || /https?:\/\//i.test(query)) {
    return { error: "personal_data_not_allowed" };
  }
  return { query };
}

export function normalizeSearchResults(results) {
  if (!Array.isArray(results)) return [];
  return results.slice(0, MAX_RESULTS).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    let url;
    try { url = new URL(item.url); } catch { return []; }
    if (url.protocol !== "https:") return [];
    url.hash = "";
    return [{
      title: typeof item.title === "string" && item.title.trim() ? item.title.trim().slice(0, 180) : url.hostname,
      url: url.toString(),
      excerpt: typeof item.content === "string" ? item.content.replace(/\s+/g, " ").trim().slice(0, 420) : "",
      publishedAt: typeof item.published_date === "string" ? item.published_date.slice(0, 40) : null,
      domain: url.hostname,
    }];
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body);
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 4096) throw new Error("body_too_large");
  }
  return text ? JSON.parse(text) : {};
}

function allowRequest(ip, now = Date.now()) {
  for (const [key, bucket] of rateBuckets) if (now - bucket.startedAt >= RATE_LIMIT_WINDOW_MS) rateBuckets.delete(key);
  const current = rateBuckets.get(ip);
  if (!current || now - current.startedAt >= RATE_LIMIT_WINDOW_MS) {
    rateBuckets.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= RATE_LIMIT_MAX) return false;
  current.count += 1;
  return true;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "method_not_allowed" });
  }
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return sendJson(res, 503, { error: "search_not_configured" });

  let body;
  try { body = await readBody(req); }
  catch { return sendJson(res, 400, { error: "invalid_json" }); }
  const normalized = normalizeSearchQuery(body?.query);
  if (normalized.error) return sendJson(res, 400, { error: normalized.error });

  const forwarded = req.headers?.["x-forwarded-for"];
  const ip = (typeof forwarded === "string" ? forwarded.split(",")[0] : "unknown").trim().slice(0, 80) || "unknown";
  if (!allowRequest(ip)) {
    res.setHeader("Retry-After", String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)));
    return sendJson(res, 429, { error: "rate_limited" });
  }

  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: normalized.query, search_depth: "basic", max_results: MAX_RESULTS, topic: "general", include_answer: false, include_raw_content: false, include_images: false }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return sendJson(res, 502, { error: "search_provider_unavailable" });
    const data = await response.json();
    return sendJson(res, 200, { query: normalized.query, searchedAt: new Date().toISOString(), results: normalizeSearchResults(data.results) });
  } catch {
    return sendJson(res, 502, { error: "search_provider_unavailable" });
  }
}
