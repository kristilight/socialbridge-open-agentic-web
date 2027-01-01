import { useEffect, useRef, useState } from "react";
import { inferLiveTopic, liveTopics, searchOfficialSources, type LiveTopic, type LiveResult } from "./lib/live-search";

const translations = {
  en: {
    title: "Search live official sources", description: "Retrieve current publications from official providers. Only a selected topic is sent, with no free-text query or profile.",
    label: "Topic", button: "Search publications", cancel: "Cancel", loading: "Checking official sources…",
    error: "Live search is unavailable. The verified directory remains available.", noMatches: "No matching publication was found in the accessible sources.",
    noSources: "All sources are unavailable. Try again later.", lead: "Publication lead · may be old or outside Vilnius. Verify dates, price, intake, service language and eligibility with the provider.",
    duplicates: "Language editions of the same publication may appear separately.",
    checked: "Retrieved", published: "Published", partial: "Some sources could not be reached.", ok: "available", unavailable: "unavailable",
    english: "English learning", learning: "Learning and courses", support: "Support and integration", volunteering: "Volunteering", russian: "Russian-language leads", career: "Career and training", family: "Family support",
  },
  ru: {
    title: "Поиск по живым официальным источникам", description: "Получайте текущие публикации официальных организаций. Передаётся только выбранная тема, без свободного текста и профиля.",
    label: "Тема", button: "Искать публикации", cancel: "Отмена", loading: "Проверяем официальные источники…",
    error: "Живой поиск недоступен. Проверенный каталог продолжает работать.", noMatches: "В доступных источниках подходящих публикаций пока не найдено.",
    noSources: "Все источники недоступны. Попробуйте позже.", lead: "Публикация для проверки · может быть старой или вне Вильнюса. Уточните даты, цену, набор, язык услуги и условия у организации.",
    duplicates: "Разные языковые версии одной публикации могут отображаться отдельно.",
    checked: "Получено", published: "Опубликовано", partial: "Некоторые источники недоступны.", ok: "доступен", unavailable: "недоступен",
    english: "Английский", learning: "Обучение и курсы", support: "Помощь и интеграция", volunteering: "Волонтёрство", russian: "Публикации на русском", career: "Карьера и обучение", family: "Семейная помощь",
  },
};

export default function LiveSearchPanel({ language, query }: { language: "en" | "ru"; query: string }) {
  const t = translations[language];
  const [topic, setTopic] = useState<LiveTopic>(() => inferLiveTopic(query));
  const [result, setResult] = useState<LiveResult>();
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => { setTopic(inferLiveTopic(query)); }, [query]);
  useEffect(() => () => controller.current?.abort(), []);

  async function search() {
    controller.current?.abort();
    const active = new AbortController();
    controller.current = active;
    setResult(undefined);
    setState("loading");
    try {
      const response = await searchOfficialSources(topic, active.signal);
      if (!active.signal.aborted && controller.current === active) {
        setResult(response);
        setState("idle");
      }
    } catch {
      if (!active.signal.aborted && controller.current === active) setState("error");
    }
  }
  function cancel() {
    controller.current?.abort();
    controller.current = null;
    setState("idle");
  }
  return <section className="page-card live-search-panel" aria-labelledby="live-search-title">
    <h2 id="live-search-title">{t.title}</h2><p>{t.description}</p>
    <div className="live-search-controls"><label htmlFor="live-topic">{t.label}</label>
      <select id="live-topic" value={topic} onChange={event => setTopic(event.target.value as LiveTopic)} disabled={state === "loading"}>
        {liveTopics.map(value => <option value={value} key={value}>{t[value]}</option>)}
      </select>
      <button className="outline-button" disabled={state === "loading"} onClick={() => void search()}>{t.button}</button>
      {state === "loading" && <button className="outline-button" onClick={cancel}>{t.cancel}</button>}
    </div>
    <div role="status">{state === "loading" ? t.loading : state === "error" ? t.error : null}</div>
    {result && <div className="live-results">
      <p>{t.checked}: <time dateTime={result.searchedAt}>{new Date(result.searchedAt).toLocaleString(language === "ru" ? "ru-RU" : "en-GB")}</time> · {t[result.topic]}</p>
      <small>{t.duplicates}</small>
      <ul className="live-source-status">{result.sources.map(source => <li key={source.source}>{source.source} — {t[source.status]} ({source.count})</li>)}</ul>
      <p role="status">{result.sources.every(source => source.status === "unavailable") ? t.noSources :
        result.sources.some(source => source.status === "unavailable") ? t.partial : ""}
        {result.results.length === 0 && result.sources.some(source => source.status === "ok") ? " " + t.noMatches : ""}</p>
      {result.results.map(item => <article className="live-lead" key={item.url}>
        <small>{item.source}{item.publishedAt && Number.isFinite(Date.parse(item.publishedAt)) ? " · " + t.published + " " + new Date(item.publishedAt).toLocaleDateString(language === "ru" ? "ru-RU" : "en-GB") : ""}</small><h3><a href={item.url} target="_blank" rel="noreferrer">{item.title} ↗</a></h3><p>{t.lead}</p>
      </article>)}
    </div>}
  </section>;
}
