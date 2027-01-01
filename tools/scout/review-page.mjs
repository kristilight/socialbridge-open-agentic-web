import {timeline} from "./timeline.mjs";
import {stages} from "../../src/lib/trail.mjs";

const escape=value=>String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
function source(url,label) {
  const target=new URL(url);
  if(target.protocol!=="https:" || target.username || target.password) throw Error("Invalid evidence URL");
  return `<a href="${escape(target.href)}" rel="noreferrer" target="_blank">${escape(label)} ↗</a>`;
}

// Standalone, script-free reviewer view. Never include these records in the public build.
export async function reviewPage(db,trail,locale="en") {
  const ru=new Intl.Locale(locale).language==="ru";
  const labels=ru ? ["Финансирование","Закупка","Исполнитель","Программа","Регистрация","Участие"]
    : ["Funding","Procurement","Contractor","Programme","Registration","Participation"];
  const events=await timeline(db,trail,locale,true);
  const sources=(await db.query("SELECT id,checked_at::text,evidence FROM scout_entries WHERE trail=$1 AND active",[trail])).rows;
  const [offer]=(await db.query("SELECT title,source_url,checked_at::text FROM directory_entries WHERE trail=$1 AND active",[trail])).rows;
  if(!offer && !sources.length && !events.length) throw Error("Unknown or empty trail");
  const rows=stages.map((stage,index)=>{
    const entries=[];
    if(stage==="program" && offer) entries.push(source(offer.source_url,offer.title)+" · "+escape(offer.checked_at));
    for(const row of sources) for(const entry of row.evidence.filter(e=>e.stage===stage))
      entries.push(escape(entry.fact[ru?"ru":"en"])+" · "+source(entry.url,row.id)+" · "+escape(row.checked_at));
    for(const event of events.filter(e=>e.stage===stage)) {
      const flags=[event.kind,event.status,event.id+" v"+event.version,
        event.checked_at.toISOString().slice(0,10),event.confidence];
      if(event.parent) flags.push("← "+event.parent);
      if(event.source_changed || event.document_status==="unavailable") flags.push(ru?"Перепроверить":"Review due");
      entries.push(source(event.url,event.title)+"<br>"+escape(flags.join(" · ")));
    }
    return `<section><h2>${index+1}. ${labels[index]}</h2>${entries.map(e=>"<p>"+e+"</p>").join("") || (ru?"Нет данных":"No evidence")}</section>`;
  });
  return `<!doctype html><html lang="${ru?"ru":"en"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
    <title>${escape(trail)}</title><style>body{max-width:48rem;margin:auto;padding:1rem;font:16px/1.6 system-ui;color:#183934;overflow-wrap:anywhere}section{border-left:3px solid #207963;background:#f4faf8;margin:1rem 0;padding:1rem}h2{font-size:1.1rem;margin:0}a{color:#085d52}</style>
    <h1>${escape(trail)}</h1>${ru?"История проверки. Указаны все версии. Прогнозы не подтверждают набор.":"Review history. All versions shown. Forecasts do not confirm intake."}
    ${rows.join("")}</html>`;
}
