/// <reference types="vite/client" />
import {OpportunityTrail} from "./OpportunityTrail";
import {localOptions as localSettings} from "./lib/local-profile";
import { demoLock, stamp, checkLegacyJournal, readHandoffStatus } from "./lib/handoff-status";
import {freshness} from "./lib/freshness.mjs";
import { permitsPeer } from "./lib/peer-policy";
import { allowed, exchange, intent, isPeerOperation, proposal, sessionFor, type DemoSession } from "./lib/peer-handoff";
import { AgentActivity } from "./AgentActivity";
import { Component, lazy, Suspense, type ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createIndexedDbStorage, OperationLedger, type Proof } from "../packages/openhandoff/index.mjs";
import catalogData from "../data/verified-opportunities.json";
import { searchOpportunities, type SearchMatch, type DirectoryProfile } from "./lib/opportunity-search.mjs";
import { localizeOffer } from "./lib/localize";

import { scoutAction, searchScout } from "./lib/scout";
import type { RuntimeEngine } from "./lib/runtime-guard";

import SemanticSearch from "./SemanticSearch";
import LiveSearchPanel from "./LiveSearchPanel";
import { inferLiveTopic, liveSearchAction, liveTopics } from "./lib/live-search";

const ScoutPanel = lazy(()=>import("./ScoutPanel"));
const Radar = lazy(()=>import("./Radar"));
const AnswerCheck = lazy(()=>import("./AnswerCheck"));

// A missing optional chunk must leave the directory and ledger usable.
class OptionalPanel extends Component<{language:Language;children:ReactNode}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    const ru=this.props.language==="ru";
    if(this.state.failed)return <p role="alert">{ru
      ?"Раздел недоступен. Вернитесь в каталог или обновите страницу после восстановления связи."
      :"Section unavailable. Return to Discover or reload when connected."}</p>;
    return <Suspense fallback={<p role="status">{ru?"Загрузка…":"Loading…"}</p>}>{this.props.children}</Suspense>;
  }
}

const localAI = import.meta.env.DEV && import.meta.env.MODE === "local-ai";
const directoryTransport = globalThis.fetch.bind(globalThis);
type Language = "en" | "ru";
type Scenario = "normal" | "lost-after-commit" | "lost-before-commit" | "no-verifier" | "provider-offline" | "agent-offline";
type Offer = (typeof catalogData.opportunities)[number];
type Operation = Awaited<ReturnType<OperationLedger["create"]>>;
type PeerInfo = { key: string; organization: string; origin: string; networkName: string; state: "connected" | "offline" | "pending" };
import { evidence, recordOutcome } from "./lib/provider";
type WindowWithBridge = Window & { socialBridgeDataset?: { opportunities: Offer[]; operations: Array<Pick<Operation, "id" | "provider" | "serviceId" | "state" | "attempts" | "updatedAt"> & { proof?: Pick<Proof, "kind" | "evidence" | "reference"> }>; notice: string; updatedAt: string } };
type BrowserActionRegistry = { register: (definition: { name: string; description: string; inputSchema: Record<string, unknown>; effect: "read"; availability: "local-only"; execute: (args: Record<string, string>, context?: {signal?: AbortSignal}) => unknown }) => string };

const messages = {
  en: {
    saveOffer:"Save to plan", removeOffer:"Remove from plan", navDiscover: "Discover", navPlan: "My plan", navActivity: "Activity", search: "What are you looking for?", searchHint: "Try “free English classes in Vilnius”", searchGo: "Find options", greeting: "I found verified resources from official provider and Vilnius public-service pages. Confirm current availability and eligibility with each source.", profile: "Your preferences", profileSummary: "Vilnius · English · Adults 18+", edit: "Edit", matched: "Real opportunities and services", matchedHint: "Check the provider’s page for current openings and eligibility.", all: "All options", course: "Learning", support: "Support", volunteer: "Volunteer", source: "Source and eligibility", details: "View details", book: "Open official page", bookingBlocked: "View booking status", continueBooking: "Continue approved booking", simulation: "SIMULATED", verified: "OFFICIAL SOURCES", openSource: "Open source page", currentStatus: "Availability", testHandoff: "Run simulated handoff", updated: "Checked", quality: "Evidence quality", synthetic: "Official source", agentNetwork: "Simulated agent protocol", agentNetworkDesc: "These three independent demo sites show Open Agentic Web discovery. They are fictional and separate from the real-source directory.", agents: "agents connected", local: "Demo site not checked", verifyTitle: "OpenHandoff · operation safety", verifyHint: "A timeout is not proof of failure. Check the provider before any retry.", noOperations: "No booking operations yet.", secure: "Private by default", secureText: "No name, email or immigration details are needed. Your preferences stay in this browser.", walkthrough: "Demo scenario", walkthroughHint: "Choose a test path. Each run uses local synthetic records.", scenarioNormal: "Normal confirmation", scenarioCommitted: "Provider accepted · response lost", scenarioAbsent: "Timeout · provider confirms absence", scenarioNoVerify: "Timeout · provider cannot verify", scenarioOffline: "Provider unreachable before send", scenarioAgentOffline: "One partner agent unavailable", connect: "Test demo agent sites", connectHint: "Read-only public files · no personal data", consentTitle: "Contact three simulated agent sites?", consentText: "Check the destinations below before allowing this read-only lookup of fictional partners. It does not search for real opportunities; those are listed separately in the official-source directory.", consentAllow: "Run demo lookup", cancel: "Cancel", connected: "Demo sites checked", partial: "Some demo sites are unreachable. This does not affect the official-source directory.", bookingTitle: "Review this simulated booking", bookingText: "Only the synthetic opportunity ID, preferred session and an idempotency key would be sent to this simulated provider. A name and contact details are not requested.", bookingConfirm: "Confirm demo booking", bookingCancel: "Keep browsing", pending: "Preparing secure handoff…", unknown: "Result unknown · check before retry", verification: "Check provider record", safeRetry: "Retry same request safely", retryConsent: "Confirm safe retry", alt: "Find another provider", confirmed: "Verified booking", failed: "Could not reach provider", wait: "Provider unavailable", noVerification: "Verification unavailable. The outcome remains unknown. Do not retry.", absence: "Provider confirms no matching booking. A retry is now safe with the same idempotency key.", verifiedExisting: "Provider record matched the original idempotency key. No duplicate was created.", retrying: "Sending the approved same-key retry…", operationHistory: "Operation history", openHandoff: "OpenHandoff state machine", howItWorks: "A reusable browser-side reliability module that records consent, idempotency, provider evidence and recovery steps in IndexedDB.", runtime: "Open Agentic Web runtime", runtimeHint: "Official Neuro SAN browser runtime · bring your own provider key", runtimeConsent: "When you use the live chat, your chosen model provider receives the text you send. Check peer permissions before chatting. Persistent approvals can skip later prompts.", preferences: "Edit preferences", city: "City", age: "Age range", language: "Preferred language", goal: "Looking for", save: "Save preferences", adults: "18+", russian: "Russian", english: "English", sourceLine: "Official source", criteria: "Published criteria", confidence: "Source notes", sourceNotice: "Checked against the linked official page. Current schedules, intake and eligibility may change.", matches: "City and age appear to match; other requirements are unchecked", mayNotMatch: "Some basic profile checks do not match; review all criteria with the provider", ready: "Ready", sourceUnavailable: "Source unavailable", peerNetwork: "Public agent network", retryNeeded: "Verified no record", notSent: "Request not sent", openPanel: "Open", close: "Close", noNetwork: "Peer manifest or catalog did not pass validation.", newUpdate: "Directory snapshot", date: "18 Dec 2026", languageCourse: "Free English learning", socialHelp: "Local support and volunteering", planEmpty: "Save an opportunity to build a simple next-steps plan.", planOne: "Your next steps", planCopy: "A short plan, with each offer linked to its own source.", noPii: "Do not enter personal identifiers in agent requests.", simulationNotice: "The network below is simulated. Opportunity cards use official sources and do not submit applications.", chatLead: "Ask the open agent network", chatExpand: "Open agent chat", chatDesc: "The official browser runtime can call the published demo networks after your approval. Those peers are simulated. Opportunity cards use official sources. A model provider key is needed for live language-model turns.", noChatKey: "Add your own provider in model settings to start a real model conversation. The verified source directory works without a key.", demoSources: "Demo sources", role: "Agent role", connection: "Contact permission", eventLog: "Activity log", safeFallback: "Only offer an alternative after the first provider confirms no record, or proves the request was never sent.", copyId: "Copy operation ID", copied: "Copied", introPill: "LOCAL DIRECTORY · LITHUANIA", heroTitle: "Discover opportunities you didn't know existed.", heroSub: "Describe your goal. Compare learning, support and volunteering options against published conditions.", noPay: "Free resources listed", reviewed: "Dated source notes", network: "Official sources", handoff: "Handoff safety", sourcesCount: "official sources", selected: "Selected", dismiss: "Dismiss", empty: "No official-source records matched. Try a broader search or another category.", footer: "Opportunity cards link to public provider pages. The agent network and handoff records are clearly simulated.", queue: "Personal plan", started: "Prepared", awaiting: "Needs your confirmation", unknownState: "Result unknown", succeededState: "Verified complete", retryState: "Safe to continue", loading: "Checking independent sites…", profileNote: "Age and service language help sort equally relevant directory results. They stay in this browser and do not determine eligibility.", checked: "Checked", facts: "Current status", sourceLink: "Open agent definition"
  },
  ru: {
    saveOffer:"В план", removeOffer:"Убрать из плана", navDiscover: "Возможности", navPlan: "Мой план", navActivity: "Действия", search: "Что вы ищете?", searchHint: "Например: бесплатные курсы английского в Вильнюсе", searchGo: "Найти варианты", greeting: "Нашлись реальные ресурсы на официальных сайтах организаций и служб Вильнюса. Проверьте у источника актуальность набора и условия участия.", profile: "Ваши предпочтения", profileSummary: "Вильнюс · английский · 18+", edit: "Изменить", matched: "Реальные возможности и услуги", matchedHint: "Уточните набор и условия участия на сайте организации.", all: "Все варианты", course: "Обучение", support: "Поддержка", volunteer: "Волонтёрство", source: "Источник и условия", details: "Подробнее", book: "Открыть сайт организации", bookingBlocked: "Статус записи", continueBooking: "Продолжить запись", simulation: "СИМУЛЯЦИЯ", verified: "ОФИЦИАЛЬНЫЕ ИСТОЧНИКИ", openSource: "Открыть источник", currentStatus: "Актуальность", testHandoff: "Запустить симуляцию OpenHandoff", updated: "Проверено", quality: "Надёжность данных", synthetic: "Официальный источник", agentNetwork: "Симуляция протокола агентов", agentNetworkDesc: "Эти три независимых демо-сайта показывают обнаружение агентов Open Agentic Web. Это вымышленные сайты, отдельно от реального каталога.", agents: "агента подключены", local: "Демо-сайт не проверен", verifyTitle: "OpenHandoff · защита операций", verifyHint: "Тайм-аут не доказывает, что действие не выполнено. Перед повтором проверьте статус у поставщика.", noOperations: "Операций записи пока нет.", secure: "Данные остаются у вас", secureText: "Имя, почта и данные об иммиграционном статусе не нужны. Предпочтения остаются в этом браузере.", walkthrough: "Сценарий демо", walkthroughHint: "Выберите тестовый путь. Все записи локальные и синтетические.", scenarioNormal: "Обычное подтверждение", scenarioCommitted: "Поставщик принял · ответ потерян", scenarioAbsent: "Тайм-аут · отсутствие записи подтверждено", scenarioNoVerify: "Тайм-аут · поставщик не может проверить", scenarioOffline: "Поставщик недоступен до отправки", scenarioAgentOffline: "Один агент недоступен", connect: "Проверить демо-агентов", connectHint: "Только чтение публичных файлов · без личных данных", consentTitle: "Подключиться к трём симулированным агентам?", consentText: "Это техническое демо только для чтения на вымышленных сайтах-партнёрах. Оно не ищет реальные возможности: они отдельно перечислены в каталоге официальных источников.", consentAllow: "Запустить демо-поиск", cancel: "Отмена", connected: "Демо-сайты проверены", partial: "Некоторые демо-сайты недоступны. На каталог официальных источников это не влияет.", bookingTitle: "Проверьте запись в демо", bookingText: "Симулированному поставщику передаются только ID предложения, желаемое время и код защиты от повторной записи. Имя и контакты не запрашиваются.", bookingConfirm: "Подтвердить запись в демо", bookingCancel: "Отменить и вернуться к вариантам", pending: "Готовим безопасную передачу…", unknown: "Результат неизвестен · сначала проверка", verification: "Проверить запись у поставщика", safeRetry: "Безопасно повторить тот же запрос", retryConsent: "Подтвердить безопасный повтор", alt: "Другой поставщик", confirmed: "Запись подтверждена проверкой", failed: "Не удалось связаться с поставщиком", wait: "Поставщик недоступен", noVerification: "Проверка недоступна. Результат неизвестен. Не повторяйте запрос.", absence: "Поставщик подтвердил отсутствие записи. Теперь безопасно повторить запрос с тем же ключом идемпотентности.", verifiedExisting: "Запись найдена по исходному ключу идемпотентности. Дубликат не создан.", retrying: "Отправляем разрешённый повтор с тем же ключом…", operationHistory: "История операций", openHandoff: "Автомат состояний OpenHandoff", howItWorks: "Переиспользуемый браузерный модуль надёжности: хранит согласие, ключи идемпотентности, подтверждения поставщика и шаги восстановления в IndexedDB.", runtime: "Runtime Open Agentic Web", runtimeHint: "Официальный браузерный runtime Neuro SAN · используйте свой ключ модели", runtimeConsent: "При использовании live-чата выбранный вами поставщик модели получит отправленный текст. Проверьте разрешения партнёров. При постоянном разрешении повторного запроса может не быть.", preferences: "Настройки", city: "Город", age: "Возраст", language: "Язык общения", goal: "Что ищете", save: "Сохранить", adults: "18+", russian: "Русский", english: "Английский", sourceLine: "Официальный источник", criteria: "Опубликованные условия", confidence: "Примечание к источнику", sourceNotice: "Проверено по указанной официальной странице. Расписание, набор и условия могут измениться.", matches: "Город и возраст предварительно подходят; прочие условия не проверены", mayNotMatch: "Некоторые базовые условия не совпадают; проверьте все требования у поставщика", ready: "Доступен", sourceUnavailable: "Источник недоступен", peerNetwork: "Публичная сеть агента", retryNeeded: "Отсутствие записи проверено", notSent: "Запрос не отправлен", openPanel: "Открыть", close: "Закрыть", noNetwork: "Манифест агента или каталог не прошёл проверку.", newUpdate: "Снимок каталога", date: "18 дек. 2026", languageCourse: "Бесплатное обучение английскому", socialHelp: "Местная поддержка и волонтёрство", planEmpty: "Сохраните вариант, чтобы собрать план следующих шагов.", planOne: "Ваши следующие шаги", planCopy: "Краткий план с прямыми ссылками на источники предложений.", noPii: "Не вводите личные данные в запросы агентам.", simulationNotice: "Сеть ниже симулирована. Карточки возможностей ведут на официальные источники и не отправляют заявки.", chatLead: "Открытый агентный интернет", chatExpand: "Открыть чат с агентом", chatDesc: "Официальный браузерный runtime может обращаться к опубликованным демо-сетям после вашего согласия. Эти агенты симулированы. Карточки возможностей основаны на официальных источниках. Для live-ответов языковой модели нужен собственный ключ.", noChatKey: "Чтобы начать разговор с языковой моделью, добавьте собственный ключ в настройках. Каталог проверенных источников работает без ключа.", demoSources: "Источники демо", role: "Роль агента", connection: "Разрешение на подключение", eventLog: "Журнал действий", safeFallback: "Предлагайте альтернативу только после того, как первый поставщик подтвердил отсутствие записи или доказано, что запрос не отправлялся.", copyId: "Скопировать ID операции", copied: "Скопировано", introPill: "МЕСТНЫЙ КАТАЛОГ · ЛИТВА", heroTitle: "Откройте возможности, о которых вы не знали.", heroSub: "Опишите цель. Сравните условия обучения, получения помощи и волонтёрства по данным организаций.", noPay: "Есть бесплатные ресурсы", reviewed: "Дата проверки указана", network: "Официальные источники", handoff: "Защита передачи", sourcesCount: "официальных источников", selected: "Выбрано", dismiss: "Закрыть", empty: "В официальном каталоге нет совпадений. Попробуйте более общий запрос или другую категорию.", footer: "Карточки ведут на публичные страницы организаций. Сеть агентов и записи операций явно симулируются.", queue: "Мой план", started: "Старт", awaiting: "Ждёт вашего согласия", unknownState: "Результат неизвестен", succeededState: "Успешно проверено", retryState: "Можно безопасно продолжить", loading: "Проверяем независимые сайты…", profileNote: "Возраст и язык услуги влияют на порядок равноценных результатов каталога. Данные остаются в браузере. Право участия определяет организатор.", checked: "Проверено", facts: "Актуальность", sourceLink: "Открыть определение агента"
  },
} as const;

