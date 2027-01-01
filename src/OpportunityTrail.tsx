import {useId,useState} from "react";
import catalog from "../data/verified-opportunities.json";
import {freshness} from "./lib/freshness.mjs";
import {scoutSignals,type ScoutSignal,type ScoutLanguage} from "./lib/scout";
import {catalogProof,evidenceStages,stages,fundingReference,projectRoutes,procurementKeys} from "./lib/trail.mjs";
import "./trail.css";

const labels={
  en:["Funding","Procurement","Contractor","Programme","Registration","Participation"],
  ru:["Финансирование","Закупка","Исполнитель","Программа","Регистрация","Участие"]
};

export function OpportunityTrail({signal,catalogId,language}:{
  signal?:ScoutSignal;catalogId?:string;language:ScoutLanguage
}) {
  const [open,setOpen]=useState(false);
  const id=useId();
  const ru=language==="ru";
  return <section className="op-trail">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
      <span>{ru?"Цепочка возможности":"Opportunity timeline"}</span>
      <span aria-hidden="true">{open?"−":"+"}</span>
    </button>
    <div hidden={!open} id={id}>
      {open && <TrailDetails signal={signal} catalogId={catalogId} language={language}/>}
    </div>
  </section>;
}

function TrailDetails({signal,catalogId,language}:Parameters<typeof OpportunityTrail>[0]){
  const ru=language==="ru";
  const signals=signal ? [signal] : scoutSignals.filter(item=>item.catalogId===catalogId);
  const offer=catalog.opportunities.find(row=>row.id===(catalogId??signal?.catalogId));
  const evidence=signals.flatMap(item=>evidenceStages(item).map(entry=>({...entry,date:item.checkedAt})));
  const due=signals.some(item=>freshness(item).reason) || (offer && freshness(offer).reason);
  const populated=stages.filter(stage=>evidence.some(row=>row.stage===stage) || (stage==="program" && offer));
  return <>
      <p>{ru?"Этапы с источниками":"Stages with sources"} · {populated.length}/6</p>
      {due && <p className="op-review">{ru?"Сведения пора перепроверить.":"Source review due."}</p>}
      {signals.map(item=>{
        const proof=catalogProof(item,catalog.opportunities);
        const ref=fundingReference(item);
        const related=projectRoutes(item,scoutSignals);
        return <div key={item.id}>
          {ref && <p style={{overflowWrap:"anywhere"}}>
            <a href={ref.url} target="_blank" rel="noreferrer">{ref.id} ↗</a>
            {related.length>0 && <><br/>{ru?"Другие направления проекта с отдельными условиями набора":"Other activities with separate intake conditions"}
              {related.map(row=><span key={row.id}><br/>· {row.title[language]}</span>)}</>}
          </p>}
          {procurementKeys(item).map(key=><div key={key} style={{overflowWrap:"anywhere"}}><code>{key}</code></div>)}
          {proof && <p key={item.id} className="op-proof">
          {ru?"Связь с каталогом по ID и источнику":"Directory link by ID and source"} · {item.title[language]}<br/>
          <a href={proof.url} target="_blank" rel="noreferrer">{proof.id} ↗</a>
          <br/>Scout · {item.checkedAt} · {ru?"Каталог":"Directory"} · {proof.checkedAt}
        </p>}
        </div>;
      })}
      <ol>{stages.map((stage,index)=>{
        const facts=evidence.filter(row=>row.stage===stage);
        return <li key={stage} data-stage={stage} data-evidence={populated.includes(stage)}>
          <strong>{labels[language][index]}</strong>
          {stage==="program" && offer && <p><a href={offer.sourceUrl} target="_blank" rel="noreferrer">{offer.provider} ↗</a> · {offer.checkedAt}</p>}
          {facts.map((fact,i)=><p key={i}>{fact.fact[language]}{" "}
            <a href={fact.url} target="_blank" rel="noreferrer">{ru?"Источник":"Source"} · {fact.date} ↗</a></p>)}
          {!populated.includes(stage) && <p>{ru?"Нет данных в цепочке":"No evidence in this timeline"}</p>}
        </li>;
      })}</ol>
      <p>{ru?"Уточните набор и наличие мест у организатора.":"Confirm intake and availability with the provider."}</p>
  </>;
}
