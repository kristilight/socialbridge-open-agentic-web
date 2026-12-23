import { useState } from "react";
import { scoutGroups, scoutSignals, searchScout, type ScoutGroup, type ScoutLanguage } from "./lib/scout";

const copy = {
  en: {
    title: "SocialBridge Scout", description: "Follow official evidence from funding to actual services. Search the reviewed source snapshot.",
    search: "Search the evidence", placeholder: "Try family, career or Lithuanian", all: "All stages", saved: "Saved",
    act: "Act today", watch: "Watch for updates", clarify: "Clarify or exclude",
    actHint: "Published services with a concrete next step. Confirm appointments with the provider.",
    watchHint: "Funding, procurement or announcements with no confirmed participant intake.",
    clarifyHint: "Current availability is uncertain or the reviewed route has closed.",
    sources: "Evidence trail", next: "Next step", checked: "Checked", review: "Suggested recheck", due: "Review due",
    openProvider: "Open official service page",
    free: "Free as published", unknown: "Price unknown", funding_closed: "Grant exhausted",
    vilnius: "Vilnius", lithuania: "Lithuania (national)", online: "Online", onsite: "In person", both: "Online / in person", formatUnknown: "Format unconfirmed", save: "Save for recheck", remove: "Remove from saved",
    empty: "No evidence matched. Try a shorter topic or reset the filters.", count: "records", local: "Saved on this device. Rechecks are manual.",
    funding: "Funding", procurement: "Procurement", award: "Contract award", provider: "Provider", announcement: "Announcement", form: "Registration form",
  },
  ru: {
    title: "SocialBridge Scout", description: "Проследите путь от финансирования до реальных услуг. Поиск по проверенным источникам с датами.",
    search: "Поиск по источникам", placeholder: "Например: семья, карьера, литовский", all: "Все этапы", saved: "Сохранённое",
    act: "Можно действовать", watch: "Следить", clarify: "Уточнить или исключить",
    actHint: "Опубликованные услуги с конкретным следующим шагом. Уточните запись у организации.",
    watchHint: "Финансирование, закупки и объявления без подтверждённого набора участников.",
    clarifyHint: "Актуальность неизвестна или проверенный способ получения помощи закрыт.",
    sources: "Цепочка доказательств", next: "Следующий шаг", checked: "Проверено", review: "Рекомендуемая проверка", due: "Пора перепроверить",
    openProvider: "Открыть официальный сайт услуги",
    free: "Опубликовано как бесплатное", unknown: "Цена неизвестна", funding_closed: "Грант исчерпан",
    vilnius: "Вильнюс", lithuania: "Литва (вся страна)", online: "Онлайн", onsite: "Очно", both: "Онлайн / очно", formatUnknown: "Формат неизвестен", save: "Сохранить для проверки", remove: "Убрать из сохранённых",
    empty: "Совпадений нет. Попробуйте короткий запрос или измените фильтр.", count: "записей", local: "Сохранено на этом устройстве. Перепроверка вручную.",
    funding: "Финансирование", procurement: "Закупка", award: "Результат закупки", provider: "Организация", announcement: "Объявление", form: "Форма записи",
  },
};

function readSaved() {
  try {
    return (localStorage.getItem("socialbridge:scout-watch") ?? "").split(",")
      .filter(id => scoutSignals.some(signal => signal.id === id));
  } catch { return []; }
}

export default function ScoutPanel({ language, initialQuery }: { language: ScoutLanguage; initialQuery: string }) {
  const t = copy[language];
  const [query, setQuery] = useState(initialQuery);
  const [group, setGroup] = useState<ScoutGroup | "all">("all");
  const [onlySaved, setOnlySaved] = useState(false);
  const [saved, setSaved] = useState(readSaved);
  const [storageFailed, setStorageFailed] = useState(false);
  const results = searchScout(query, group).filter(item => !onlySaved || saved.includes(item.id));
  const today = new Date().toISOString().slice(0, 10);
  function toggle(id: string) {
    const next = saved.includes(id) ? saved.filter(value => value !== id) : [...saved, id];
    setSaved(next);
    try { localStorage.setItem("socialbridge:scout-watch", next.join(",")); }
    catch { setStorageFailed(true); }
  }
  return <section className="scout-panel" aria-labelledby="scout-title">
    <div className="page-card scout-header">
      <h2 id="scout-title">{t.title}</h2><p>{t.description}</p>
      <label htmlFor="scout-query">{t.search}</label>
      <input id="scout-query" type="search" maxLength={300} value={query} onChange={event => setQuery(event.target.value)} placeholder={t.placeholder}/>
      <div className="filter-tabs" role="group" aria-label={t.all}>
        {(["all", ...scoutGroups] as const).map(value => <button key={value} aria-pressed={group===value}
          className={group===value ? "selected" : ""} onClick={() => setGroup(value)}>{t[value]}</button>)}
        <button aria-pressed={onlySaved} className={onlySaved ? "selected" : ""} onClick={() => setOnlySaved(!onlySaved)}>{t.saved} ({saved.length})</button>
      </div>
      <small>{storageFailed ? (language==="ru" ? "Список доступен только в этой вкладке." : "List available in this tab only.") : t.local}</small>
      <p role="status">{results.length} {t.count}</p>
    </div>
    {!results.length && <div className="empty-card">{t.empty}</div>}
    {scoutGroups.map(category => {
      const items = results.filter(item => item.group === category);
      if (!items.length) return null;
      return <section key={category} className="scout-group" aria-labelledby={"scout-" + category}>
        <h3 id={"scout-" + category}>{t[category]} ({items.length})</h3>
        <p>{t[({act:"actHint",watch:"watchHint",clarify:"clarifyHint"} as const)[category]]}</p>
        {items.map(item => <article key={item.id} className="scout-card" data-scout-id={item.id}>
          <div className="scout-meta"><span className={"scout-badge " + category}>{t[category]}</span>
            <span>{t[item.region as "vilnius" | "lithuania"]}</span>
            <span>{item.format === "unknown" ? t.formatUnknown : t[item.format]}</span>
            <span>{t[item.cost as "free" | "unknown" | "funding_closed"]}</span></div>
          <h4>{item.title[language]}</h4><p>{item.summary[language]}</p>
          <div className="scout-next"><strong>{t.next}</strong><p>{item.next[language]}</p>
            {item.group === "act" && <a className="scout-service-link" href={item.evidence.filter(source => source.kind === "provider").at(-1)?.url}
              target="_blank" rel="noreferrer">{t.openProvider} ↗</a>}</div>
          <div className="scout-meta"><span>{t.checked} <time dateTime={item.checkedAt}>{item.checkedAt}</time></span>
            <span>{t.review} <time dateTime={item.reviewBy}>{item.reviewBy}</time></span>
            {today > item.reviewBy && <strong>{t.due}</strong>}</div>
          <details className="scout-evidence"><summary>{t.sources} ({item.evidence.length})</summary>
            <ol>{item.evidence.map((source, index) => <li key={index}><a href={source.url} target="_blank" rel="noreferrer">{t[source.kind as "funding" | "procurement" | "award" | "provider" | "announcement" | "form"]} ↗</a><p>{source.fact[language]}</p></li>)}</ol>
          </details>
          <button className="outline-button" aria-pressed={saved.includes(item.id)} onClick={() => toggle(item.id)}
            aria-label={(saved.includes(item.id) ? t.remove : t.save) + " · " + item.title[language]}>{saved.includes(item.id) ? t.remove : t.save}</button>
        </article>)}
      </section>;
    })}
  </section>;
}