const initialOffers = catalogData.opportunities as Offer[];
const simulationOffer: Offer = {
  facets: {
    topic:"course", subject:"english", format:"unknown", kind:"course", freePublished:false,
    beginnerPublished:false, deliveryLanguages:[], deliveryScope:"unknown", foreignResidentTarget:false,
    registrationRoute:"simulation", uztStatus:"unknown",
  },
  id: "openhandoff-demo-course", provider: "OpenHandoff Demo Provider (SIMULATION)", category: "English learning",
  title: "Synthetic test registration", place: "Demo environment", schedule: "Sample session",
  duration: "Test only", cost: "Not a real service", language: "Demo data", criteria: ["Fictional provider", "No real registration is made"],
  confidence: "Synthetic fixture for OpenHandoff reliability scenarios.", source: "Local test fixture", sourceUrl: "",
  checkedAt: "2026-12-18", availability: "Simulation only", isSimulation: true, capacity: 0, agent: "language_programs",
};
const simulationAlternative: Offer = { ...simulationOffer, id: "openhandoff-demo-alternative", provider: "Alternative Demo Provider (SIMULATION)", agent: "backup_courses" };
const scenarioLabels: Record<Scenario, keyof (typeof messages)["en"]> = { normal: "scenarioNormal", "lost-after-commit": "scenarioCommitted", "lost-before-commit": "scenarioAbsent", "no-verifier": "scenarioNoVerify", "provider-offline": "scenarioOffline", "agent-offline": "scenarioAgentOffline" };
const iconPaths: Record<string, string> = {
  bridge: "M4 12h16M14 6l6 6-6 6M4 6v12", pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z M12 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z", book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5zM4 16h16M8 7h8M8 11h6", heart: "M20.8 8.7c0 5.2-8.8 10.1-8.8 10.1S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z", check: "m5 12 4 4L19 6", clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z M9 12l2 2 4-4", arrow: "M5 12h14M13 6l6 6-6 6", globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20", external: "M14 3h7v7m-1-6-9 9M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6", sparkle: "m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z", close: "m18 6-12 12M6 6l12 12"
};

function discover(offers: Offer[], query: string, filter: string, city: string, language: Language, profile?:DirectoryProfile) {
  const {results, summary} = searchOpportunities(offers,query,filter,city,language,{profile});
  return {summary, results: results.map(offer => localizeOffer(offer, language))};
}

type SourceCheck = { id?:string; title: string; url: string; checkedAt: string; reviewBy?: string };
type SourceReceipt = { tool: "Scout" | "Directory" | "Live"; rows: SourceCheck[]; unavailable?: number };
function registerAgentActions(actions: BrowserActionRegistry, report: (receipt: SourceReceipt)=>void) {
  actions.register({
    name: "search_live_opportunities",
    description: "Retrieve current publication leads from official Vilnius, Kursuok, Lithuanian Red Cross and National Library sources by a fixed topic. No raw user text, profile or identifiers are sent. Leads require provider confirmation; do not claim enrollment, cost, language or eligibility.",
    inputSchema: {type:"object",properties:{topic:{type:"string",enum:liveTopics}},required:["topic"],additionalProperties:false},
    effect:"read", availability:"local-only", execute:async (args,context)=>{
      const result=await liveSearchAction(args,context);
      if(!context?.signal?.aborted) report({tool:"Live",
        unavailable:result.sources.filter(source=>source.status==="unavailable").length,
        rows:result.results.map(item=>({title:item.title,url:item.url,checkedAt:result.searchedAt}))});
      return result;
    },
  });
  actions.register({
    name: "search_scout_signals",
    description: "Search dated Scout evidence once per query. Answer directly from the first receipt. Never repeat the same lookup. Use projectId, intake, checkedAt and evidence URLs when present. Distinguish act, watch and clarify. Never infer free access or open intake from funding.",
    inputSchema: { type: "object", properties: {
      query: {type:"string",maxLength:300},
      group: {type:"string",enum:["all","act","watch","clarify"]},
      interest: {type:"string",enum:["all","learning","support","volunteering"],default:"all",
        description:"Use all unless the user explicitly requests a category. Never infer a category from a name or location."},
      city: {type:"string",minLength:1,maxLength:80},
      language: {type:"string",enum:["en","ru"]},
    }, additionalProperties: false },
    effect: "read", availability: "local-only",
    execute: args => {
      const result = scoutAction(args);
      report({tool:"Scout",rows:result.results.map(row=>({
        title:row.title, url:row.providerUrl ?? row.evidence.at(-1)!.url, checkedAt:row.checkedAt, reviewBy:row.reviewBy
      }))});
      if (!localAI) return result;
      // Keep maintenance dates out of the model's answer about past checks.
      return {...result, results:result.results.map(({reviewBy: _reviewBy, keywords: _keywords, ...row})=>row)};
    },
  });
  actions.register({
    name: "search_verified_opportunities",
    description: "Search the dated local directory. Include the request in query to compare price, subject, level and format. Keep alternatives and unknown conditions separate. No live vacancy or eligibility information.",
    inputSchema: { type: "object", properties: {
      city: {type:"string", minLength:1, maxLength:80},
      query: {type:"string",maxLength:300,description:"Non-identifying English, Russian or Lithuanian search terms. Preserve exclusions and preferences."},
      language: {type:"string",enum:["en","ru"]},
      interest: {type:"string",enum:["all","learning","support","volunteering"]},
    }, required: ["city","interest"], additionalProperties: false },
    effect: "read", availability: "local-only",
    execute: ({city,interest,query="",language,...extra}) => {
      if (Object.keys(extra).length || (language !== undefined && !["en","ru"].includes(language)) ||
          typeof city !== "string" || !city.trim() || city.length>80 || typeof query!=="string" || query.length>300 ||
          !["learning","volunteering","support","all"].includes(interest)) throw Error("Invalid search options.");
      const locale = language==="ru" || (!language && /[а-яё]/i.test(query)) ? "ru":"en";
      const {results,summary} = discover(initialOffers,query,interest,city,locale);
      report({tool:"Directory",rows:results.map(row=>({
        id:row.id,title:row.title,url:row.sourceUrl,checkedAt:row.checkedAt
      }))});
      return {liveWebSearch:false, simulated:false, notice:catalogData.notice, updatedAt:catalogData.updatedAt,
        summary, results:results.map(({id,title,provider,place,schedule,cost,language,criteria,confidence,source,sourceUrl,checkedAt,availability,status,enrollment,match,matchLabel,matchReason,reviewDue})=>
          ({id,title,provider,place,schedule,cost,language,criteria,confidence,source,sourceUrl,checkedAt,availability,status,enrollment,match,matchLabel,matchReason,...(reviewDue ? {reviewDue:true} : {})}))};
    },
  });
  actions.register({
    name: "get_handoff_status",
    description: "Reads current locally stored SocialBridge demo handoff states and evidence. Copy each operation's state, attempts and retryDisposition fields. Its id is an identifier, not an idempotency key or status. Missing or unavailable records never prove an earlier submission was not sent. It does not change, retry or verify an operation.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    effect: "read", availability: "local-only",
    execute: (_args, context) => readHandoffStatus(context?.signal),
  });
}

