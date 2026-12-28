import { useEffect, useState } from "react";
import "./agent-design.css";

// Keep only known labels and timing in React. Trace payloads can contain
// the visitor's message, tool arguments, partner content and provider errors.
type TraceEvent = {
  id?: string;
  parent?: string;
  kind: string;
  phase: string;
  tool?: string;
  network?: string;
  status?: string;
  decision?: string;
  durationMs?: number;
  mock?: boolean;
};
type Trace = EventTarget & { events: TraceEvent[] };
type Labels = [string, string];
const actions = new Map<string, Labels>([
  ["model_call", ["Model response", "Ответ модели"]],
  ["remote_fetch", ["Read partner files", "Чтение файлов партнёра"]],
  ["remote_call", ["Run partner graph", "Запуск графа партнёра"]],
  ["tool", ["Tool call", "Вызов инструмента"]],
  ["website_search_verified_opportunities", ["Directory lookup", "Поиск в каталоге"]],
  ["website_search_live_opportunities", ["Publication search", "Поиск публикаций"]],
  ["website_search_scout_signals", ["Scout research", "Поиск Scout"]],
  ["website_get_handoff_status", ["Read OpenHandoff status", "Проверка статуса OpenHandoff"]],
  ["language_programs", ["Northstar · demo", "Northstar · демо"]],
  ["backup_courses", ["Open Routes · demo", "Open Routes · демо"]],
]);
const labels = {
  idle: ["Ready for a question", "Можно задать вопрос"],
  running: ["In progress", "В работе"],
  decision: ["Your approval is needed below", "Ниже нужно ваше решение"],
  declined: ["Declined", "Отклонено"],
  interrupted: ["Interrupted", "Прервано"],
  partial: ["Some steps failed", "Часть шагов не выполнена"],
  error: ["Request failed", "Ошибка запроса"],
  ok: ["Finished", "Завершено"],
  answered: ["Answer received", "Ответ получен"],
  mock: ["Simulated response", "Тестовый ответ"],
};
type State = keyof typeof labels;
type Step = { id: string; action: string; state: State; ms?: number };
type Snapshot = { state: State; steps: Step[] };

function observeRun(trace: Trace, publish: (view: Snapshot) => void) {
  const spans = new Set<string>();
  const steps = new Map<string, Step>();
  let state: State = "idle";
  let runId: string | undefined;
  const mount = document.getElementById("agent-runtime-chat");
  const consent = () => !!mount?.querySelector(".ns-consent-actions button");
  let waiting = consent();
  function show() {
    publish({state: waiting && state === "running" ? "decision" : state, steps: [...steps.values()]});
  }
  function apply(e: TraceEvent) {
    if (e.phase === "update") return false;
    if (e.kind === "run" && e.phase === "start" && e.id) {
      spans.clear();
      steps.clear();
      runId = e.id;
      spans.add(runId);
      state = "running";
      return true;
    }
    if (state !== "running") return false;
    if (e.kind === "run" && e.phase === "end" && e.id === runId) {
      const recent = [...steps.values()];
      state = e.status !== "ok" ? "error"
        : recent.some(step => step.state === "error") ? "partial"
        : recent.some(step => step.state === "declined") ? "declined" : "answered";
      return true;
    }
    if (!e.parent || !spans.has(e.parent)) return false;
    if (e.kind === "consent" && e.decision === "declined") {
      const step = steps.get(e.parent);
      steps.set(e.parent, {id:e.parent, action:step?.action ?? "tool", state:"declined"});
      return true;
    }
    if (!e.id || (e.phase !== "start" && e.phase !== "end")) return false;
    spans.add(e.id);
    if (!actions.has(e.kind)) return false;
    const action = e.kind === "tool" && e.tool && actions.has(e.tool) ? e.tool : e.kind;
    const status = steps.get(e.id)?.state === "declined" ? "declined"
      : e.phase === "start" ? "running"
      : e.status === "steered" ? "interrupted"
      : e.status !== "ok" ? "error" : e.mock ? "mock" : "ok";
    steps.set(e.id, {id:e.id, action, state:status, ms:e.durationMs});
    return true;
  }
  // Replay only the current turn after remount. A late span from an earlier
  // request must belong to this turn's parent chain before it can affect it.
  let start = trace.events.length;
  while (start && !(trace.events[start-1].kind === "run" && trace.events[start-1].phase === "start")) start--;
  if (start) trace.events.slice(start-1).forEach(apply);
  show();
  const onEvent = (event: Event) => {
    if (apply((event as CustomEvent<TraceEvent>).detail)) show();
  };
  trace.addEventListener("event", onEvent);
  const observer = new MutationObserver(() => {
    const next = consent();
    if (next !== waiting) { waiting = next; show(); }
  });
  if (mount) observer.observe(mount, {childList:true, subtree:true});
  return () => {
    trace.removeEventListener("event", onEvent);
    observer.disconnect();
  };
}

export function AgentActivity({language}: {language: string}) {
  const [view,setView] = useState<Snapshot>();
  useEffect(() => {
    const trace = (window as Window & {__nsweb?: {trace?: Trace}}).__nsweb?.trace;
    if (trace) return observeRun(trace,setView);
  }, []);
  if (!view) return null;
  const ru = language === "ru";
  const index = ru ? 1 : 0;
  return <div className="sb-activity" data-result={view.state}>
    <span role="status">{labels[view.state][index]}</span>
    {!!view.steps.length && <details>
      <summary>{ru ? "Действия по запросу" : "Request activity"} · {view.steps.length}</summary>
      <ol>{view.steps.map(step => <li key={step.id}>
        <div>{actions.get(step.action)?.[index]}<code>{step.action}</code></div>
        <span>{labels[step.state][index]}
          {typeof step.ms === "number" && Number.isFinite(step.ms) && <small>{Math.round(step.ms)} {ru ? "мс" : "ms"}</small>}
        </span>
      </li>)}</ol>
    </details>}
  </div>;
}
