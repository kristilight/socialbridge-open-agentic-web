import { useState } from "react";
import { freshness } from "./lib/freshness.mjs";
import { enrollmentStatus } from "./lib/opportunity-search.mjs";
import type catalog from "../data/verified-opportunities.json";

type Offer = (typeof catalog.opportunities)[number];
const key = "socialbridge:radar:v1";
const labels = {
  en: {
    title: "Opportunity radar", description: "Compare this directory with a snapshot on this device. Open a source to check intake manually. No background monitoring.",
    save: "Remember current directory", clear: "Forget snapshot", since: "Compared with", added: "New listing", changed: "Terms changed", removed: "No longer listed",
    error: "Cannot access the snapshot on this device.", same: "No changes in the tracked terms.", previous: "Previous terms",
  },
  ru: {
    title: "Радар возможностей", description: "Сравните каталог со снимком на этом устройстве. Проверьте набор вручную у источника. Фонового мониторинга нет.",
    save: "Запомнить текущий каталог", clear: "Удалить снимок", since: "Сравнение со снимком", added: "Новая запись", changed: "Условия изменились", removed: "Больше нет в каталоге",
    error: "Снимок на этом устройстве недоступен.", same: "Отслеживаемые условия не менялись.", previous: "Прежние условия",
  },
};
export function snapshot(offers: Offer[]) {
  return {
    at: new Date().toISOString(),
    entries: offers.map(offer => {
      const {id,title,cost,schedule,availability,criteria,language,place} = offer;
      const review = freshness(offer);
      return {id,title,terms:[cost,schedule,availability,...criteria,language,place].join(" · "),
        intake:enrollmentStatus(offer), due:review.dueAt, review:review.reason};
    }),
  };
}
type Snapshot = ReturnType<typeof snapshot>;
function load(): Snapshot | null | false {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value: Snapshot = JSON.parse(raw);
    if (typeof value.at === "string" && Number.isFinite(Date.parse(value.at)) && Array.isArray(value.entries)
      && value.entries.every(row => [row.id,row.title,row.terms].every(field => typeof field === "string")
        && [row.intake,row.due,row.review].every(field => field == null || typeof field === "string"))) return value;
  } catch { /* Offer a way to delete malformed snapshots. */ }
  return false;
}

export default function Radar({offers, language}: {offers: Offer[]; language: keyof typeof labels}) {
  const t = labels[language];
  const [previous, setPrevious] = useState(load);
  const [error,setError] = useState(false);
  function update(next: Snapshot | null) {
    try {
      if (next) localStorage.setItem(key,JSON.stringify(next));
      else localStorage.removeItem(key);
      setPrevious(next);
      setError(false);
    } catch { setError(true); }
  }
  const now = snapshot(offers);
  const changes = previous ? now.entries.flatMap(row => {
    const old = previous.entries.find(item => item.id === row.id);
    return old?.terms === row.terms && old.intake === row.intake && old.due === row.due && old.review === row.review
      ? [] : [{...row,label:old?t.changed:t.added,prior:old}];
  }) : [];
  const removed = previous ? previous.entries.filter(old => !now.entries.some(row => row.id === old.id)) : [];
  return <section className="radar">
    <h3>{t.title}</h3><p>{t.description}</p>
    {(error || previous===false) && <p role="alert">{t.error}</p>}
    {previous && <div role="status">
      <strong>{t.since} {new Date(previous.at).toLocaleString(language)}</strong>
      {!changes.length && !removed.length && <p>{t.same}</p>}
      {changes.map(row => <details key={row.id}><summary>{row.label} · {row.title}</summary>
        {row.prior && <p>{t.previous} · {row.prior.terms} · {describe(row.prior,language)}</p>}
        <p>{row.terms} · {describe(row,language)}</p>
        <a href={offers.find(x=>x.id===row.id)?.sourceUrl} target="_blank" rel="noreferrer">{row.title} ↗</a></details>)}
      {removed.map(row => <p key={row.id}>{t.removed} · {row.title}</p>)}
    </div>}
    {previous === null ? <button className="outline-button" onClick={()=>update(now)}>{t.save}</button>
      : <button className="outline-button" onClick={()=>update(null)}>{t.clear}</button>}
  </section>;
}

function describe(row: Snapshot["entries"][number], language: "en"|"ru") {
  const ru=language==="ru";
  if (!row.intake) return ru?"Старый снимок без данных о наборе":"Intake missing in older snapshot";
  const states: Record<string,string> = {OPEN:"Открыт",CLOSED:"Закрыт",UPCOMING:"Скоро",ONGOING:"Постоянно",WAITLIST:"Лист ожидания",UNKNOWN:"Неизвестно"};
  return [ru?"Набор":"Intake", ru?states[row.intake]:row.intake,
    ru?"Перепроверка":"Review",row.due??"—", row.review?(ru?"Уточните условия":"Recheck terms"):""].join(" ");
}