function Icon({ name, size = 18 }: { name: string; size?: number }) { return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name] || iconPaths.sparkle} /></svg>; }
function safePreference(key: string, fallback: string) { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } }
function shortId(value: string) { return value ? value.slice(0, 8).toUpperCase() : "—"; }
function stateLabel(state: Operation["state"], t: (key: keyof (typeof messages)["en"]) => string) { return ({ awaiting_confirmation: t("awaiting"), in_progress: t("pending"), outcome_unknown: t("unknownState"), verifying: t("verification"), retryable: t("retryState"), succeeded: t("succeededState"), failed: t("failed") } as Record<string, string>)[state] || state; }

const ageOptions = ["Prefer not to say","18+","Under 18"];
const languageOptions = ["Any","English","Russian","Lithuanian"];
function profileLabel(value:string, language:Language) {
  const ru: Record<string,string> = {"Prefer not to say":"Возраст не указан","18+":"18+","Under 18":"До 18 лет",Any:"Любой язык",English:"Английский",Russian:"Русский",Lithuanian:"Литовский"};
  return language==="ru" ? ru[value] ?? value : value==="Any"?"Any language":value;
}

export default function App() {
  const [language, setLanguage] = useState<Language>("en");
  const t = (key: keyof (typeof messages)["en"]) => language === "en" ? messages.en[key] : (messages.ru[key as keyof typeof messages.ru] ?? messages.en[key]);
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [activeTab, setActiveTab] = useState<"discover" | "plan" | "activity" | "scout">("discover");
  const scoutLabel = "Scout";
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState(() => safePreference("socialbridge:city", "Vilnius"));
  const [age, setAge] = useState(() => safePreference("socialbridge:age", "Prefer not to say"));
  const [preferredLanguage, setPreferredLanguage] = useState(() => safePreference("socialbridge:language", "Any"));
  const [draft,setDraft] = useState({city,age,preferredLanguage});
  function editProfile(){setDraft({city,age,preferredLanguage});setShowPreferences(true)}
  const [saved,setSaved]=useState(()=>safePreference("socialbridge:plan","").split(",").filter(id=>initialOffers.some(x=>x.id===id)));
  const [planTemporary,setPlanTemporary]=useState(false);
  function toggleSaved(id:string){
    const next=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];
    setSaved(next);
    try { localStorage.setItem("socialbridge:plan",next.join(",")); setPlanTemporary(false); }
    catch { setPlanTemporary(true); setMessage(language==="ru"?"План доступен только в этой вкладке.":"Plan available in this tab only."); }
  }
  const [showPreferences, setShowPreferences] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [showBooking, setShowBooking] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState<Offer | null>(null);
  const [offers] = useState<Offer[]>(initialOffers);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [discoveryState, setDiscoveryState] = useState<"idle" | "loading" | "complete" | "partial">("idle");
  const [message, setMessage] = useState("");
  const [sourceReceipt,setSourceReceipt] = useState<SourceReceipt>();
  const freeOnly=useRef(false);
  const [freeActive,setFreeActive]=useState(false);
  const [runtimeOpen, setRuntimeOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(true);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [activeOperationId, setActiveOperationId] = useState("");
  const [activity, setActivity] = useState<{text:string;at:string}[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [suggestion,setSuggestion]=useState<DemoSession>();
  const [peerReview,setPeerReview]=useState<{target:DemoSession; check?:Operation}>();
  const currentSuggestion=useRef<DemoSession|undefined>(undefined);
  const [chatStarted, setChatStarted] = useState(false);
  const [unavailable, setUnavailable] = useState(true);
  const [replacementFor,setReplacementFor] = useState<Operation>();
  const [reviewed, setReviewed] = useState<Operation>();
  const bookingLock = useRef(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const ledger = useMemo(() => new OperationLedger(createIndexedDbStorage()), []);
  const activeOperation = operations.find((operation) => operation.id === activeOperationId) || operations[0];
  // Each lab scenario is a separate simulation. Keep its history across switches.
  function findDemoOperation(offer: Offer, scope = scenario) {
    return operations.find((operation) =>
      operation.serviceId === offer.id &&
      operation.provider === offer.provider &&
      (operation.metadata?.demoScenario ?? "normal") === scope &&
      operation.state !== "failed"
    );
  }
  const selectedOperation = reviewed;
  const unresolved = operations.find(op=>op.state==="outcome_unknown");
  function showOperation(id:string) {
    setActiveOperationId(id);
    setHandoffOpen(true);
    requestAnimationFrame(()=>{
      const heading=document.querySelector<HTMLButtonElement>(".operation-card .rail-heading");
      heading?.focus({preventScroll:true});
      heading?.scrollIntoView({block:"start"});
    });
  }
  const pendingDemo = findDemoOperation(simulationOffer)?.state === "outcome_unknown";
  const suggestedOperation=suggestion && operations.find(op=>op.serviceId===suggestion.serviceId || op.provider===suggestion.provider);

  useEffect(() => {
    let live = true;
    async function sync() {
      try {
        await navigator.locks.request(demoLock, async () => {
          checkLegacyJournal();
          await ledger.ready();
          await ledger.refresh();
          for (const op of ledger.all()) {
            if (["in_progress","verifying"].includes(op.state)) await ledger.recoverInterrupted(op.id);
            if (op.state === "retryable" && (!ledger.safeToRetry(op.id) || (op.proof?.kind !== "not_sent" && evidence(op).kind !== "absence"))) {
              await ledger.revokeRetry(op.id);
            }
          }
          if (live) { setOperations(ledger.all()); setUnavailable(false); }
        });
      } catch { if(live) { setOperations([]); setUnavailable(true); } }
    }
    void sync();
    window.addEventListener("focus",sync);
    return () => { live = false; window.removeEventListener("focus",sync); };
  }, [ledger]);

  useEffect(() => {
    const root = window as WindowWithBridge;
    root.socialBridgeDataset = { opportunities: offers, operations: operations.map(({ id, provider, serviceId, state, attempts, updatedAt, proof }) => ({ id, provider, serviceId, state, attempts, updatedAt, ...(proof ? { proof: { kind: proof.kind, evidence: proof.evidence, reference: proof.reference } } : {}) })), notice: catalogData.notice, updatedAt: catalogData.updatedAt };
  }, [offers, operations]);

  useEffect(() => { try { localStorage.setItem("socialbridge:city", city); localStorage.setItem("socialbridge:age", age); localStorage.setItem("socialbridge:language", preferredLanguage); } catch { /* Preferences stay in component state for this tab. */ } }, [city, age, preferredLanguage]);

  useEffect(() => {
    if (!peerReview && !showConsent && !showBooking && !showPreferences) return;
    const previous = document.activeElement;
    modalRef.current?.focus();
    return () => { if (previous instanceof HTMLElement) requestAnimationFrame(()=>previous.focus()); };
  }, [peerReview, showConsent, showBooking, showPreferences]);

  useEffect(() => {
    if (!runtimeOpen || chatStarted) return;
    let cancelled = false;
    void (async () => {
      try {
        const {installRuntimeGuard}=await import("./lib/runtime-guard");
        if(cancelled)return;
        const protectEngine = await installRuntimeGuard(localAI,()=>freeOnly.current);
        const runtimeUrl = `${window.location.origin}/runtime/index.js`;
        const { boot } = await import(/* @vite-ignore */ runtimeUrl) as { boot: (root: string, options: Record<string, unknown>) => Promise<{ engine: RuntimeEngine; trace:EventTarget; actions: BrowserActionRegistry }> };
        if (cancelled) return;
        const localOptions = localAI ? localSettings : {};
        const session = await boot("#agent-runtime-chat", { ...localOptions, originUrl: `${window.location.origin}/`, sandboxWorkerUrl: `${window.location.origin}/runtime/sandbox-worker.js` });
        protectEngine(session.engine);
        registerAgentActions(session.actions,setSourceReceipt);
        document.querySelector("#agent-runtime-chat #ns-newchat")?.addEventListener("click",()=>setSourceReceipt(undefined));
        session.trace.addEventListener("event",event=>{
          const e=(event as CustomEvent).detail;
          if(e.kind==="run" && e.phase==="start") setSourceReceipt(undefined);
          if(!localAI) return;
          if((e.kind==="run" && e.phase==="start") || (e.kind==="consent" && e.decision==="declined") || e.kind==="remote_call"){
            currentSuggestion.current=proposal(e);
            setSuggestion(currentSuggestion.current);
            setPeerReview(old=>old?.check ? old : undefined);
          }
        });
        if (!cancelled) setChatStarted(true);
      } catch (error) {
        console.error("Open Agentic Web runtime could not start", error);
        if (!cancelled) setMessage(language === "ru" ? "Runtime Open Agentic Web не загрузился. Каталог и OpenHandoff продолжают работать." : "The Open Agentic Web runtime did not load. The catalog and OpenHandoff remain available.");
      }
    })();
    return () => { cancelled = true; };
  }, [runtimeOpen, chatStarted, language]);

  const {results:filteredOffers,summary} = discover(offers,query,filter,city,language,{age,preferredLanguage});
  const scoutCount = activeTab==="discover" && query.trim() ? searchScout(query,"all",language,filter,city).length : 0;
  const [submitted,setSubmitted]=useState(false);
  const planOrigin = useRef<HTMLButtonElement | null>(null);
  function returnToDirectory() {
    setActiveTab("discover");
    const origin = planOrigin.current;
    planOrigin.current = null;
    requestAnimationFrame(() => {
      const target = origin?.isConnected ? origin : document.getElementById(query.trim() || submitted ? "results" : "search-input");
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:origin?.isConnected ? "center" : "start"});
    });
  }
  function showScout() {
    planOrigin.current = null;
    setActiveTab("scout");
    if(activeTab==="scout")document.getElementById("scout-title")?.focus();
  }
  const matchGroups = new Map<string, {label:string; count:number; id:string}>();
  if (query.trim()) for (const item of filteredOffers) {
    const separateIntake = item.enrollment==="UPCOMING" || item.enrollment==="CLOSED";
    const key = separateIntake ? item.enrollment : item.match;
    const group = matchGroups.get(key);
    if (group) group.count++;
    else matchGroups.set(key, {
      label: item.enrollment==="UPCOMING" ? (language==="ru"?"Скоро":"Upcoming")
        : item.enrollment==="CLOSED" ? (language==="ru"?"Набор закрыт":"Closed") : item.matchLabel,
      count:1, id:item.id
    });
  }
  const exactCount = filteredOffers.filter(item=>item.match==="exact" && item.enrollment!=="CLOSED").length;
  useEffect(()=>{ document.documentElement.lang=language; },[language]);
  const researchDate = new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(catalogData.updatedAt));

  const lookup = useRef<AbortController|null>(null);
  const [preview, setPreview] = useState<string[]>([]);
  async function readDestinations(signal: AbortSignal) {
    const read = async (path:string) => {
      const response = await fetch(path,{credentials:"omit",cache:"no-store",redirect:"error",signal});
      if(!response.ok) throw Error("Directory unavailable");
      return response.json();
    };
    const [links,manifest] = await Promise.all([read("/links.json"),read("/agent-manifest.json")]);
    const registry = links.networks.social_helper;
    const entries = ["language_partner","support_partner","backup_partner"].map(key => {
      const url = new URL(registry[key]);
      if (links.version!==1 || !permitsPeer(manifest,url.origin) ||
        url.username || url.password || url.search || url.hash || !/^\/[a-z0-9_-]+$/i.test(url.pathname) ||
        !(url.protocol==="https:" || (url.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname))))
        throw Error("Unapproved destination");
      return [key,url.href] as const;
    });
    if(new Set(entries.map(([,url])=>new URL(url).origin)).size!==entries.length) throw Error("Repeated destination");
    return entries;
  }
  async function checkPeers() {
    const controller = new AbortController();
    lookup.current = controller;
    setPeers([]);
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(9000)]);
    setShowConsent(false); setDiscoveryState("loading"); setLoading(true); setMessage("");
    try {
      const [{createRuntimeGuard},{fetchPeerArtifacts}]=await Promise.all([
        import("./lib/runtime-guard"),import("./lib/peer-network.mjs")
      ]);
      signal.throwIfAborted();
      const peerEntries = await readDestinations(signal);
      signal.throwIfAborted();
      if(peerEntries.some(([,url],i)=>url!==preview[i])){
        setPreview(peerEntries.map(([,url])=>url));
        setDiscoveryState("idle");
        setShowConsent(true);
        return;
      }
      const readPeer = createRuntimeGuard(directoryTransport, location.origin, peerEntries.map(([,value]) => {
        const url = new URL(value);
        return { origin: url.origin, name: url.pathname.slice(1) };
      }), false, async peer => {
        const current = await readDestinations(signal);
        if (!current.some(([,value]) => value === `${peer.origin}/${peer.name}`)) throw Error("Unapproved destination");
        signal.throwIfAborted();
      });
      const outcomes = await Promise.all(peerEntries.map(async ([key, networkUrl],index) => {
        const url = new URL(networkUrl);
        const networkName = url.pathname.split("/").filter(Boolean).at(-1) || "";
        try {
          if (scenario === "agent-offline" && key === "support_partner") throw new Error("Simulated partner outage");
          const peer = await fetchPeerArtifacts({ url: networkUrl, signal, allowlistedOrigins: [new URL(preview[index]).origin], fetchImpl: readPeer });
          addActivity(`Read fictional demo manifest and synthetic catalog from ${peer.origin}; credentials omitted. Results are excluded from the official-source directory.`);
          return { peer: { key, organization: peer.organization, origin: peer.origin, networkName: peer.networkName, state: "connected" as const } };
        } catch (error) {
          if(controller.signal.aborted) throw error;
          addActivity(`Demo site unavailable · ${url.origin}`);
          return { peer: { key, organization: key, origin: url.origin, networkName, state: "offline" as const } };
        }
      }));
      controller.signal.throwIfAborted();
      const found = outcomes.map((result) => result.peer);
      setPeers(found);
      const partial = found.some((peer) => peer.state === "offline");
      setDiscoveryState(partial ? "partial" : "complete");
      setMessage(partial ? t("partial") : `${t("connected")}: ${found.length} simulated independent sites. The official-source directory above is unchanged.`);
    } catch (error) {
      if(controller.signal.aborted){ setDiscoveryState("idle"); setPeers([]); return; }
      console.error(error);
      setDiscoveryState("partial"); setPeers((current) => current.map((peer) => peer.state === "pending" ? { ...peer, state: "offline" } : peer));
      setMessage(t("noNetwork"));
    } finally { setLoading(false); }
  }

  function runCatalogSearch() {
    addActivity(language==="ru" ? "Выполнен поиск по каталогу." : "Searched the public directory locally.");
    setSubmitted(true);
    requestAnimationFrame(() => {
      const heading = document.getElementById("results");
      heading?.focus({preventScroll:true});
      heading?.closest(".directory-layout")?.scrollIntoView({block:"start"});
    });
  }
  function startLookup() {
    lookup.current?.abort();
    const controller = new AbortController();
    lookup.current = controller;
    setPreview([]);
    setShowConsent(false);
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(6000)]);
    void readDestinations(signal).then(entries=>{
      if(!signal.aborted) { setPreview(entries.map(([,url])=>url)); setShowConsent(true); }
    }).catch(()=>{
      if(!controller.signal.aborted){ setShowConsent(false); setMessage(t("noNetwork")); }
    });
  }
  function draftPeerQuestion(network:string,fixture:string){
    draftQuestion("Please test the simulated partner network. Call "+network+" with request: Describe demo fixture "+fixture+" and its schedule. Return the fixture code and time. No booking. If declined, stop.");
  }
  function draftQuestion(text:string,free=false){
    const input=document.querySelector<HTMLInputElement>("#agent-runtime-chat #ns-input");
    if(!input || input.disabled) return;
    if(free){
      freeOnly.current=true;
      setFreeActive(true);
    }
    if(!input.value.trim()) {
      input.value=text;
      input.dispatchEvent(new Event("input",{bubbles:true}));
    }
    input.focus();
  }
  function draftAnalysis(kind:"scout"|"live"|"compare"){
    const ru=language==="ru";
    const topic=query.trim()?inferLiveTopic(query):"english";
    const terms=query.trim();
    if(kind==="live") return draftQuestion(ru
      ? `Найди свежие публикации через поиск по теме ${topic}. Приведи точное название, URL и время поиска. Объясни, что уточнить у организатора. Набор не подтверждён.`
      : `Use live publication search once for topic ${topic}. Quote the exact first title and URL, retrieval time and source status. Enrollment is unknown. Suggest a question for the provider. Distinguish an outage from no leads.`,true);
    if(kind==="scout") return draftQuestion(ru
      ? `Проверь в Scout по всем группам запрос «${terms||"карьера"}». Назови первый результат, дату checkedAt, ссылку на источник и статус набора. Отдели финансирование от доступности и предложи следующий шаг.`
      : `Search Scout once across all groups for "${terms||"career"}". Quote the first result's title, checkedAt and providerUrl or evidence URL. Explain the intake uncertainty and next step. Funding does not prove availability.`,true);
    const need=terms || (ru?"Бесплатная переподготовка без обязательной регистрации UZT":"Free professional retraining without mandatory UZT registration");
    draftQuestion(ru
      ? `Найди в каталоге по запросу «${need}». Сравни первые два варианта по стоимости, ограничениям и статусу набора. Для каждого сохрани match, status, checkedAt и полный sourceUrl. Объясни, что уточнить. Не определяй право участия. Ответь короткими абзацами без Markdown и таблиц.`
      : `Search the verified directory once with exact query "${need}". Compare the first two options by cost, constraints and intake. For each copy match, status, checkedAt and full sourceUrl verbatim. Explain what to verify without deciding eligibility. Use short plain text paragraphs only, no Markdown or tables.`,true);
  }
  function dismissLookup(){ lookup.current?.abort(); setShowConsent(false); }
  function openBooking(offer: Offer, source?: Operation) {
    const existing = findDemoOperation(offer, source ? "provider-offline" : scenario);
    setReplacementFor(source);
    setSelectedOffer(offer);
    if (existing && (existing.proof?.kind==="not_sent" || !["awaiting_confirmation", "retryable"].includes(existing.state))) {
      showOperation(existing.id); return;
    }
    setReviewed(existing); setActiveOperationId(existing?.id || ""); setShowBooking(true);
  }
  function addActivity(text: string) { setActivity((items) => [{text, at:new Date().toISOString()}, ...items].slice(0, 20)); }
  function refreshOperations() { setOperations(ledger.all()); }

  async function exclusive(action:()=>Promise<void>) {
    try {
      await navigator.locks.request(demoLock, async ()=>{
        await ledger.refresh();
        checkLegacyJournal();
        try { await action(); } finally { refreshOperations(); }
      });
    } catch { setOperations([]); setUnavailable(true); }
  }
  function confirmBooking(retryId = "") {
    if (bookingLock.current) return;
    bookingLock.current = true;
    setShowBooking(false);
    return exclusive(()=>sendBooking(retryId)).finally(()=>{ bookingLock.current=false; });
  }
  async function sendBooking(retryId:string) {
    if (!selectedOffer?.isSimulation) return;
    setLoading(true);
    try {
      if (selectedOffer.id === simulationAlternative.id) {
        const original = replacementFor && ledger.get(replacementFor.id);
        if (!original || scenario !== "provider-offline" || original.metadata?.demoScenario !== scenario ||
            original.provider !== simulationOffer.provider || original.serviceId !== simulationOffer.id ||
            original.proof?.kind !== "not_sent" || !ledger.safeToRetry(original.id) ||
            JSON.stringify(original) !== JSON.stringify(replacementFor)) {
          setActiveOperationId(original?.id ?? "");
          setMessage(t("noVerification"));
          return;
        }
      }
      let operation: Operation;
      const current = ledger.all().find(op=>op.provider===selectedOffer.provider && op.serviceId===selectedOffer.id &&
        (op.metadata?.demoScenario ?? "normal")===scenario && op.state!=="failed");
      if ((current && (current.request.preferredSession !== selectedOffer.schedule || current.request.city !== "Vilnius" ||
          current.idempotencyKey !== reviewed?.idempotencyKey)) ||
          current?.id!==reviewed?.id || current?.state!==reviewed?.state ||
          current?.events.length!==reviewed?.events.length || current?.attempts!==reviewed?.attempts) {
        setActiveOperationId(current?.id ?? "");
        setMessage(language==="ru" ? "Состояние изменилось. Проверьте операцию ещё раз." : "This operation changed. Review the latest status first.");
        return;
      }
      if (retryId && current) {
        operation = current;
        if (operation.state==="retryable" && evidence(operation).kind!=="absence") {
          await ledger.revokeRetry(current.id);
          setMessage(t("noVerification"));
          return;
        }
        if (operation.state === "retryable") await ledger.approveRetry(retryId);
        else if (operation.state === "awaiting_confirmation") await ledger.confirm(retryId);
        else throw new Error("This operation is not ready to continue.");
      } else {
        operation = await ledger.create({ idempotencyKey: "demo:"+selectedOffer.id+":"+scenario, provider: selectedOffer.provider, serviceId: selectedOffer.id, request: { preferredSession: selectedOffer.schedule, city: "Vilnius" }, metadata: { demoScenario: scenario, ...(replacementFor ? {replacementFor:replacementFor.id} : {}) } });
        await ledger.confirm(operation.id);
      }
      operation = await ledger.begin(operation.id, replacementFor); setActiveOperationId(operation.id);
      addActivity(`User approved a simulated registration request for ${language==="ru"?"Тестовая запись":selectedOffer.title}. Only the offer ID, session and idempotency key are in the request.`);
      const reference = `SB-${shortId(operation.id)}`;
      const failPreflight = scenario === "provider-offline" && selectedOffer.agent === "language_programs";
      if (failPreflight) {
        await ledger.markNotStarted(operation.id, stamp("not_sent", operation, "The simulated transport failed its preflight. No request bytes reached this provider."));
        setMessage(t("wait"));
      } else {
        const lost = operation.attempts === 1 && ["lost-before-commit","lost-after-commit","no-verifier"].includes(scenario);
        try {
          if (scenario !== "no-verifier") recordOutcome(operation, reference);
        } catch {
          await ledger.markUnknown(operation.id,"Cannot persist or validate the demo provider result.");
          setMessage(t("unknown"));
          return;
        }
        if (lost) await ledger.markUnknown(operation.id,"The simulated response was lost.");
        else await ledger.markSucceeded(operation.id,stamp("receipt",operation,"Matching simulation receipt.",reference));
        setMessage(lost ? t("unknown") : t("confirmed"));
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setLoading(false); }
  }

  function verifyOperation(operation:Operation) {
    if(isPeerOperation(operation)){
      const target=sessionFor(operation);
      if(!localAI || !target){ setMessage(t("noVerification")); return; }
      setPeerReview({target,check:operation});
      return;
    }
    return exclusive(()=>verifyLocked(operation));
  }

  // This is a human-only transition. Model tools remain read-only.
  async function approvePeer() {
    if(!localAI || !peerReview || bookingLock.current || unavailable) return;
    const {target,check}=peerReview;
    bookingLock.current=true;
    setPeerReview(undefined);
    setLoading(true);
    try {
      await exclusive(async()=>{
        const rows=ledger.all().filter(op=>op.serviceId===target.serviceId || op.provider===target.provider);
        const current=rows[0];
        const marker="socialbridge:peer-intent:"+target.serviceId;
        if(rows.length>1 || (current && sessionFor(current)!==target) || !(await allowed(target).catch(()=>false))){
          setMessage(t("noVerification")); return;
        }
        if(check){
          if(!current || current.id!==check.id || current.state!=="outcome_unknown" ||
             current.events.length!==check.events.length || current.idempotencyKey!==check.idempotencyKey){
            setMessage(t("noVerification")); return;
          }
          const verifying=await ledger.startVerification(current.id);
          try {
            const reference=await exchange(verifying,"check");
            await ledger.verifyPresent(current.id,stamp("receipt",verifying,"Independent demo site returned the exact receipt.",reference));
            setMessage(t("verifiedExisting"));
          } catch {
            await ledger.verificationUnavailable(current.id,"No valid receipt. Do not retry.");
            setMessage(t("noVerification"));
          }
          return;
        }
        if(currentSuggestion.current!==target) return;
        if(current && current.state!=="awaiting_confirmation"){
          setActiveOperationId(current.id); setHandoffOpen(true); return;
        }
        const previous=localStorage.getItem(marker);
        if(previous!==null && previous!==current?.id){setMessage(t("noVerification"));return;}
        const prepared=current ?? await ledger.create(intent(target));
        localStorage.setItem(marker,prepared.id);
        await ledger.confirm(prepared.id);
        const claimed=await ledger.begin(prepared.id);
        setActiveOperationId(claimed.id); setHandoffOpen(true);
        try {
          const reference=await exchange(claimed,"claim");
          await ledger.markSucceeded(claimed.id,stamp("receipt",claimed,"Independent demo site accepted the request.",reference));
          setMessage(t("confirmed"));
        } catch {
          await ledger.markUnknown(claimed.id,"No verified reply from the demo site.");
          setMessage(t("unknown"));
        }
      });
    } finally {setLoading(false); bookingLock.current=false;}
  }
  async function verifyLocked(operation: Operation) {
    setLoading(true); setMessage("");
    try {
      operation = await ledger.startVerification(operation.id); addActivity(`Checked ${operation.provider} using the original idempotency key.`);
      const record = evidence(operation);
      if (record.kind === "receipt") {
        await ledger.verifyPresent(operation.id, stamp("receipt", operation, "Original receipt verified for this request.", record.reference));
        setMessage(t("verifiedExisting"));
      } else if (record.kind === "absence") {
        await ledger.verifyAbsent(operation.id, stamp("absence", operation, "Demo provider explicitly reported absence for this attempt."));
        setMessage(t("absence"));
      } else {
        const reason = {
          unavailable: ["Receipt storage is unavailable.", "Нет доступа к хранилищу квитанций."],
          damaged: ["The receipt data is damaged.", "Данные квитанций повреждены."],
          missing: ["No explicit provider response.", "Нет явного ответа поставщика."],
          mismatch: ["Receipt details do not match this attempt.", "Квитанция не соответствует попытке."],
          unsupported: ["This provider cannot verify requests.", "Поставщик не поддерживает проверку."],
        }[record.kind];
        await ledger.verificationUnavailable(operation.id,reason[0]);
        setMessage(reason[language==="ru"?1:0]+" "+t("unknown"));
      }
      refreshOperations();
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setLoading(false); }
  }

  async function retryOperation(operation: Operation) {
    const originalScenario = operation.metadata?.demoScenario ?? "normal";
    if (typeof originalScenario !== "string" || !Object.hasOwn(scenarioLabels, originalScenario)) return;
    setScenario(originalScenario as Scenario);
    const same = operation.serviceId === simulationOffer.id ? simulationOffer : operation.serviceId === simulationAlternative.id ? simulationAlternative : undefined;
    if (operation.proof?.kind === "not_sent") {
      if (operation.serviceId === simulationOffer.id && originalScenario === "provider-offline") openBooking(simulationAlternative, operation);
      return;
    }
    if (!same) return;
    setReplacementFor(undefined); setReviewed(operation); setSelectedOffer(same); setActiveOperationId(operation.id); setShowBooking(true);
  }

  function copyOperationId(operation: Operation) { void navigator.clipboard?.writeText(operation.id).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }); }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">{language==="ru"?"К содержанию":"Skip to content"}</a>
      <header className="masthead">
        <a className="brand" href="#main" onClick={()=>{planOrigin.current=null;setActiveTab("discover")}}><img src="/bridge-mark.svg" width="38" height="38" alt=""/>SocialBridge</a>
        <nav className="side-nav" aria-label={language==="ru"?"Разделы":"Sections"}>
          <button className={activeTab === "discover" ? "active" : ""} aria-current={activeTab==="discover"?"page":undefined} onClick={returnToDirectory}><span className="nav-icon"><Icon name="sparkle"/></span>{t("navDiscover")}</button>
          <button className={activeTab === "plan" ? "active" : ""} aria-current={activeTab==="plan"?"page":undefined} onClick={() => setActiveTab("plan")}><span className="nav-icon"><Icon name="book"/></span>{t("navPlan")}<span className="nav-count">{saved.length}</span></button>
          <button className={activeTab === "activity" ? "active" : ""} aria-current={activeTab==="activity"?"page":undefined} onClick={() => setActiveTab("activity")}><span className="nav-icon"><Icon name="clock"/></span>{t("navActivity")}</button>
          <button className={activeTab === "scout" ? "active" : ""} aria-current={activeTab === "scout" ? "page" : undefined} onClick={showScout}><span className="nav-icon"><Icon name="globe"/></span>{scoutLabel}</button>
        </nav>
        <div className="topbar-actions"><button className="language-switch" onClick={() => setLanguage(language === "en" ? "ru" : "en")} title={language==="en"?"Switch language":"Сменить язык"}>{language === "en" ? "EN · RU" : "RU · EN"}</button><button className="profile-button" title={t("profile")} onClick={editProfile}><span className="avatar small" aria-hidden="true"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span><span className="profile-label">{t("profile")}</span></button></div>
      </header>
      <div className="main-column" data-tab={activeTab}>
        <main id="main" className="content">
          {activeTab==="discover" ? <>
            {unresolved && <button className="resume-demo" onClick={()=>showOperation(unresolved.id)}>
              {language==="ru"?"Исход симуляции неизвестен · Открыть операцию":"Simulation outcome unknown · Review operation"} {shortId(unresolved.id)} →
            </button>}
            <section className="hero-row">
              <div className="hero-copy">
                <span className="eyebrow"><Icon name="pin" size={16}/> {t("introPill")}</span>
                <h1>{language==="ru"?<>Учёба и поддержка<br/><em>в Вильнюсе</em></>:<>Learning and support<br/><em>in Vilnius</em></>}</h1>
                <p>{language==="ru"?"Опишите, что вам нужно. Сравните курсы, помощь и волонтёрство по данным организаций.":"Tell us what you need. Compare courses, local services and volunteering using official sources."}</p>
                <section className="search-card" aria-label={t("search")}><div className="search-avatar"><Icon name="sparkle" size={18}/></div><div className="search-main"><label htmlFor="search-input">{t("search")}</label><div className="search-input-row"><svg className="magnify" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="search-input" maxLength={300} value={query} onChange={(event) => {setSubmitted(false);setQuery(event.target.value)}} onKeyDown={(event) => { if (event.key === "Enter") runCatalogSearch(); }} placeholder={language==="ru"?"Что вы ищете?":"What do you need?"} /><button className="search-submit" onClick={runCatalogSearch}><span>{language==="ru"?"Найти":"Search"}</span><Icon name="arrow" size={16}/></button></div><div className="query-examples"><strong>{language==="ru"?"Например":"Try"}</strong>
                  {(language==="ru" ? ["Бесплатный английский","Компьютерные курсы","Волонтёрство"] : ["Free English courses","Digital skills","Volunteering"]).map(example =>
                    <button key={example} onClick={()=>{setQuery(example);runCatalogSearch();}}>{example}</button>)}
                </div></div></section>
              </div>
              <div className="city-art" aria-hidden="true"/>
            </section>
            <div className="tool-strip">
              <div className="search-chips"><strong>{language==="ru"?"Предпочтения":"Preferences"}</strong><span><Icon name="pin" size={13}/>{city}</span><span><Icon name="globe" size={13}/>{profileLabel(preferredLanguage,language)}</span><span><Icon name="shield" size={13}/>{profileLabel(age,language)}</span><button onClick={editProfile}>{t("edit")}</button></div>
              <div className="discover-links">
            <details><summary>{language==="ru"?"Как это работает":"How it works"}</summary>
              <p>{language==="ru"?"Поиск по каталогу работает на устройстве. Статус совпадения отражает опубликованные условия, а не решение о приёме. Проверьте набор по ссылке. В разделе «Мой план» можно сохранить снимок каталога для сравнения.":"Search runs locally against a dated directory. Match labels describe published conditions. Check intake with the provider. In My plan, save a directory snapshot to compare future updates."}</p>
            </details>
            <a href="#assistant" onClick={()=>setRuntimeOpen(true)}>{language==="ru"?"Чат с агентом":"Agent chat"} ↘</a>
            <a href="#demo">{language==="ru"?"Симуляция записи":"Simulated handoff"} ↘</a>
            <a href="#live-search-title">{language==="ru"?"Свежие публикации":"Live publications"} ↘</a>
          </div>
            </div>
          </> : activeTab!=="scout" && <h1 className="page-title" tabIndex={-1}>{activeTab==="plan"?t("navPlan"):t("navActivity")}</h1>}
          <div className="work-grid">
            <section className="primary-work">
              <div hidden={activeTab !== "discover"}>
                {query.trim() && <SemanticSearch key={JSON.stringify([query,filter,city,language])}
                  query={query.trim()} filter={filter} city={city} language={language}/>}
                <div className="directory-layout">
                  <div className="directory-controls">
                    <div className="section-heading"><div><div className="section-kicker">{t("newUpdate")} · {researchDate}</div><h2 id="results" tabIndex={-1}>{language==="ru"?"Возможности":"Explore opportunities"} {!query.trim() && <span className="result-total">{filteredOffers.length}</span>}</h2>{!query.trim() && <p>{t("matchedHint")}</p>}</div>
                      {(!!query || filter!=="all") && <button className="outline-button" onClick={()=>{setFilter("all");setQuery("");setSubmitted(false);document.getElementById("search-input")?.focus();}}>{language==="ru"?"Сбросить":"Reset"}</button>}</div>
                    {message && <div className={`inline-message ${discoveryState === "partial" ? "warning" : ""}`} role="status">{message}</div>}
                    <div className="filter-tabs" role="group" aria-label={language==="ru"?"Категории":"Filter opportunities"}>{[["all", t("all")], ["course", t("course")], ["support", t("support")], ["volunteer", t("volunteer")]].map(([key, label]) => <button key={key} aria-pressed={filter===key} className={filter === key ? "selected" : ""} onClick={() => setFilter(key)}>{label}</button>)}</div>
                    <div role="status" className="search-summary">{(query || filter!=="all" || submitted) && summary}</div>
                    {matchGroups.size>1 && <nav className="match-index" aria-label={language==="ru"?"Перейти к вариантам":"Jump to results"}>
                      {Array.from(matchGroups.values(), group=>
                        <a key={group.id} href={"#offer-"+group.id}>{group.label} · {group.count}</a>)}
                    </nav>}
                    {scoutCount>0 && <button className="outline-button scout-jump" onClick={showScout}>
                      {language==="ru"?"Scout · От проекта к услуге":"Scout · From project to service"} ({scoutCount}) →
                    </button>}
                    {query.trim() && <div className="query-context"><a href="#search-input">{language==="ru"?"Изменить запрос":"Edit search"} · “{query}”</a><span>{language==="ru"?"Другие варианты":"Other options"} · {filteredOffers.length-exactCount}</span></div>}
                  </div>
                  <div className="opportunity-list">
                    {!filteredOffers.length && <div className="empty-card">
                      <h3>{language==="ru"?"Попробуйте другой запрос":"Try another search"}</h3>
                      <p>{language==="ru"?"Оставьте тему и самое важное условие. Проверьте город и категорию.":"Keep the topic and your most important requirement. Check the city and category."}</p>
                      <button className="outline-button" onClick={()=>document.getElementById("search-input")?.focus()}>
                        {language==="ru"?"Уточнить запрос":"Refine search"}
                      </button>
                    </div>}
                    {filteredOffers.map((offer,index)=>
                      <OpportunityCard key={offer.id} language={language} hasQuery={!!query.trim()}
                        offer={offer} index={index} saved={saved.includes(offer.id)} t={t}
                        toggle={()=>toggleSaved(offer.id)} openPlan={origin=>{
                          planOrigin.current=origin;
                          setActiveTab("plan");
                          requestAnimationFrame(()=>document.querySelector<HTMLElement>(".page-title")?.focus());
                        }}/>
                    )}
                  </div>
                </div>
                {filteredOffers.length>2 && <a className="return-search" href="#search-input">{language==="ru"?"↑ Изменить запрос":"↑ Edit search"}</a>}
                <LiveSearchPanel language={language} query={query}/>
                <section className="scout-entry page-card"><h2>SocialBridge Scout</h2><p>{language === "ru" ? "Будущие программы, закупки и услуги с проверенными источниками." : "Explore upcoming programmes, procurement and published service evidence."}</p><button className="outline-button" onClick={showScout}>{language === "ru" ? "Открыть разведку" : "Explore Scout"} →</button></section>


                <section id="assistant" tabIndex={-1} className="agent-runtime-card"><div className="runtime-intro"><span className="runtime-mark"><Icon name="globe" size={19}/></span><div><span className="section-kicker">{t("chatLead")}</span><h2>{t("runtime")}</h2><p>{localAI ? (language==="ru" ? localSettings.model+" работает на вашем компьютере. Спросите о программах и проверьте ответ по ссылке." : localSettings.model+" runs on this computer. Ask about a programme and verify the answer at its source.") : t("chatDesc")}</p></div><button className="runtime-toggle" aria-expanded={runtimeOpen} onClick={() => setRuntimeOpen(!runtimeOpen)}>{runtimeOpen ? t("close") : t("chatExpand")} <span>{runtimeOpen ? "−" : "+"}</span></button></div><div hidden={!runtimeOpen}><div className="runtime-panel"><div className="runtime-privacy"><Icon name="shield" size={16}/><span>{localAI ? (language==="ru" ? "Локальный режим. Ключ не нужен. Не вводите личные данные. Поиск публикаций передаёт только тему." : "Local mode. No key needed. Omit personal data. Publication searches send only the topic.") : t("runtimeConsent")}</span></div>{localAI && chatStarted && <div className="model-sources">
                  <strong>{language==="ru"?"Тест партнёра · черновик на английском":"Partner test · draft a question"}</strong>
                  <span>{language==="ru"?"Сначала запрос расписания. Тестовая запись требует отдельного согласия.":"Ask for a schedule first. Each demo booking needs separate approval."}</span>
                  <button className="outline-button" onClick={()=>draftPeerQuestion("language_programs","NS-ENG-01")}>Northstar · {language==="ru"?"потеря ответа":"lost reply"}</button>
                  <button className="outline-button" onClick={()=>draftPeerQuestion("backup_courses","OR-ENG-01")}>Open Routes · {language==="ru"?"ответ сразу":"immediate reply"}</button>
                </div>}{!localAI && chatStarted && <div className="model-sources">
                  <strong>{language==="ru"?"Попробуйте поиск с агентом":"Try an agent search"}</strong>
                  <span>{language==="ru"?"В AI model settings выберите провайдера. Для бесплатного запроса с ключом OpenRouter укажите openrouter/free в поле Model. Настройки сохраняются в браузере.":"Choose a provider in AI model settings. For free inference with an OpenRouter key, set Model to openrouter/free. This browser saves your setup."}</span>
                  <button className="outline-button" onClick={()=>draftQuestion(language==="ru"
                    ? "Найди в каталоге материалы British Council для изучения английского в Вильнюсе. Укажи точную ссылку и дату проверки checkedAt."
                    : "Find British Council English resources in the verified directory for Vilnius. Include the exact official source URL and checkedAt date from the directory in your answer.")}>
                    {language==="ru"?"Вставить пример запроса":"Insert sample question"}
                  </button>
                  <strong>{language==="ru"?"Анализ через OpenRouter Free":"Analyze with OpenRouter Free"}</strong>
                  <span>{language==="ru"?"Вставьте вопрос по текущему поиску или примеру. Проверьте текст перед отправкой. Чтобы сменить вопрос, очистите поле.":"Draft a question from your search or an example. Check the text before sending. Clear the input to change drafts."}</span>
                  <div>
                    <button className="outline-button" data-draft="scout" onClick={()=>draftAnalysis("scout")}>{language==="ru"?"Проверить в Scout":"Check Scout"}</button>
                    <button className="outline-button" data-draft="live" onClick={()=>draftAnalysis("live")}>{language==="ru"?"Свежие публикации":"Find recent publications"}</button>
                    <button className="outline-button" data-draft="compare" onClick={()=>draftAnalysis("compare")}>{language==="ru"?"Сравнить варианты":"Compare options"}</button>
                  </div>
                  {freeActive && <span role="status">{language==="ru"?"До перезагрузки разрешена только модель openrouter/free.":"Only openrouter/free is allowed until reload."}</span>}
                </div>}{chatStarted && <AgentActivity language={language} />}<div id="agent-runtime-chat" className="runtime-mount" aria-live="polite" />{sourceReceipt && <section className="model-sources" aria-live="polite">
                  <strong>{sourceReceipt.tool==="Live"?(language==="ru"?"Публикации · набор не подтверждён":"Publication leads · enrollment unknown"):
                    sourceReceipt.tool==="Scout"?"Scout":language==="ru"?"Каталог":"Directory"} ({sourceReceipt.rows.length})</strong>
                  {!!sourceReceipt.unavailable && <span>{language==="ru"?"Недоступных источников":"Unavailable sources"} · {sourceReceipt.unavailable}</span>}
                  {sourceReceipt.rows.slice(0,3).map(row=><div key={row.url+row.title}>
                    <a href={row.url} target="_blank" rel="noreferrer">{row.title} ↗</a>
                    {row.id && sourceReceipt.tool==="Directory" && <OptionalPanel language={language}><AnswerCheck key={row.id+language} id={row.id} url={row.url} ru={language==="ru"}/></OptionalPanel>}
                    <div>{sourceReceipt.tool==="Live"?(language==="ru"?"Найдено":"Retrieved"):(language==="ru"?"Проверено":"Checked")} {row.checkedAt}
                      {row.reviewBy && <> · {language==="ru"?"Перепроверить до":"Review by"} {row.reviewBy}</>}
                    </div>
                  </div>)}
                </section>}{localAI && suggestion && <section className="model-sources peer-proposal">
                  <strong>{t("simulation")} · {suggestion.provider} · {suggestion.serviceId} · {suggestion.session}</strong>
                  {suggestedOperation && suggestedOperation.state!=="awaiting_confirmation"
                    ? <button className="outline-button" onClick={()=>showOperation(suggestedOperation.id)}>{t("bookingBlocked")}</button>
                    : <button className="outline-button" disabled={loading||unavailable} onClick={()=>setPeerReview({target:suggestion})}>{language==="ru"?"Рассмотреть тестовую запись":"Review partner handoff"}</button>}
                </section>}{!localAI && !chatStarted && <div className="runtime-key-note"><Icon name="key" size={16}/>{t("noChatKey")}</div>}</div></div></section>
              </div>

              {activeTab === "scout" && <OptionalPanel language={language}><ScoutPanel language={language} query={query} filter={filter} city={city}
                directoryIds={filteredOffers.map(item=>item.id)}
                onQuery={text=>{setQuery(text);setSubmitted(false)}} onReset={()=>setFilter("all")}
                onDirectory={id=>{
                setActiveTab("discover");
                runCatalogSearch();
                requestAnimationFrame(()=>{
                  const target=id && Array.from(document.querySelectorAll<HTMLElement>(".opportunity-card")).find(el=>el.dataset.id===id);
                  if (target) {target.tabIndex=-1;target.focus();target.scrollIntoView({block:"center"});}
                  else document.getElementById("results")?.focus();
                });
              }}/></OptionalPanel>}
              {activeTab === "plan" && <section className="page-card"><div className="section-heading"><div><div className="section-kicker">SOCIALBRIDGE</div><h2>{t("planOne")}</h2><p>{t("planCopy")}</p></div><Icon name="book" size={22}/></div>{!saved.length && <div className="empty-card"><p>{t("planEmpty")}</p><button className="outline-button" onClick={returnToDirectory}>{t("navDiscover")}</button></div>}
              {planTemporary && <p role="status">{language==="ru"?"Изменения плана видны только в этой вкладке.":"Plan changes are available in this tab only."}</p>}
              {offers.filter(x=>saved.includes(x.id)).map(x=>localizeOffer(x,language)).map(x=>
                <div className="plan-step" key={x.id}><div><a href={x.sourceUrl} target="_blank" rel="noreferrer">{x.title}<Icon name="external" size={14}/></a>
                <small>{x.provider} · {t("checked")} {x.checkedAt}{freshness(x).reason && (language==="ru"?" · Пора перепроверить":" · Review due")}</small>
                <p>{x.cost}</p><p>{x.availability}</p>
                <ProviderQuestions offer={x} ru={language==="ru"}/>
                {x.facets.registrationRoute==="provider-account" && x.facets.uztStatus==="unknown" && <p>{language==="ru"?"Требования к регистрации в службе занятости (UŽT) не указаны. Уточните их у организатора.":"Employment service (UŽT) registration requirements are unspecified. Check with the provider."}</p>}
                <details><summary>{t("criteria")}</summary><ul>{x.criteria.map(item=><li key={item}>{item}</li>)}</ul></details><button className="text-button" onClick={()=>toggleSaved(x.id)}>{t("removeOffer")}</button></div></div>)}
              {saved.length>0 && <button className="outline-button back-directory" onClick={returnToDirectory}>{language==="ru"?"Вернуться к поиску":"Back to search"}</button>}
              <OptionalPanel language={language}><Radar offers={offers} language={language}/></OptionalPanel>
              {operations.length>0 && <h3>{t("operationHistory")} · {t("simulation")}</h3>}
              {operations.map(op=><button key={op.id} className="outline-button" onClick={()=>showOperation(op.id)}>{shortId(op.id)} · {stateLabel(op.state,t)}</button>)}</section>}

              {activeTab === "activity" && <section className="page-card"><div className="section-heading"><div><div className="section-kicker">{language==="ru"?"Журнал":"Audit trail"}</div><h2>{t("eventLog")}</h2><p>{language==="ru"?"Согласия и события операций хранятся в этом браузере.":"Consent and operation events are stored locally in this browser."}</p></div><Icon name="clock" size={22}/></div><div className="activity-list">{activity.map((item, index) => <div className="activity-item" key={`${item.at}-${index}`}><span className="activity-dot"/><div>{item.text}<small>{new Date(item.at).toLocaleString(language === "ru" ? "ru-RU" : "en-GB")}</small></div></div>)}{operations.flatMap((operation) => operation.events.map((event) => <div className="activity-item" key={`${operation.id}-${event.at}-${event.type}`}><span className="activity-dot"/><div><strong>{event.type.replaceAll("_", " ")}</strong> · {event.detail}<small>{event.at} · {shortId(operation.id)}</small></div></div>))}{!activity.length && !operations.length && <div className="empty-card"><p>{t("noOperations")}</p></div>}</div></section>}
            </section>

            <aside className="insight-rail" aria-label={language==="ru"?"Агенты и статус операции":"Agent and operation status"}>


              <section className="rail-card agent-card"><div className="rail-heading"><div><span className="section-kicker">OPEN AGENTIC WEB</span><h3>{t("agentNetwork")}</h3></div><span className="network-live simulated-network"><i/> {t("simulation")}</span></div><p className="rail-body">{t("agentNetworkDesc")}</p><div className="agent-map" role="group" aria-label="SocialBridge connected to three simulated independent organization agents"><div className="map-lines"><span/><span/><span/></div><div className="agent-node main-node"><span className="node-symbol"><Icon name="bridge" size={17}/></span><b>SocialBridge</b><small>Coordinator</small></div><div className="agent-node peer-node peer-one"><span className="node-symbol"><Icon name="book" size={15}/></span><b>Northstar</b><small>{t("course")}</small></div><div className="agent-node peer-node peer-two"><span className="node-symbol"><Icon name="heart" size={15}/></span><b>Welcome Desk</b><small>{t("support")}</small></div><div className="agent-node peer-node peer-three"><span className="node-symbol"><Icon name="sparkle" size={15}/></span><b>Open Routes</b><small>{t("course")}</small></div></div><div className="agent-status-list">{["Northstar Language Cooperative", "Welcome Desk Vilnius", "Open Routes Learning Circle"].map((name, index) => { const peer = peers[index]; const state = peer?.state || "pending"; return <div key={name}><span className={`status-dot ${state}`}/><span>{name}<small>{state === "connected" ? t("ready") : state === "offline" ? t("sourceUnavailable") : t("local")}</small></span><span className="site-origin">{peer?.origin || `SITE 0${index + 1}`}</span></div>; })}</div><button className="rail-cta" onClick={startLookup} disabled={loading}><span><Icon name="globe" size={15}/>{loading ? t("loading") : t("connect")}</span><Icon name="arrow" size={15}/></button>{discoveryState==="loading" && <button className="outline-button" onClick={()=>lookup.current?.abort()}>{t("cancel")}</button>}<div className="rail-disclaimer"><Icon name="shield" size={14}/><span>{t("simulationNotice")}</span></div></section>

              <section className="rail-card operation-card"><button className="rail-heading expandable" aria-expanded={handoffOpen} onClick={() => setHandoffOpen(!handoffOpen)}><div><span className="section-kicker">OPEN SOURCE · REUSABLE</span><h3>{t("verifyTitle")}</h3></div><span className="toggle-caret">{handoffOpen ? "−" : "+"}</span></button>{handoffOpen && <><p className="rail-body">{t("verifyHint")}</p><div className="state-track"><span className="state-node done">1</span><span className="state-link done"/><span className={`state-node ${activeOperation?.state === "in_progress" ? "current" : activeOperation ? "done" : ""}`}>2</span><span className={`state-link ${activeOperation?.state === "outcome_unknown" || activeOperation?.state === "verifying" ? "warning-link" : ""}`}/><span className={`state-node ${activeOperation?.state === "outcome_unknown" || activeOperation?.state === "verifying" ? "warning-node" : activeOperation?.state === "succeeded" ? "done" : ""}`}>3</span><span className="state-link"/><span className={`state-node ${activeOperation?.state === "succeeded" ? "done" : ""}`}>4</span></div><div className="state-caption"><span>{t("started")}</span><span>{t("awaiting")}</span><span>{t("unknownState")}</span><span>{t("succeededState")}</span></div>{activeOperation ? <OperationRow operation={activeOperation} t={t} onVerify={verifyOperation} onRetry={retryOperation} onCopy={copyOperationId} copied={copied} busy={loading || unavailable}/> : <div className="no-operation"><span className="empty-state-dot"/><span>{t("noOperations")}</span></div>}<div className="module-note"><strong>{t("openHandoff")}</strong><p>{t("howItWorks")}</p><code>packages/openhandoff/</code></div></>}</section>

              <section id="demo" tabIndex={-1} className="rail-card scenario-card"><div className="rail-heading"><div><span className="section-kicker">RELIABILITY LAB</span><h3>{t("walkthrough")}</h3></div><span className="scenario-glyph"><Icon name="sparkle" size={15}/></span></div><p className="rail-body">{t("walkthroughHint")}</p><label htmlFor="scenario-select" className="visually-hidden">{t("walkthrough")}</label><select id="scenario-select" value={scenario} disabled={loading} onChange={(event) => setScenario(event.target.value as Scenario)}>{(Object.keys(scenarioLabels) as Scenario[]).map((key) => <option key={key} value={key}>{t(scenarioLabels[key])}</option>)}</select><div className="scenario-privacy"><span className="privacy-dot"/>{t("simulation")}{unavailable && <strong role="alert"> · {language==="ru"?"Проверьте хранилище и старый журнал":"Storage unavailable or legacy journal needs review"}</strong>}</div><button className="rail-cta" onClick={() => scenario==="agent-offline"?startLookup():openBooking(simulationOffer)} disabled={loading || unavailable}><span><Icon name="shield" size={15}/>{scenario==="agent-offline"?t("connect"):pendingDemo?(language==="ru"?"К исходной записи":"View original request"):t("testHandoff")}</span><Icon name="arrow" size={15}/></button></section>
            </aside>
          </div>

          <div className="privacy-line"><Icon name="shield"/> {t("secureText")} {t("noPii")}</div><footer className="footer"><span>{t("footer")}</span><div><a href="/agent-manifest.json">Agent manifest</a><a href="/social_helper.network.json">Social Helper network</a><a href="/openhandoff_demo.network.json">OpenHandoff network</a></div></footer>
        </main>
      </div>

      {showConsent && <Modal title={t("consentTitle")} onClose={dismissLookup} innerRef={modalRef}><div className="modal-icon peer-icon"><Icon name="globe" size={23}/></div><p>{t("consentText")}</p><div className="consent-origins" aria-live="polite">{preview.length ? preview.map(url=><span style={{overflowWrap:"anywhere"}} key={url}>{url}</span>) : t("pending")}</div><div className="modal-actions"><button className="text-button" onClick={dismissLookup}>{t("cancel")}</button><button className="primary-button" disabled={!preview.length} onClick={() => void checkPeers()}>{t("consentAllow")} <Icon name="arrow" size={15}/></button></div></Modal>}
      {peerReview && <Modal title={peerReview.check?t("verification"):t("bookingTitle")} onClose={()=>setPeerReview(undefined)} innerRef={modalRef}>
        <div className="booking-summary"><span className="simulation-tag">{t("simulation")}</span>
          <h3>{peerReview.target.provider} · {peerReview.target.serviceId} · {peerReview.target.session}</h3>
          <p>{peerReview.target.origin}/demo/{peerReview.check?"check":"claim"}</p>
        </div>
        <p className="modal-copy">{language==="ru"?"Передаются только код занятия, время и два случайных идентификатора операции. Диалог и профиль остаются в браузере.":"Only the fixture code, session time and two random operation identifiers go to the demo site. No chat or profile is sent."}</p>
        <p className="modal-copy">{peerReview.check?(language==="ru"?"Только сверка квитанции. Повторной записи не будет.":"Receipt lookup only. No new booking."):peerReview.target.serviceId==="NS-ENG-01"?(language==="ru"?"Northstar примет тестовую запись и оборвёт ответ. Затем проверьте квитанцию.":"Northstar will accept the demo booking and drop the reply. Check the receipt afterwards."):(language==="ru"?"Создать тестовую запись в Open Routes?":"Create a simulated booking at Open Routes?")}</p>
        <div className="modal-actions"><button className="text-button" onClick={()=>setPeerReview(undefined)}>{t("cancel")}</button>
          <button className="primary-button peer-confirm" disabled={unavailable||loading} onClick={()=>void approvePeer()}>{peerReview.check?(language==="ru"?"Запросить квитанцию":"Request receipt"):t("bookingConfirm")}</button></div>
      </Modal>}
      {showBooking && selectedOffer && <Modal title={t("bookingTitle")} onClose={() => setShowBooking(false)} innerRef={modalRef}><div className="modal-icon booking-icon"><Icon name="book" size={23}/></div><div className="booking-summary"><span className="simulation-tag">{t("simulation")}</span><h3>{language==="ru" && selectedOffer.id===simulationOffer.id ? "Тестовая запись" : selectedOffer.title}</h3><p>{selectedOffer.provider}</p><div><span><Icon name="pin" size={14}/>{language==="ru"?"Демосреда":selectedOffer.place}</span><span><Icon name="clock" size={14}/>{language==="ru"?"Тестовый сеанс":selectedOffer.schedule}</span></div></div><p className="modal-copy"><strong>{t(scenarioLabels[scenario])}</strong></p><p className="modal-copy">{t("bookingText")}</p><div className="modal-security"><Icon name="shield" size={16}/><span>{t("noPii")}</span></div><div className="modal-actions"><button className="text-button" onClick={() => setShowBooking(false)}>{t("bookingCancel")}</button><button className="primary-button" disabled={loading || (!!selectedOperation && !["retryable", "awaiting_confirmation"].includes(selectedOperation.state))} onClick={() => void confirmBooking(selectedOperation?.state === "retryable" || selectedOperation?.state === "awaiting_confirmation" ? selectedOperation.id : "")}>{selectedOperation?.state === "retryable" ? t("retryConsent") : selectedOperation?.state === "awaiting_confirmation" ? t("continueBooking") : t("bookingConfirm")} <Icon name="check" size={15}/></button></div></Modal>}
      {showPreferences && <Modal title={t("preferences")} onClose={() => setShowPreferences(false)} innerRef={modalRef}><div className="preference-form"><label>{t("city")}<input value={draft.city} onChange={(event)=>setDraft({...draft,city:event.target.value})} maxLength={60}/></label><label>{t("age")}<select value={draft.age} onChange={(event)=>setDraft({...draft,age:event.target.value})}>{ageOptions.map(value=><option value={value} key={value}>{profileLabel(value,language)}</option>)}</select></label><label>{t("language")}<select value={draft.preferredLanguage} onChange={(event)=>setDraft({...draft,preferredLanguage:event.target.value})}>{languageOptions.map(value=><option value={value} key={value}>{profileLabel(value,language)}</option>)}</select></label><p>{t("profileNote")}</p></div><div className="modal-actions"><button className="primary-button full" onClick={() => {setCity(draft.city.trim()||"Vilnius");setAge(draft.age);setPreferredLanguage(draft.preferredLanguage);setShowPreferences(false)}}>{t("save")}</button></div></Modal>}
    </div>
  );
}

