import {normalizeArea} from "../../src/lib/geography.mjs";
import {readFileSync} from "node:fs";

export const schema = readFileSync(new URL("./timeline.sql",import.meta.url),"utf8");

// The caller supplies reviewed assertions or hypotheses. No inference during ingestion.
export async function appendEvent(db,event) {
  const {trail,id,stage,parent=null,url,revision,checkedAt,confidence,kind,
    status="observed",titles,places=[],expectedVersion=0}=event;
  const labels=new Map();
  for(const [tag,title] of Object.entries(titles)) {
    const language=new Intl.Locale(tag).baseName;
    if(labels.has(language)||typeof title!=="string"||!title.trim()) throw Error("Invalid translation");
    labels.set(language,title.trim());
  }
  if(!labels.size || !Array.isArray(places)) throw Error("Missing title or invalid geography");
  return db.transaction(async tx=>{
    await tx.query("INSERT INTO trails(id) VALUES ($1) ON CONFLICT DO NOTHING",[trail]);
    await tx.query("SELECT id FROM trails WHERE id=$1 FOR UPDATE",[trail]);
    await tx.query("INSERT INTO milestones(trail,id,stage) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",[trail,id,stage]);
    const current=(await tx.query("SELECT max(version) AS v FROM assertions WHERE trail=$1 AND id=$2",[trail,id])).rows[0];
    if((current.v??0)!==expectedVersion) throw Error("Stale milestone");
    const version=expectedVersion+1;
    await tx.query(`INSERT INTO assertions
      (trail,id,stage,version,parent,parent_stage,url,revision,checked_at,confidence,kind,status)
      VALUES ($1,$2,$3,$4,$5,(SELECT stage FROM milestones WHERE trail=$1 AND id=$5),
        $6,$7,$8,$9,$10,$11)`,
      [trail,id,stage,version,parent,url,revision,checkedAt,confidence,kind,status]);
    for(const [language,title] of labels)
      await tx.query("INSERT INTO translations VALUES ($1,$2,$3,$4,$5)",[trail,id,version,language,title]);
    for(const {country,subdivision="",city=""} of places.map(normalizeArea))
      await tx.query("INSERT INTO coverage_areas VALUES ($1,$2,$3,$4,$5,$6)",[trail,id,version,country,subdivision,city]);
    return version;
  });
}

export async function timeline(db,trail,locale="en",history=false) {
  const tag=new Intl.Locale(locale);
  return (await db.query(`SELECT a.*,o.revision<>a.revision AS source_changed,o.document_status,
    t.language,t.title,coalesce(g.places,'[]'::jsonb) AS places
    FROM assertions a JOIN observations o USING(url)
    JOIN LATERAL (SELECT language,title FROM translations
      WHERE (trail,id,version)=(a.trail,a.id,a.version)
      ORDER BY CASE language WHEN $2 THEN 0 WHEN $3 THEN 1 WHEN 'en' THEN 2 ELSE 3 END,language LIMIT 1) t ON true
    LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('country',country,'subdivision',subdivision,'city',city)
      ORDER BY country,subdivision,city) AS places FROM coverage_areas
      WHERE (trail,id,version)=(a.trail,a.id,a.version)) g ON true
    WHERE a.trail=$1 AND ($4 OR a.version=(SELECT max(version) FROM assertions WHERE trail=a.trail AND id=a.id))
    ORDER BY array_position(ARRAY['funding','procurement','contractor','program','registration','participation'],a.stage),a.id,a.version`,[trail,tag.baseName,tag.language,history])).rows;
}
