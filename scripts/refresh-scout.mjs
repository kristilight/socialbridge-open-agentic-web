import { readFile, writeFile, rename } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const file = new URL("../data/verified-opportunities.json", import.meta.url);
const day = 86400000;
export const sources = [{
  id: "british-council-free-english",
  url: "https://learnenglish.britishcouncil.org/online-courses",
  extract(html) {
    // Match only the reviewed FAQ. Never publish page text.
    const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>|&nbsp;/gi, " ").replace(/&#039;|&apos;|’/g, "'").replace(/\s+/g, " ");
    if (!/LearnEnglish is for adult learners/i.test(text) ||
        !/all the learning materials on LearnEnglish are free of charge\. You don't need to have a LearnEnglish account to access them/i.test(text) ||
        !/if you're aged 18 or over/i.test(text) ||
        /learning materials (are no longer free|require payment)|registration (is )?closed/i.test(text)) {
      throw Error("Source changed or conflicting evidence");
    }
    return { cost: "Free learning materials", registrationRoute: "public-access" };
  }
}];

async function retrieve(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: "error", credentials: "omit" });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("text/html")) throw Error("Unexpected response");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 1000000) throw Error("Page too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function refresh(input, get = retrieve, now = new Date()) {
  const result = structuredClone(input);
  const today = now.toISOString().slice(0, 10);
  const ids = new Set(result.opportunities.map(row => row.id));
  if (ids.size !== result.opportunities.length) throw Error("Duplicate id");
  for (const source of sources) {
    const row = result.opportunities.find(item => item.id === source.id);
    if (row?.sourceUrl !== source.url || row.checkedAt > today || [row.registrationDeadline, row.deadline].some(value =>
      value != null && (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !(Date.parse(value) > now.getTime())))) {
      throw Error("Manual review required");
    }
    const facts = source.extract(await get(source.url));
    if (facts.cost !== row.cost || facts.registrationRoute !== row.facets.registrationRoute) throw Error("Conflicting catalogue");
    if (row.checkedAt !== today) {
      row.history = [...(row.history ?? []), { checkedAt: row.checkedAt, cost: row.cost }];
      row.checkedAt = today;
      row.nextCheckAt = new Date(now.getTime() + 30 * day).toISOString().slice(0, 10);
      result.updatedAt = now.toISOString();
    }
  }
  return result;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const original = await readFile(file, "utf8");
  const input = JSON.parse(original);
  try {
    const updated = await refresh(input);
    const tmp = new URL("./verified-opportunities.json.tmp", file);
    if (updated.updatedAt !== input.updatedAt) {
      await writeFile(tmp, JSON.stringify(updated, null, 2) + "\n", {flag:"wx"});
      if (await readFile(file, "utf8") !== original) throw Error("Catalogue changed during refresh");
      await rename(tmp, file);
    }
    console.log("Verified", sources.map(source => source.id));
  } catch (error) {
    console.error("Refresh failed:", error.message);
    for (const {id} of sources) {
      const row = input.opportunities.find(item => item.id === id);
      if (row) console.error(id, "retained", row.checkedAt, Math.floor((Date.now() - Date.parse(row.checkedAt)) / day), "days old");
    }
    process.exitCode = 1;
  }
}
