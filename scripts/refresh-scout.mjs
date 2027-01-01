import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {freshness} from "../src/lib/freshness.mjs";

export const source = Object.freeze({
  id:"british-council-free-english", url:"https://learnenglish.britishcouncil.org/online-courses",
  owner:"British Council", version:2
});
export const fingerprint = value =>createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Shared transport for the FAQ and the existing, separately allowlisted registry adapter.
export async function retrieve(url, request=fetch) {
  const u=new URL(url);
  if (url!==source.url && (!["https://esinvesticijos.lt","https://2021.esinvesticijos.lt"].includes(u.origin) ||
      u.username || u.password || u.search || u.hash || !/^\/sutartys\/[a-z0-9-]+$/.test(u.pathname))) throw Error("unsupported-url");
  const response=await request(url,{signal:AbortSignal.timeout(10000),redirect:"error",credentials:"omit"});
  if (response.status!==200) throw Error("http-"+response.status);
  if (!/^text\/html(?:;|$)/i.test(response.headers.get("content-type")??"")) throw Error("invalid-mime");
  const chunks=[];
  let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;
    if (size>1000000) throw Error("too-large");
    chunks.push(chunk);
  }
  const html=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));
  if (!html.trim()) throw Error("empty");
  return html;
}

// Persist only bounded, typed markers. Unrecognised wording remains unknown.
export function extract(html) {
  const text=html.replace(/<!--[\s\S]*?-->/g," ").replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<[^>]+>|&nbsp;|&#160;/gi," ").replace(/&#0*39;|&#x27;|&apos;|’/gi,"'").replace(/\s+/g," ").trim();
  const adult=/LearnEnglish is for adult learners\b/i.test(text);
  // Bind evidence to the two reviewed questions. Reject extra qualifiers and duplicate blocks.
  const feeQuestion=/Can I use LearnEnglish for free\?/gi;
  const ageQuestion=/Can I sign up for a free LearnEnglish account\?/gi;
  const feeBlocks=text.split(feeQuestion);
  const ageBlocks=text.split(ageQuestion);
  const answer=feeBlocks[1]?.split(ageQuestion)[0].trim()??"";
  const materials=/^Yes, all the learning materials on LearnEnglish are free of charge\.\s/i.test(answer);
  const access=/^Yes, all the learning materials on LearnEnglish are free of charge\. You don't need to have a LearnEnglish account to access them\.$/i.test(answer);
  const age=ageBlocks[1]?.match(/^ Yes, if you're aged (\d{1,3}) or over\.(?: |$)/i);
  const paid=/learning materials (?:on LearnEnglish )?(?:(?:are )?(?:no longer free|paid|not free)|require payment|cost \d)/i.test(text);
  const required=/(?:account|registration) (?:is )?(?:required|mandatory) (?:to access|for) (?:the |these )?(?:learning )?materials/i.test(text);
  const conflict=(paid && materials) || (access && required) || feeBlocks.length>2 || ageBlocks.length>2 ||
    /registration (?:is )?closed|materials (?:are )?unavailable/i.test(text);
  return {adult,materials:paid?"paid":materials?"free":null,access:required?"account":access?"public":null,
    accountAge:age?Number(age[1]):null,conflict};
}

export const expected={adult:true,materials:"free",access:"public",accountAge:18,conflict:false};
export function binding(catalog) {
  const rows=catalog.opportunities;
  if (new Set(rows.map(r=>r.id)).size!==rows.length) throw Error("duplicate-id");
  const row=rows.find(r=>r.id===source.id);
  if (!row || row.sourceUrl!==source.url || row.isSimulation!==false) throw Error("wrong-source");
  return row;
}

export function classify(row, sample, previous, now) {
  const facts=sample.facts;
  if (!facts) return {state:"unavailable",error:sample.error};
  const changes=Object.keys(expected).filter(k=>facts[k]!==expected[k]);
  const diff=Object.keys(expected).filter(k=>facts[k]!==previous?.facts[k] && previous)
    .map(k=>({field:k,before:previous.facts[k],after:facts[k]}));
  const policy=freshness(row,now);
  let state;
  if (sample.version!==source.version || sample.binding!==fingerprint(row)) state="stale-input";
  else if (facts.conflict || row.cost!=="Free learning materials" || !row.facets.freePublished ||
      row.facets.registrationRoute!=="public-access") state="conflict";
  else if (["invalid-date","deadline-passed","conflict"].includes(policy.reason)) state="manual-review";
  else if (facts.materials==="paid" || facts.access==="account" || (facts.accountAge!=null && facts.accountAge!==18)) state="changed";
  else if (changes.length) state=previous?"missing-fact":"parser-review";
  else if (!previous) state="baseline";
  else if (diff.length) state="changed";
  else state=previous.pageHash===sample.pageHash?"unchanged":"same-facts";
  return {state,changes,diff};
}

export async function observe(catalog,get=retrieve,clock=Date.now) {
  const row=binding(catalog);
  const attempt=clock();
  const sample={...source,binding:fingerprint(row),attemptAt:new Date(attempt).toISOString()};
  try {
    const html=await get(source.url);
    if (!html.trim()) throw Error("empty");
    sample.fetchedAt=new Date(clock()).toISOString();
    sample.pageHash=fingerprint(html);
    sample.facts=extract(html);
    sample.factsHash=fingerprint(sample.facts);
  } catch(e) {
    sample.error=/^(http-\d{3}|invalid-mime|empty|too-large)$/.test(e.message)?e.message:
      e.name==="TimeoutError"?"timeout":"read-failed";
  }
  return sample;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  import("./source-review.mjs").then(({main})=>main(process.argv.slice(2)))
    .catch(e=>{console.error("Review stopped:",e.code??e.message);process.exitCode=1;});
}
