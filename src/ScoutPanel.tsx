import {OpportunityTrail} from "./OpportunityTrail";
import { useEffect, useRef, useState } from "react";
import { scoutGroups, scoutSignals, searchScout, type ScoutGroup, type ScoutLanguage, type ScoutSignal } from "./lib/scout";
import "./scout-design.css";

const copy = {
  en: {
    title: "SocialBridge Scout", description: "Follow a project to its provider. Funding alone doesn’t confirm open places.",
    manual: "Manual review", reset: "Reset filters", savedEmpty: "Save a result to check it again later.", results: "Results",
    service: "Published service", planned: "Planned", announced: "Announced", closed: "Closed",
    search: "Search the evidence", placeholder: "Try career or PMIF-2.01-V-03-16", all: "All stages", saved: "Saved",
    act: "Services", watch: "Leads", clarify: "Check status",
    actHint: "Published services with a concrete next step. Confirm appointments with the provider.",
    watchHint: "Funding, procurement or announcements with no confirmed participant intake.",
    clarifyHint: "Current availability is uncertain or the reviewed route has closed.",
    sources: "Evidence trail", next: "Next step", checked: "Checked", review: "Suggested recheck", due: "Review due",
    openProvider: "Open official service page",
    free: "Free as published", unknown: "Price unknown", funding_closed: "Grant exhausted",
    vilnius: "Vilnius", lithuania: "Lithuania (national)", online: "Online", onsite: "In person", both: "Online / in person", formatUnknown: "Format unconfirmed", save: "Save for recheck", remove: "Remove from saved",
    empty: "No matching records. Try a shorter topic or reset the filters.", local: "Scout saves stay on this device, separate from My plan. Recheck manually.",
    funding: "Funding", procurement: "Procurement", award: "Contract award", provider: "Provider", announcement: "Announcement", form: "Registration form",
  },
  ru: {
    title: "SocialBridge Scout", description: "Проследите путь от проекта до исполнителя. Финансирование само по себе не подтверждает набор.",
    manual: "Ручная проверка", reset: "Сбросить фильтры", savedEmpty: "Сохраняйте находки, чтобы вернуться к ним позже.", results: "Найдено",
    service: "Услуга опубликована", planned: "В планах", announced: "Объявлено", closed: "Закрыто",
    search: "Поиск по источникам", placeholder: "Карьера или PMIF-2.01-V-03-16", all: "Все этапы", saved: "Сохранённое",
    act: "Услуги", watch: "На заметку", clarify: "Уточнить статус",
    actHint: "Опубликованные услуги с конкретным следующим шагом. Уточните запись у организации.",
    watchHint: "Финансирование, закупки и объявления без подтверждённого набора участников.",
    clarifyHint: "Актуальность неизвестна или проверенный способ получения помощи закрыт.",
    sources: "Цепочка доказательств", next: "Следующий шаг", checked: "Проверено", review: "Рекомендуемая проверка", due: "Пора перепроверить",
    openProvider: "Открыть официальный сайт услуги",
    free: "Опубликовано как бесплатное", unknown: "Цена неизвестна", funding_closed: "Грант исчерпан",
    vilnius: "Вильнюс", lithuania: "Литва (вся страна)", online: "Онлайн", onsite: "Очно", both: "Онлайн / очно", formatUnknown: "Формат неизвестен", save: "Сохранить для проверки", remove: "Убрать из сохранённых",
    empty: "Совпадений нет. Попробуйте короткий запрос или измените фильтр.", local: "Список Scout хранится на устройстве отдельно от плана. Проверяйте вручную.",
    funding: "Финансирование", procurement: "Закупка", award: "Результат закупки", provider: "Организация", announcement: "Объявление", form: "Форма записи",
  },
};

const snapshot = scoutSignals.map(signal => signal.checkedAt).sort().at(-1);
const hints = {act: "actHint", watch: "watchHint", clarify: "clarifyHint"} as const;

type EvidenceKind = "funding" | "procurement" | "award" | "provider" | "announcement" | "form";

function EvidenceTrail({ item, language }: {item: ScoutSignal; language: ScoutLanguage}) {
  const t = copy[language];
  return <details className="scout-evidence">
    <summary>{t.sources} ({item.evidence.length})</summary>
    <ol>{item.evidence.map(source => <li key={source.url}>
      <a href={source.url} target="_blank" rel="noreferrer">
        <span>{t[source.kind as EvidenceKind]}</span>
        <span>{new URL(source.url).hostname.replace(/^www\./, "")} ↗</span>
      </a>
      <p>{source.fact[language]}</p>
    </li>)}</ol>
  </details>;
}

function readSaved() {
  try {
    return (localStorage.getItem("socialbridge:scout-watch") ?? "").split(",")
      .filter(id => scoutSignals.some(signal => signal.id === id));
  } catch { return []; }
}