const ruFit = {MATCH:"Совпадает", POSSIBLE:"Возможно", UNKNOWN:"Мало данных", CONDITION_CONFLICT:"Есть ограничение"};
const ruIntake = {OPEN:"Открыт", UPCOMING:"Ожидается", WAITLIST:"Лист ожидания", CLOSED:"Закрыт", UNKNOWN:"Не подтверждён", ONGOING:"Постоянно"};

function ProviderQuestions({offer,ru}:{offer:Offer;ru:boolean}){
  const f=offer.facets;
  const accessQuestion=f.registrationRoute==="provider-account"
    ? (ru?"Как подтвердить учётную запись и начать занятия?":"How do I verify my account and start learning?")
    : f.registrationRoute==="public-access"
    ? (ru?"Какие материалы доступны без учётной записи?":"Which materials can I use without an account?")
    : f.registrationRoute==="appointment"
    ? (ru?"Как записаться на ближайшую консультацию?":"How can I book the next available appointment?")
    : f.topic==="support"
    ? (ru?"Куда обратиться и какие документы понадобятся?":"Who should I contact and which documents do I need?")
    : (ru?"Когда можно присоединиться и как подать заявку?":"When can I join and how can I apply?");
  return <details>
    <summary>{ru?"Что уточнить у организатора":"Questions for the provider"}</summary>
    <ul>
      <li>{accessQuestion}</li>
      <li>{f.freePublished
        ? (ru?"Что входит в бесплатный доступ и за что нужно доплатить?":"What is included for free and what costs extra?")
        : (ru?"Какова полная стоимость и есть ли льготы?":"What is the total cost and are discounts available?")}</li>
      {f.deliveryScope!=="confirmed" && <li>{ru?"На каких языках доступна услуга?":"Which languages are available?"}</li>}
    </ul>
  </details>;
}

