import {catalogProof,evidenceStages} from "../../src/lib/trail.mjs";
import {catalogArea} from "../../src/lib/geography.mjs";
import {schema} from "./timeline.mjs";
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
  try {
    await db.transaction(async tx=>{
      await tx.exec(`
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
    ${schema}
      `);
      await syncDirectory(tx,catalog.opportunities);
      await syncSignals(tx,signals,catalog.opportunities);
    });
  } catch(error) { await db.close(); throw error; }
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
      await tx.query(`INSERT INTO source_versions SELECT url,revision,digest,title,excerpts,last_seen
        FROM observations WHERE url=$1 ON CONFLICT DO NOTHING`,[row.url]);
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

// Sync only the bundled snapshot. The caller owns the transaction.
// Never convert a directory item into an observed publication or verified intake.
export async function syncDirectory(tx,offers) {
  const ids=new Set();
  for(const row of offers) {
    if(row.isSimulation!==false || !row.id?.trim() || ids.has(row.id)) throw Error("Invalid directory identity");
    ids.add(row.id);
    const trail="catalog:"+row.id;
    const {scope,country,city,subdivision}=catalogArea(row);
    await tx.query("INSERT INTO trails(id) VALUES ($1) ON CONFLICT DO NOTHING",[trail]);
    await tx.query(`INSERT INTO directory_entries AS d
      (id,trail,source_url,checked_at,title,provider,scope,country,city,snapshot,subdivision)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT(id) DO UPDATE SET active=true,source_url=excluded.source_url,
        checked_at=excluded.checked_at,title=excluded.title,provider=excluded.provider,
        scope=excluded.scope,country=excluded.country,city=excluded.city,subdivision=excluded.subdivision,snapshot=excluded.snapshot
      WHERE NOT d.active OR d.subdivision IS DISTINCT FROM excluded.subdivision OR (d.snapshot,d.scope,d.country,d.city,d.source_url) IS DISTINCT FROM
        (excluded.snapshot,excluded.scope,excluded.country,excluded.city,excluded.source_url)`,
      [row.id,trail,canonical(row.sourceUrl),row.checkedAt,row.title,row.provider,scope,country,city,JSON.stringify(row),subdivision]);
  }
  if(!ids.size) throw Error("Empty directory snapshot");
  await tx.query("UPDATE directory_entries SET active=false WHERE active AND NOT (id=ANY($1::text[]))",[[...ids]]);
}

export async function directory(db,id) {
  return (await db.query(`SELECT d.id,d.trail,d.title,d.provider,d.source_url,
    d.checked_at::text,d.scope,d.country,d.city,d.subdivision,d.active,o.revision AS observed_revision,
    ARRAY(SELECT s.id FROM scout_entries s WHERE s.catalog_id=d.id AND s.active AND d.active ORDER BY s.id) AS signals,
    (SELECT count(*)::int FROM milestones WHERE trail=d.trail) AS milestones
    FROM directory_entries d LEFT JOIN observations o ON o.url=d.source_url
    WHERE CASE WHEN $1::text IS NULL THEN d.active ELSE d.id=$1 END ORDER BY d.id`,[id??null])).rows;
}

export async function syncSignals(tx,records,offers) {
  const ids=new Set();
  for(const record of records) {
    if(!record.id || ids.has(record.id)) throw Error("Invalid signal identity");
    ids.add(record.id);
    const proof=catalogProof(record,offers);
    if(record.catalogId && !proof) throw Error("Unsubstantiated directory link: "+record.id);
    const trail=proof ? "catalog:"+proof.id : "signal:"+record.id;
    await tx.query("INSERT INTO trails(id) VALUES ($1) ON CONFLICT DO NOTHING",[trail]);
    await tx.query(`INSERT INTO scout_entries AS s (id,trail,catalog_id,checked_at,proof_url,proof_kind,evidence)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT(id) DO UPDATE SET active=true,trail=excluded.trail,catalog_id=excluded.catalog_id,
        checked_at=excluded.checked_at,proof_url=excluded.proof_url,proof_kind=excluded.proof_kind,evidence=excluded.evidence
      WHERE NOT s.active OR (s.trail,s.checked_at,s.proof_url,s.proof_kind,s.evidence) IS DISTINCT FROM
        (excluded.trail,excluded.checked_at,excluded.proof_url,excluded.proof_kind,excluded.evidence)`,
      [record.id,trail,proof?.id??null,record.checkedAt,proof?.url??null,proof?.kind??null,JSON.stringify(evidenceStages(record))]);
  }
  await tx.query("UPDATE scout_entries SET active=false WHERE active AND NOT (id=ANY($1::text[]))",[[...ids]]);
}

export async function signalLinks(db) {
  return (await db.query(`SELECT s.id,s.catalog_id,s.trail,s.checked_at::text AS signal_checked,
    d.checked_at::text AS catalog_checked,s.proof_kind,s.proof_url,
    coalesce(d.active AND d.snapshot->>'sourceUrl'=s.proof_url,false) AS matched
    FROM scout_entries s LEFT JOIN directory_entries d ON d.id=s.catalog_id
    WHERE s.active ORDER BY s.id`)).rows;
}
