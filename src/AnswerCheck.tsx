import {compareEvidence} from "./lib/semantic-client";
import {compareClaim,type Assessment} from "./lib/meaning.mjs";
import {useEffect,useRef,useState} from "react";
import {fingerprint,statements} from "./lib/source-lines.mjs";

function latestAnswer(){
  const root=document.querySelector("#agent-runtime-chat");
  if(root?.querySelector<HTMLElement>(".ns-inputbar")?.dataset.turnActive!=="false")return "";
  const messages=root.querySelectorAll<HTMLElement>("#ns-msgs .ns-msg.bot");
  return messages.length>1 ? messages[messages.length-1].innerText.trim():"";
}
type Result={snapshot:boolean;answer:string;time:string;context:string[];sources:string[];rows:{text:string;match:boolean;assessment:Assessment}[]};
const labels={
  paraphrase:["Likely paraphrase · two-way check","Вероятный пересказ · двусторонняя сверка"],
  inferred:["Likely supported · model assessment","Вероятно подтверждается · оценка модели"],
  possibleConflict:["Possible contradiction · review needed","Возможное противоречие · проверьте"],
  equivalent:["Same fact in different wording","Смысл факта совпадает"],
  conflict:["Different value or status","Значение или статус расходятся"],
  mixed:["Conflicting source passages","В источнике есть расхождения"],
  related:["Similar topic · review needed","Похожая тема · нужна проверка"],
  unknown:["No supporting match found","Подтверждение не найдено"],
};
export default function AnswerCheck({id,url,ru}:{id:string;url:string;ru:boolean}){
  const [status,setStatus]=useState<"idle"|"wait"|"error"|"empty"|"done">("idle");
  const [result,setResult]=useState<Result>();
  const [semantic,setSemantic]=useState<"idle"|"running"|"done"|"error">("idle");
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  async function compare(){
    if(!result)return;
    if(semantic==="running"){
      request.current?.abort();
      setSemantic("idle");
      return;
    }
    const controller=new AbortController();
    request.current=controller;
    setSemantic("running");
    try{
      const lines=result.rows.filter(row=>!row.match&&row.assessment.kind==="unknown")
        .map(row=>row.text).slice(0,6);
      const sources=result.sources.slice(0,12);
      const scores=await compareEvidence(lines,sources,controller.signal);
      if(controller.signal.aborted)return;
      if(latestAnswer()!==result.answer)throw Error();
      const rows=await Promise.all(result.rows.map(async row=>{
        const i=lines.indexOf(row.text);
        if(i<0)return row;
        let assessment=compareClaim(row.text,sources,scores[i]);
        if(assessment.kind==="related" && assessment.quote && Math.max(...scores[i])>=0.75){
          // Check whether the paraphrase also entails the original sentence.
          const [[reverse]]=await compareEvidence([assessment.quote],[row.text],controller.signal);
          assessment=compareClaim(row.text,sources,scores[i],reverse);
        }
        return {...row,assessment};
      }));
      if(controller.signal.aborted)return;
      if(latestAnswer()!==result.answer)throw Error();
      setResult({...result,rows});
      setSemantic("done");
    }catch{if(!controller.signal.aborted)setSemantic("error");}
  }
  async function check(){
    request.current?.abort();
    setSemantic("idle");
    const answer=latestAnswer();
    const lines=[...new Set(statements(answer.slice(0,12000)).filter(s=>
      !/^(?:Qwen selection|Выбор Qwen) · [ABCX]$|^(?:Checked|Проверено) \d{4}-\d\d-\d\d$/u.test(s)))].slice(0,20);
    setResult(undefined);
    if(!lines.length){setStatus("empty");return;}
    const controller=new AbortController();
    request.current=controller;
    setStatus("wait");
    try{
      const response=await fetch("/api/evidence?id="+encodeURIComponent(id),{
        credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store",
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(11000)])});
      if(!response.ok)throw Error();
      const proof=await response.json();
      if(proof.id!==id || proof.url!==url || !Array.isArray(proof.hashes) ||
        !proof.hashes.length || proof.hashes.length>4000 ||
        proof.hashes.some((s:unknown)=>typeof s!=="string"||!/^[a-f0-9]{64}$/.test(s)) ||
        typeof proof.checkedAt!=="string" || !Array.isArray(proof.context) || proof.context.length>2)throw Error();
      const hashes=new Set(proof.hashes);
      const sources:string[]=proof.passages;
      if(!Array.isArray(sources)||sources.length>24||sources.some(s=>typeof s!=="string"||s.length>320))throw Error();
      if(proof.context.some((s:unknown)=>typeof s!=="string"||s.length>320))throw Error();
      const verified=await Promise.all([...sources,...proof.context].map(async s=>hashes.has(await fingerprint(s))));
      if(!verified.every(Boolean))throw Error();
      const rows=await Promise.all(lines.map(async text=>{
        const assessment=compareClaim(text,sources,sources.map(()=>0));
        // A literal quote can coexist with a later correction on the same page.
        const match=assessment.kind!=="mixed" && assessment.kind!=="conflict" && hashes.has(await fingerprint(text));
        return {text,match,assessment};
      }));
      if(latestAnswer()!==answer || controller.signal.aborted)throw Error();
      setResult({snapshot:proof.snapshot===true,answer,sources,context:proof.context,time:new Date(proof.checkedAt).toISOString(),rows});setStatus("done");
    }catch{if(!controller.signal.aborted)setStatus("error");}
  }
  return <div className="source-check">
    <button className="outline-button" type="button" disabled={status==="wait"} onClick={check}>
      {ru?"Сверить ответ с этой страницей":"Check answer against this page"}
    </button>
    <div role="status">
      {status==="wait"&&(ru?"Читаем первоисточник…":"Reading original page…")}
      {status==="empty"&&(ru?"Нет завершённого ответа с фразами для проверки.":"No finished answer with comparable sentences.")}
      {status==="error"&&(ru?"Сверка недоступна. Откройте источник вручную.":"Check unavailable. Open the source directly.")}
      {result&&<>
        {result.snapshot&&<p><strong>{ru?"Страница недоступна. Сверка по сохранённой копии от ":"Page unavailable. Checked against a saved copy from "}{result.time.slice(0,10)}</strong></p>}
        <p>{ru?"Сверены показанные фразы. Совпадение отдельного факта не подтверждает весь ответ.":"Only the phrases below were checked. A matching fact does not verify the entire answer."} {result.time.slice(0,10)}</p>
        {!!result.context.length&&<details>
          <summary>{ru?"Похожие фразы источника для ручной проверки":"Related wording from the source for manual review"}</summary>
          {result.context.map(line=><blockquote key={line}>{line}</blockquote>)}
        </details>}
        {result.sources.length>0&&result.rows.some(r=>!r.match&&r.assessment.kind==="unknown")&&semantic!=="done"&&<>
          <button type="button" className="outline-button" onClick={compare}>
            {semantic==="running"?(ru?"Отменить сравнение":"Cancel comparison"):(ru?"Сравнить по смыслу":"Compare by meaning")}
          </button>
          <small>{ru?"До 6 фраз без совпадений. Отдельная модель mDeBERTa с Hugging Face (~355 МБ) работает в браузере.":"Up to 6 unmatched phrases. A separate mDeBERTa model from Hugging Face (~355 MB) runs in your browser."}</small>
        </>}
        {semantic==="running"&&<p>{ru?"Загрузка модели и сверка с фрагментами страницы…":"Loading the model and comparing page excerpts…"}</p>}
        {semantic==="done"&&<p>{ru?"Модель сравнила до 6 фраз с выборкой до 12 фрагментов страницы. Проверьте выводы по цитатам.":"The model compared up to 6 phrases with up to 12 passages. Review the quoted evidence."}</p>}
        {semantic==="error"&&<p>{ru?"Модель недоступна. Сверка отдельных фактов сохранена.":"Model unavailable. Individual fact checks are still shown."}</p>}
        <ul>{result.rows.map(({text,match,assessment:a})=><li key={text}>
          <strong>{match?(ru?"Дословное совпадение":"Exact wording"):labels[a.kind][ru?1:0]}</strong> · {text}
          {!match&&a.quote&&<blockquote>{a.quote}</blockquote>}
          {!match&&a.other&&<blockquote>{a.other}</blockquote>}
        </li>)}</ul>
      </>}
    </div>
  </div>;
}