function OpportunityCard({ offer, index, t, saved, toggle, language, hasQuery, openPlan }: { openPlan:(origin:HTMLButtonElement)=>void; hasQuery:boolean; language: Language; saved:boolean; toggle:()=>void; offer: Offer & SearchMatch; index: number; t: (key: keyof (typeof messages)["en"]) => string }) {
  const [expanded, setExpanded] = useState(false);
  const ru = language==="ru";
  const format = ({
    onsite:ru?"Очно":"In person",
    online:ru?"Онлайн":"Online",
    both:ru?"Очно и онлайн":"In person and online"
  } as Record<string,string>)[offer.facets.format] ?? (ru?"Формат не подтверждён":"Format unconfirmed");
  const placeIncludesFormat = offer.place.split(" · ").some(part=>part.toLowerCase()===format.toLowerCase());
  const unknownLanguage = offer.facets.deliveryScope==="unknown" || !offer.facets.deliveryLanguages.length;
  const isClub = offer.facets.kind==="club";
  const isLearning = offer.facets.topic==="course";
  const isVolunteer = offer.facets.topic==="volunteer";
  const relatedUrl = "relatedUrl" in offer ? offer.relatedUrl : undefined;
  return <article id={"offer-"+offer.id} tabIndex={-1} className="opportunity-card" data-id={offer.id} data-match={offer.match} style={{ animationDelay: `${Math.min(index,4) * 25}ms` }}>
    <div className={`offer-icon ${isLearning ? "learning" : isVolunteer ? "volunteer" : "support"}`}><Icon name={isLearning ? "book" : "heart"} size={19}/></div>
    <div className="offer-content">
      <div className="offer-topline">{hasQuery ? <span className="quality-badge"><i/>{offer.matchLabel}</span> : <span className={`category-label ${isLearning ? "learning-text" : isVolunteer ? "volunteer-text" : "support-text"}`}>{offer.category}</span>}<span className="updated-label">{t("checked")} {offer.checkedAt}</span></div>
      <h3>{offer.title}</h3>
      <div className="provider-line">{offer.provider} <span className={offer.isSimulation ? "simulation-mini" : "verified-mini"}>{offer.isSimulation ? t("simulation") : t("synthetic")}</span></div>
      <div className="offer-facts">
        <span data-format={placeIncludesFormat ? offer.facets.format : undefined}><Icon name="pin" size={14}/>{offer.place}</span>
        {!placeIncludesFormat && <span data-format={offer.facets.format}>{format}</span>}
        {!isClub && <span><Icon name="clock" size={14}/>{offer.schedule}</span>}
        <span className={offer.facets.freePublished?"free-pill":"cost-note"}>{offer.cost}</span>
        <span data-language-scope={offer.facets.deliveryScope}><Icon name="globe" size={14}/>
          {ru?"Язык услуги":"Service language"} · {unknownLanguage ? (ru?"Уточните":"Unconfirmed") : offer.language}
        </span>
      </div>
      <div className="intake">

        {hasQuery && offer.match!=="exact" && <span>{language==="ru"?"Совпадение":"Fit"} · {language==="ru" ? ruFit[offer.status] : ({MATCH:"Match",UNKNOWN:"Unclear",POSSIBLE:"Possible",CONDITION_CONFLICT:"Restriction"})[offer.status]}</span>}
        <span data-intake={offer.enrollment}>{language==="ru"?"Набор":"Intake"} · {language==="ru" ? ruIntake[offer.enrollment] : ({OPEN:"Open",ONGOING:"Ongoing",CLOSED:"Closed",UPCOMING:"Upcoming",UNKNOWN:"Unconfirmed",WAITLIST:"Waitlist"})[offer.enrollment]}</span>
      </div>
      <a className="offer-book-button" aria-label={t("openSource")+" · "+offer.title} href={offer.sourceUrl} target="_blank" rel="noopener noreferrer">{t("openSource")}<Icon name="external" size={14}/></a>
      <p className="availability">{offer.availability}</p>
      {offer.matchReason && (hasQuery || !isClub || offer.reviewDue) && <p className="match-reason">{offer.matchReason}</p>}
      <div className="offer-bottom">
        <div className="source-confidence"><button className="source-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{t("source")} <span>{expanded ? "−" : "+"}</span></button></div>
        <button className="text-button save-offer" aria-pressed={saved} onClick={toggle}><Icon name="book" size={15}/>{saved?t("removeOffer"):t("saveOffer")}</button>
        {saved && <button className="text-button open-plan" onClick={event=>openPlan(event.currentTarget)}>{language==="ru"?"Открыть план":"Open my plan"}</button>}
      </div>
      <OpportunityTrail key={offer.id} catalogId={offer.id} language={language}/>
      {expanded && <div className="offer-details">
        <div><strong>{t("sourceLine")}</strong><a href={offer.sourceUrl} target="_blank" rel="noopener noreferrer">{offer.source}</a></div>
        {unknownLanguage && <div><strong>{ru?"Примечание":"Notes"}</strong><span>{offer.language}</span></div>}
        {isClub && <div><strong>{language==="ru"?"Встречи":"Meetings"}</strong><span>{offer.schedule} {offer.matchReason}</span></div>}
        <div><strong>{t("criteria")}</strong><ul>{offer.criteria.map((criterion) => <li key={criterion}>{criterion}</li>)}</ul></div>

        <ProviderQuestions offer={offer} ru={ru}/>
        <div><strong>{t("confidence")}</strong><span>{offer.confidence} {t("sourceNotice")}</span></div>
        {relatedUrl && <div><strong>{t("details")}</strong><a href={relatedUrl} target="_blank" rel="noopener noreferrer">{t("openSource")}</a></div>}
      </div>}
    </div>
  </article>;
}
function OperationRow({ operation, t, onVerify, onRetry, onCopy, copied, busy }: { operation: Operation; t: (key: keyof (typeof messages)["en"]) => string; onVerify: (operation: Operation) => void; onRetry: (operation: Operation) => void; onCopy: (operation: Operation) => void; copied: boolean; busy: boolean }) {
  const stateClass = operation.state === "succeeded" ? "success" : operation.state === "outcome_unknown" || operation.state === "verifying" ? "unknown" : operation.state === "retryable" ? "retry" : operation.state === "failed" ? "failed" : "pending";
  return <div className="operation-detail" data-state={operation.state} data-event={operation.events.at(-1)?.type} role="status"><div className="operation-header"><span className={`operation-badge ${stateClass}`}><i/>{stateLabel(operation.state, t)}</span><button className="copy-id" onClick={() => onCopy(operation)}>{copied ? t("copied") : `${shortId(operation.id)} · ${t("copyId")}`}</button></div><div className="operation-meta"><span>{operation.provider}</span><span>{document.documentElement.lang==="ru"?"Попыток · "+operation.attempts:operation.attempts+" attempt"+(operation.attempts===1?"":"s")} · {operation.idempotencyKey.slice(0, 13)}…</span></div>{operation.state==="outcome_unknown" && <p>{document.documentElement.lang==="ru"?"Повтор заблокирован. Сначала проверьте исходную запись.":"Resubmission blocked. Check the original record first."}</p>}{operation.proof && <div className="proof-note"><Icon name={operation.proof.kind === "receipt" ? "check" : "shield"} size={14}/><span>{document.documentElement.lang==="ru" && operation.proof.evidence==="Original receipt verified for this request."?"Квитанция исходного запроса подтверждена.":document.documentElement.lang==="ru" && operation.proof.evidence==="Independent demo site returned the exact receipt."?"Тестовый сайт вернул квитанцию исходного запроса.":operation.proof.evidence}</span></div>}{operation.state === "outcome_unknown" && <button className="verify-button" disabled={busy} onClick={() => onVerify(operation)}><Icon name="shield" size={15}/>{busy ? t("loading") : t("verification")}</button>}{operation.state === "retryable" && <><p className="safe-fallback"><Icon name="check" size={14}/>{operation.proof?.kind === "not_sent" ? t("notSent") : t("retryNeeded")}. {t("safeFallback")}</p><button className="verify-button retry-button" disabled={busy} onClick={() => onRetry(operation)}><Icon name="bridge" size={15}/>{operation.proof?.kind==="not_sent" ? t("alt") : t("safeRetry")}</button></>}{operation.state === "succeeded" && <div className="success-receipt"><span className="receipt-check"><Icon name="check" size={14}/></span><span><strong>{t("confirmed")}</strong><small>{document.documentElement.lang==="ru"?"Квитанция":"Receipt"} {operation.proof?.reference} · {document.documentElement.lang==="ru"?"сверено с записью партнёра":"verified against the provider record"}</small></span></div>}</div>;
}

function Modal({ title, children, onClose, innerRef }: { title: string; children: React.ReactNode; onClose: () => void; innerRef: React.RefObject<HTMLDivElement | null> }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1} ref={innerRef} onKeyDown={(event) => {
    if (event.key === "Escape") onClose();
    if (event.key === "Tab") {
      const focusable = innerRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusable?.length) { event.preventDefault(); innerRef.current?.focus(); return; }
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === innerRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }}><div className="modal-header"><h2 id="modal-title">{title}</h2><button className="icon-button" aria-label={document.documentElement.lang==="ru"?"Закрыть":"Close dialog"} onClick={onClose}><Icon name="close"/></button></div>{children}</div></div>;
}
