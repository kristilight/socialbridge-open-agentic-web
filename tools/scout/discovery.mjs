import catalog from "../../data/verified-opportunities.json" with {type:"json"};
import {canonical,hash,list} from "./store.mjs";

const model="multilingual-e5-small";
const tokens=text=>new Set(text.toLowerCase().match(/[\p{L}\d]{2,}/gu));
async function embed(input){
  const res=await fetch("http://127.0.0.1:18093/v1/embeddings",{
    method:"POST",redirect:"error",headers:{"Content-Type":"application/json"},
    signal:AbortSignal.timeout(15000),body:JSON.stringify({input,model})
  });
  if(!res.ok) throw Error("Embedding unavailable");
  const reply=await res.json();
  if(reply.model!==model || reply.data.length!==input.length) throw Error("Wrong model or batch");
  return reply.data.map(({index,embedding:v},i)=>{
    if(index!==i || !Array.isArray(v) || v.length!==384 || !v.every(Number.isFinite) || !Math.hypot(...v))
      throw Error("Invalid vector");
    return v;
  });
}

export function passages(rows,offers=catalog.opportunities){
  const entries=offers.map(o=>({kind:"directory",id:o.id,title:o.title,url:o.sourceUrl,
    observed:o.checkedAt,text:[o.title,o.provider,o.place,o.cost,...o.criteria].join(". ")}));
  for(const row of rows){
    const base={kind:"observation",title:row.title,url:row.url,revision:row.revision,
      observed:row.last_seen,status:row.document_status};
    entries.push({...base,text:row.title});
    if(row.document_status==="read") for(const e of row.excerpts)
      entries.push({...base,...e,kind:"excerpt",observed:row.document_seen});
  }
  return entries;
}

export async function discover(db,query,encode=embed,entries){
  query=query.trim();
  if(!query || query.length>350) throw Error("Use 1–350 characters");
  const docs=entries??passages(await list(db));
  const terms=tokens(query);
  const ranked=docs.map(doc=>{
    const words=tokens(doc.text);
    const lexical=[...terms].filter(t=>words.has(t)).length/(terms.size||1);
    return {...doc,score:lexical};
  });
  const fallback={mode:"lexical",status:"needs-review"};
  function top(){
    const sorted=ranked.filter(r=>r.score>0).sort((a,b)=>b.score-a.score);
    if(entries) return {results:sorted.slice(0,10)};
    // Keep unreviewed publications and PDF passages out of directory rankings.
    return {
      results:sorted.filter(r=>r.kind==="directory").slice(0,10),
      observations:sorted.filter(r=>r.kind==="observation").slice(0,10),
      excerpts:sorted.filter(r=>r.kind==="excerpt").slice(0,10),
    };
  }
  const vectorsFor=async inputs=>{
    try{return await encode(inputs);}
    catch{return null;}
  };
  const queryVectors=await vectorsFor(["query: "+query]);
  if(!queryVectors) return {...fallback,...top()};
  const [q]=queryVectors;
  await db.exec("CREATE TABLE IF NOT EXISTS scout_e5(key text PRIMARY KEY, embedding vector(384) NOT NULL)");
  const inputs=new Map();
  const keys=docs.flatMap(doc=>[doc.title,doc.text]).map(text=>{
    const input="passage: "+text.slice(0,440);
    const key=hash(model+":q8-v1:"+input);
    inputs.set(key,input);
    return key;
  });
  const cached=await db.query("SELECT key FROM scout_e5 WHERE key=ANY($1::text[])",[[...inputs.keys()]]);
  for(const {key} of cached.rows) inputs.delete(key);
  const missing=[...inputs.keys()];
  for(let i=0;i<missing.length;i+=8){
    const batch=missing.slice(i,i+8);
    const vectors=await vectorsFor(batch.map(k=>inputs.get(k)));
    if(!vectors) return {...fallback,...top()};
    for(const [j,key] of batch.entries())
      await db.query("INSERT INTO scout_e5 VALUES($1,$2) ON CONFLICT DO NOTHING",[key,JSON.stringify(vectors[j])]);
  }
  const {rows}=await db.query("SELECT key,1-(embedding <=> $1::vector) AS sim FROM scout_e5 WHERE key=ANY($2::text[])",
    [JSON.stringify(q),keys]);
  const scores=new Map(rows.map(r=>[r.key,r.sim]));
  if(keys.some(k=>!Number.isFinite(scores.get(k)))) throw Error("Incomplete index");
  ranked.forEach((r,i)=>{r.score=0.93*(0.55*scores.get(keys[2*i])+0.45*scores.get(keys[2*i+1]))+0.07*r.score;});
  return {mode:"hybrid",status:"needs-review",...top()};
}

// Distinguish an actual submission date from procedural mentions of deadlines.
const deadline=/deadline|срок подач|крайний срок|до какого числа|termin składania|terminas|frist|date limite|fecha límite|кінцевий термін/iu;
const amount=/budget|бюджет|сумма|montant|kwota|biudžet|presupuesto|förderhöhe/iu;
export function answerCandidates(query,docs){
  const excerpts=docs.filter(r=>r.kind==="excerpt");
  if(deadline.test(query)) return excerpts.filter(r=>r.field==="deadline" &&
    /(?:deadline|apply by|closing date|срок подачи|крайний срок|termin składania|terminas|frist|date limite|кінцевий термін)[^\d]{0,48}\d{1,4}[\s./-](?:\p{L}{3,}|\d{1,2})[\s./-]\d{1,4}/iu.test(r.text));
  if(amount.test(query)) return excerpts.filter(r=>r.field==="funding" &&
    /(?:EUR|€)\s*\d|\d\s*(?:EUR|€)/iu.test(r.text));
  return excerpts;
}

export async function answerFromSources(db,query,refresh){
  const pool=answerCandidates(query,passages(await list(db),[]));
  if(!pool.length) return {mode:"empty",allMatched:false,checks:[],intake:"unknown"};
  const {mode,results}=await discover(db,query,embed,pool);
  const citations=results.slice(0,3).map(({url,page,field,revision,text})=>({url,page,field,revision,text}));
  if(!citations.length) return {mode,allMatched:false,checks:[],intake:"unknown"};
  return {mode,...await refresh(citations)};
}

// A paraphrase or a substring might omit a negation. Accept only complete stored passages.
export function checkAnswer(answer,stored,fresh){
  if(!Array.isArray(answer)||!answer.length||answer.length>20) throw Error("Expected 1–20 citations");
  const checks=answer.map(c=>{
    if(!c || typeof c!=="object" || Object.keys(c).sort().join()!=="field,page,revision,text,url")
      return {status:"invalid"};
    const row=stored.find(r=>r.url===c.url);
    const live=fresh.find(r=>canonical(r.url)===c.url && r.documentStatus==="read");
    if(!row || row.document_status!=="read" || !live) return {status:"unavailable"};
    if(row.revision!==c.revision || row.digest!==hash(JSON.stringify([live.title,live.publishedAt??null,live.documentHash])))
      return {status:"changed"};
    const matches=e=>e.page===c.page && e.field===c.field && e.text===c.text;
    if(live.excerpts.some(e=>matches(e)&&e.ocr) || row.excerpts.some(e=>matches(e)&&e.ocr))
      return {status:"manual-ocr-review",url:c.url,page:c.page};
    return row.excerpts.some(matches) && live.excerpts.some(matches)
      ? {status:"quote-match",...c,documentHash:live.documentHash}
      : {status:"unsupported"};
  });
  return {allMatched:checks.every(r=>r.status==="quote-match"),checks,intake:"unknown"};
}
