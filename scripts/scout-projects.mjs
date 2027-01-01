// Read-only triage. The registry describes agreements, never participant intake.
import {pathToFileURL} from "node:url";
import records from "../data/scout-signals.json" with {type:"json"};
import {retrieve} from "./refresh-scout.mjs";

const canonical = input => {
  const u = new URL(input);
  if (!["https://esinvesticijos.lt","https://2021.esinvesticijos.lt"].includes(u.origin) ||
      u.username || u.password || !/^\/sutartys\/[a-z0-9-]+\/?$/.test(u.pathname)) throw Error("Unsupported project URL");
  return u.origin + u.pathname.replace(/\/$/, "");
};

function extract(html) {
  const clean = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/&nbsp;|\s+/g," ");
  const heading = clean.match(/<h1\b[^>]*>\s*([^<]+)<span[^>]*>([^<]+)<\/span>\s*<\/h1>/i);
  const fields = new Map();
  for (const [,label,value] of clean.matchAll(/<h4>([^<]+)<\/h4>\s*<div[^>]*>\s*<span[^>]*>([^<]+)<\/span>/gi)) {
    if(fields.has(label)) throw Error("Ambiguous registry fields");
    fields.set(label,value.trim());
  }
  const projectId = fields.get("Projekto numeris");
  const executor = fields.get("Projekto vykdytojas");
  const effectiveAt = fields.get("Sutarties įsigaliojimo data");
  const endsAt = fields.get("Veiklų vykdymo pabaigos data");
  const valid = date => /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0,10) === date;
  if(!heading || !projectId?.match(/^\d{2}-\d{3}-[A-Z]-\d{4}$/) || !executor ||
     !valid(effectiveAt) || !valid(endsAt) || endsAt < effectiveAt) throw Error("Incomplete project");
  if(!clean.includes("Vilniaus m. sav.") || !/jaunim/i.test(heading[1])) return null;
  return {projectId, executor, effectiveAt, endsAt, title:heading[1].trim(), stage:heading[2].trim()};
}

export async function inspectProjects(inputs, get=retrieve, known=records, today=new Date().toISOString().slice(0,10)) {
  const seen = new Map(), urls = new Set(), results = [];
  for (const input of inputs) {
    let url;
    try {
      url=canonical(input);
      if(urls.has(url)) continue;
      urls.add(url);
      const item=extract(await get(url));
      if (!item) { results.push({url,review:"unrelated"}); continue; }
      const previous=seen.get(item.projectId);
      if (previous) {
        if (JSON.stringify(previous.item)!==JSON.stringify(item)) previous.review="conflict";
        continue;
      }
      const existing=known.find(row=>row.projectId===item.projectId);
      const linked=known.find(row=>row.evidence.some(source=>source.url===url));
      const changed=existing && ["executor","effectiveAt","endsAt"].some(key=>existing[key]!==item[key]);
      const review=linked && linked.projectId!==item.projectId ? "conflict" :
        changed || item.stage!=="Įgyvendinama" || item.endsAt<today || item.effectiveAt>today ? "recheck" :
        existing ? "known" : "lead";
      const result={url,item,review,intake:"UNKNOWN"};
      seen.set(item.projectId,result);
      results.push(result);
    } catch { results.push({url,review:"unavailable-or-invalid"}); }
  }
  return results;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const args=process.argv.slice(2);
  const urls=args.length ? args : records.filter(row=>row.projectId).map(row=>row.evidence[0].url);
  const results=await inspectProjects(urls);
  console.log(JSON.stringify(results,null,2));
  if (!results.length || results.some(row=>["unavailable-or-invalid","recheck","conflict"].includes(row.review))) process.exitCode=1;
}
