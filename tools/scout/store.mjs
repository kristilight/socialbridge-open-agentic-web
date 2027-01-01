import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { createHash } from "node:crypto";
import catalog from "../../data/verified-opportunities.json" with {type:"json"};
import signals from "../../data/scout-signals.json" with {type:"json"};

const known = new Set([...catalog.opportunities.map(row=>row.sourceUrl),
  ...signals.flatMap(row=>row.evidence.map(e=>e.url))].map(canonical));

export function canonical(raw) {
  const url = new URL(raw);
  if(url.protocol!=="https:" || url.username || url.password) throw Error("Invalid source URL");
  url.hash="";
  for(const key of [...url.searchParams.keys()]) if(/^utm_|^(fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
  url.searchParams.sort();
  return url.href.replace(/\/$/,"");
}

// Explicit subject dimensions, not model-generated embeddings.
export const topics=["english","learning","support","volunteering","russian","career","family","funding"];
const encode = labels=>JSON.stringify(topics.map(topic=>Number(labels.includes(topic))));
export const hash = data=>createHash("sha256").update(data).digest("hex");

export async function openStore(dataDir) {
  const db=new PGlite({dataDir,extensions:{vector}});
  await db.exec(`
    CREATE EXTENSION IF NOT EXISTS vector;
    CREATE TABLE IF NOT EXISTS observations (
      url text PRIMARY KEY, title text NOT NULL, provider text NOT NULL,
      published_at text, first_seen timestamptz NOT NULL DEFAULT now(),
      last_seen timestamptz NOT NULL DEFAULT now(), revision integer NOT NULL,
      digest text NOT NULL, labels text[] NOT NULL, subjects vector(8) NOT NULL,
      excerpts jsonb NOT NULL
    );
    ALTER TABLE observations ADD COLUMN IF NOT EXISTS document_status text;
    ALTER TABLE observations ADD COLUMN IF NOT EXISTS document_seen timestamptz;
    CREATE TABLE IF NOT EXISTS scans (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      observed_at timestamptz DEFAULT now(), health jsonb NOT NULL
    );
  `);
  return db;
}

// All external I/O finishes before taking the write transaction.
export async function record(db, items, health) {
  const batch=new Map();
  for(const item of items) {
    const url=canonical(item.url);
    if(!topics.includes(item.topic) || !item.title?.trim() || !item.source) throw Error("Invalid observation");
    const row=batch.get(url) ?? {...item,url,labels:new Set()};
    row.labels.add(item.topic);
    batch.set(url,row);
  }
  return db.transaction(async tx=>{
    const counts={added:0,changed:0,unchanged:0,known:0};
    for(const row of batch.values()) {
      if(known.has(row.url)) counts.known++;
      const prior=(await tx.query("SELECT digest,labels,excerpts FROM observations WHERE url=$1",[row.url])).rows[0];
      const unavailable=row.documentStatus==="unavailable";
      const digest=unavailable && prior ? prior.digest : hash(JSON.stringify([row.title,row.publishedAt??null,row.documentHash??null]));
      const excerpts=unavailable ? prior?.excerpts : row.excerpts;
      const labels=[...new Set([...(prior?.labels??[]),...row.labels])].sort();
      const state=!prior?"added":prior.digest===digest?"unchanged":"changed";
      await tx.query(`INSERT INTO observations
        (url,title,provider,published_at,revision,digest,labels,subjects,excerpts,document_status,document_seen)
        VALUES ($1,$2,$3,$4,1,$5,$6,$7,$8,$9,CASE WHEN $9='read' THEN now() END)
        ON CONFLICT(url) DO UPDATE SET last_seen=now(), title=excluded.title,
        provider=excluded.provider, published_at=excluded.published_at, labels=excluded.labels,
        subjects=excluded.subjects, excerpts=excluded.excerpts, digest=excluded.digest,
        document_status=excluded.document_status, document_seen=coalesce(excluded.document_seen,observations.document_seen),
        revision=observations.revision+(observations.digest<>excluded.digest)::int`,
        [row.url,row.title,row.source,row.publishedAt??null,digest,labels,encode(labels),JSON.stringify(excerpts??[]),row.documentStatus??null]);
      counts[state]++;
    }
    await tx.query("INSERT INTO scans(health) VALUES($1)",[JSON.stringify({health,counts})]);
    return counts;
  });
}

export async function list(db, labels=[]) {
  if(labels.some(label=>!topics.includes(label))) throw Error("Unknown topic");
  const order=labels.length?"WHERE labels && $1 ORDER BY subjects <=> $2,":"ORDER BY";
  const {rows}=await db.query(`SELECT url,title,provider,labels,revision,first_seen,last_seen,published_at,excerpts,document_status,document_seen
    FROM observations ${order} last_seen DESC,url`,labels.length?[labels,encode(labels)]:[]);
  return rows.map(row=>({...row,knownUrl:known.has(row.url),status:"needs-review",intake:"unknown"}));
}
