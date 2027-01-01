import {searchVectors} from "./lib/semantic-client";
import {useEffect,useMemo,useRef,useState} from "react";
import catalog from "../data/verified-opportunities.json";
import {semanticCandidates} from "./lib/opportunity-search.mjs";
import {localizeOffer} from "./lib/localize";
import "./semantic.css";

type Props={query:string;filter:string;city:string;language:"en"|"ru"};
export default function SemanticSearch({query,filter,city,language}:Props){
  const ru=language==="ru";
  const [state,setState]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [ids,setIds]=useState<string[]>([]);
  const job=useRef<AbortController|null>(null);
  const candidates=useMemo(()=>semanticCandidates(catalog.opportunities,query,filter,city,language),
    [query,filter,city,language]);
  useEffect(()=>()=>job.current?.abort(),[]);
  async function start(){
    if(job.current){
      job.current.abort();
      job.current=null;
      setState("idle");
      return;
    }
    const controller=new AbortController();
    job.current=controller;
    setState("loading");
    try{
      if(!candidates.length){setIds([]);setState("ready");return;}
      const documents=candidates.map(o=>[o.title,o.provider,...o.criteria].join(". "));
      const [scores]=await searchVectors([query],[...documents,...candidates.map(o=>o.title)],controller.signal);
      if(controller.signal.aborted)return;
      setIds(candidates.map((o,i)=>({id:o.id,score:0.45*scores[i]+0.55*scores[i+candidates.length]})).filter(r=>r.score>=0.32)
        .sort((a,b)=>b.score-a.score).slice(0,3).map(r=>r.id));
      setState("ready");
    }catch{if(!controller.signal.aborted)setState("error");}
    finally{if(job.current===controller)job.current=null;}
  }
  return <section className="meaning" aria-label={ru?"Поиск по смыслу":"Semantic search"}>
    <button className="outline-button" type="button" onClick={start}>
      {state==="loading"?(ru?"Отменить":"Cancel"):(ru?"Поиск по смыслу":"Search by meaning")}
    </button>
    <small>{ru?"Первый запуск загрузит модель с Hugging Face (~135 МБ). Запрос останется в браузере.":"First use downloads a model from Hugging Face (~135 MB). Your query stays in this browser."}</small>
    <div role="status" data-finished={state==="ready"||state==="error"?true:undefined}>
      {state==="loading"&&(ru?"Готовим модель и сравниваем описания…":"Preparing the model and comparing descriptions…")}
      {state==="error"&&(ru?"Модель недоступна. Обычный поиск работает. Попробуйте ещё раз.":"Model unavailable. Standard search still works. You can retry.")}
      {state==="ready"&&(!ids.length?(ru?"Похожих вариантов не найдено.":"No similar options found."):
        (ru?"Похожие темы. Уточните условия и набор у организатора.":"Related topics. Check requirements and intake with the provider."))}
    </div>
    {state==="ready"&&ids.map(id=>{
      const row=localizeOffer(candidates.find(o=>o.id===id)!,language);
      return <a key={id} href={row.sourceUrl} target="_blank" rel="noreferrer">{row.title} ↗<small>{row.provider} · {row.place} · {row.checkedAt}</small></a>;
    })}
  </section>;
}