export default function ScoutPanel({ language, query, filter, city, directoryIds, onQuery, onReset, onDirectory }: {
  directoryIds:string[];
  language: ScoutLanguage; query: string; filter:string; city:string;
  onQuery:(query:string)=>void; onReset:()=>void; onDirectory:(id?:string)=>void
}) {
  useEffect(()=>{document.getElementById("scout-title")?.focus()},[]);
  const t = copy[language];
  const ru=language==="ru";
  const [group, setGroup] = useState<ScoutGroup | "all">("all");
  const [onlySaved, setOnlySaved] = useState(false);
  const [saved, setSaved] = useState(readSaved);
  const [storageFailed, setStorageFailed] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const savedFilter = useRef<HTMLButtonElement>(null);
  const matches = searchScout(query,"all",language,filter,city).filter(item => !onlySaved || saved.includes(item.id));
  const results = matches.filter(item => group === "all" || group === item.group);
  function reset() {
    onQuery("");
    onReset();
    setGroup("all");
    setOnlySaved(false);
    search.current?.focus();
  }
  function toggle(id: string) {
    const next = saved.includes(id) ? saved.filter(value => value !== id) : [...saved, id];
    setSaved(next);
    if (onlySaved && saved.includes(id)) savedFilter.current?.focus();
    try { localStorage.setItem("socialbridge:scout-watch", next.join(",")); setStorageFailed(false); }
    catch { setStorageFailed(true); }
  }
  return <section className="scout-panel" aria-labelledby="scout-title">
    <div className="page-card scout-header">
      <div className="scout-masthead">
        <h1 id="scout-title" tabIndex={-1}>{t.title}</h1>
        {snapshot && <span>{t.manual} · <time dateTime={snapshot}>{snapshot}</time></span>}
      </div>
      <p>{t.description}</p>
      <label htmlFor="scout-query">{t.search}</label>
      <input id="scout-query" ref={search} type="search" maxLength={300} value={query} onChange={event => onQuery(event.target.value)} placeholder={t.placeholder}/>
      <div className="scout-summary">
        <span>{city} · {({course:ru?"Обучение":"Learning",support:ru?"Поддержка":"Support",volunteer:ru?"Волонтёрство":"Volunteer"} as Record<string,string>)[filter] ?? (ru?"Все категории":"All categories")}</span>
        <button onClick={()=>onDirectory()}>{ru?"Вернуться к результатам":"Back to directory results"}</button>
      </div>
      <div className="filter-tabs" role="group" aria-label={t.all}>
        {(["all", ...scoutGroups] as const).map(value => <button key={value} aria-pressed={group===value}
          className={group===value ? "selected" : ""} onClick={() => setGroup(value)}>{t[value]} <span>{value==="all" ? matches.length : matches.filter(item => item.group === value).length}</span></button>)}
        <button ref={savedFilter} aria-pressed={onlySaved} className={onlySaved ? "selected" : ""} onClick={() => setOnlySaved(!onlySaved)}>{t.saved} ({saved.length})</button>
      </div>
      <div className="scout-summary">
        <p role="status">{t.results} · {results.length}</p>
        <small role="status">{storageFailed ? (language==="ru" ? "Список доступен только в этой вкладке." : "List available in this tab only.") : t.local}</small>
        {(query || filter!=="all" || group !== "all" || onlySaved) && <button onClick={reset}>{t.reset}</button>}
      </div>
    </div>
    {!results.length && <div className="empty-card">{onlySaved && !saved.length ? t.savedEmpty : t.empty}
        {query.trim() && !onlySaved && <p>{ru?"В Scout меньше источников. В каталоге можно сравнить альтернативы с теми же условиями.":"Scout covers fewer sources. Compare alternatives in the directory with the same constraints."}</p>}</div>}
    {scoutGroups.map(category => {
      const items = results.filter(item => item.group === category);
      if (!items.length) return null;
      return <section key={category} className="scout-group" aria-labelledby={"scout-" + category}>
        <div className="scout-intro">
          <h3 id={"scout-" + category}>{t[category]} ({items.length})</h3>
          <p>{t[hints[category]]}</p>
        </div>
        {items.map(item => <article key={item.id} className="scout-card" data-scout-id={item.id}>
          <div className="scout-meta"><span className={"scout-badge " + category}>{t[item.stage as "service" | "planned" | "announced" | "procurement" | "funding" | "closed"]}</span>
            <span>{t[item.region as "vilnius" | "lithuania"]}</span>
            <span>{item.format === "unknown" ? t.formatUnknown : t[item.format]}</span>
            <span>{t[item.cost as "free" | "unknown" | "funding_closed"]}</span></div>
          <h4>{item.title[language]}</h4>
          <div className="scout-trail">{item.evidence.map(source=>
            <span key={source.url}>{t[source.kind as EvidenceKind]}</span>)}</div>
          <p>{item.summary[language]}</p>
          {item.projectId && <p>{item.executor} · {item.projectId}</p>}
          {query.trim() && <p className="scout-fit" data-fit={item.match}>{item.matchReason}</p>}
          <div className="scout-next"><strong>{t.next}</strong><p>{item.next[language]}</p>
            {item.evidence.some(source=>source.kind==="provider") && <a className="scout-service-link" href={item.evidence.filter(source => source.kind === "provider").at(-1)?.url}
              target="_blank" rel="noreferrer">{t.openProvider} ↗</a>}</div>
          <div className="scout-meta"><span>{t.checked} <time dateTime={item.checkedAt}>{item.checkedAt}</time></span>
            <span>{t.review} <time dateTime={item.reviewBy}>{item.reviewBy}</time></span>
            {item.reviewDue && <strong>{t.due}</strong>}</div>
          <div className="scout-card-actions">
          <EvidenceTrail item={item} language={language}/>
          {item.catalogId && directoryIds.includes(item.catalogId) && <button className="outline-button scout-directory" onClick={()=>onDirectory(item.catalogId)}>
            {ru?"Сравнить в каталоге":"Compare in directory"}</button>}
          <button className="outline-button" aria-pressed={saved.includes(item.id)} onClick={() => toggle(item.id)}
            aria-label={(saved.includes(item.id) ? t.remove : t.save) + " · " + item.title[language]}>{saved.includes(item.id) ? t.remove : t.save}</button>
          </div>
          <OpportunityTrail signal={item} language={language}/>
        </article>)}
      </section>;
    })}
    <p>{ru?"Отдельная симуляция без передачи запроса организации.":"Separate simulation. No request goes to the listed organisation."}{" "}
      <a href="#demo">{ru?"Проверить восстановление в демо":"Explore recovery in the demo"}</a></p>
  </section>;
}
