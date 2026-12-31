import { useEffect, useMemo, useRef, useState } from "react";
import { createIndexedDbStorage, OperationLedger, type Proof } from "../packages/openhandoff/index.mjs";
import catalogData from "../data/verified-opportunities.json";
import { fetchPeerArtifacts } from "./lib/peer-network.mjs";
import { searchOpportunities, type SearchMatch } from "./lib/opportunity-search.mjs";
import { localizeOffer } from "./lib/localize";
import ScoutPanel from "./ScoutPanel";
import { scoutAction } from "./lib/scout";
import { installRuntimeGuard } from "./lib/runtime-guard";
import LiveSearchPanel from "./LiveSearchPanel";
import { liveSearchAction, liveTopics } from "./lib/live-search";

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
    saveOffer:"Save to plan", removeOffer:"Remove from plan", navDiscover: "Discover", navPlan: "My plan", navActivity: "Activity", search: "What are you looking for?", searchHint: "Try “free English classes in Vilnius”", searchGo: "Find options", greeting: "I found verified resources from official provider and Vilnius public-service pages. Confirm current availability and eligibility with each source.", profile: "Your preferences", profileSummary: "Vilnius · English · Adults 18+", edit: "Edit", matched: "Real opportunities and services", matchedHint: "Check the provider’s page for current openings and eligibility.", all: "All options", course: "Learning", support: "Support", volunteer: "Volunteer", source: "Source and eligibility", details: "View details", book: "Open official page", bookingBlocked: "View booking status", continueBooking: "Continue approved booking", simulation: "SIMULATED", verified: "OFFICIAL SOURCES", openSource: "Open source page", currentStatus: "Availability", testHandoff: "Run simulated handoff", updated: "Checked", quality: "Evidence quality", synthetic: "Official source", agentNetwork: "Simulated agent protocol", agentNetworkDesc: "These three independent demo sites show Open Agentic Web discovery. They are fictional and separate from the real-source directory.", agents: "agents connected", local: "Demo site not checked", verifyTitle: "OpenHandoff · operation safety", verifyHint: "A timeout is not proof of failure. Check the provider before any retry.", noOperations: "No booking operations yet.", secure: "Private by default", secureText: "No name, email or immigration details are needed. Your preferences stay in this browser.", walkthrough: "Demo scenario", walkthroughHint: "Choose a test path. Each run uses local synthetic records.", scenarioNormal: "Normal confirmation", scenarioCommitted: "Provider accepted · response lost", scenarioAbsent: "Timeout · provider confirms absence", scenarioNoVerify: "Timeout · provider cannot verify", scenarioOffline: "Provider unreachable before send", scenarioAgentOffline: "One partner agent unavailable", connect: "Test demo agent sites", connectHint: "Read-only public files · no personal data", consentTitle: "Contact three simulated agent sites?", consentText: "This is a read-only technical demo against fictional partner websites. It does not search for real opportunities; those are listed separately in the official-source directory.", consentAllow: "Run demo lookup", cancel: "Cancel", connected: "Demo sites checked", partial: "Some demo sites are unreachable. This does not affect the official-source directory.", bookingTitle: "Review this simulated booking", bookingText: "Only the synthetic opportunity ID, preferred session and an idempotency key would be sent to this simulated provider. A name and contact details are not requested.", bookingConfirm: "Confirm demo booking", bookingCancel: "Keep browsing", pending: "Preparing secure handoff…", unknown: "Result unknown · check before retry", verification: "Check provider record", safeRetry: "Retry same request safely", retryConsent: "Confirm safe retry", alt: "Find another provider", confirmed: "Verified booking", failed: "Could not reach provider", wait: "Provider unavailable", noVerification: "Verification unavailable. The outcome remains unknown. Do not retry.", absence: "Provider confirms no matching booking. A retry is now safe with the same idempotency key.", verifiedExisting: "Provider record matched the original idempotency key. No duplicate was created.", retrying: "Sending the approved same-key retry…", operationHistory: "Operation history", openHandoff: "OpenHandoff state machine", howItWorks: "A reusable browser-side reliability module that records consent, idempotency, provider evidence and recovery steps in IndexedDB.", runtime: "Open Agentic Web runtime", runtimeHint: "Official Neuro SAN browser runtime · bring your own provider key", runtimeConsent: "When you use the live chat, your chosen model provider receives the text you send. Check peer permissions before chatting. Persistent approvals can skip later prompts.", preferences: "Edit preferences", city: "City", age: "Age range", language: "Preferred language", goal: "Looking for", save: "Save preferences", adults: "18+", russian: "Russian", english: "English", sourceLine: "Official source", criteria: "Published criteria", confidence: "Source notes", sourceNotice: "Checked against the linked official page. Current schedules, intake and eligibility may change.", matches: "City and age appear to match; other requirements are unchecked", mayNotMatch: "Some basic profile checks do not match; review all criteria with the provider", ready: "Ready", sourceUnavailable: "Source unavailable", peerNetwork: "Public agent network", retryNeeded: "Verified no record", notSent: "Request not sent", openPanel: "Open", close: "Close", noNetwork: "Peer manifest or catalog did not pass validation.", newUpdate: "Directory snapshot", date: "18 Dec 2026", languageCourse: "Free English learning", socialHelp: "Local support and volunteering", planEmpty: "Save an opportunity to build a simple next-steps plan.", planOne: "Your next steps", planCopy: "A short plan, with each offer linked to its own source.", noPii: "Do not enter personal identifiers in agent requests.", simulationNotice: "The network below is simulated. Opportunity cards use official sources and do not submit applications.", chatLead: "Ask the open agent network", chatExpand: "Open agent chat", chatDesc: "The official browser runtime can call the published demo networks after your approval. Those peers are simulated. Opportunity cards use official sources. A model provider key is needed for live language-model turns.", noChatKey: "Add your own provider in model settings to start a real model conversation. The verified source directory works without a key.", demoSources: "Demo sources", role: "Agent role", connection: "Contact permission", eventLog: "Activity log", safeFallback: "Only offer an alternative after the first provider confirms no record, or proves the request was never sent.", copyId: "Copy operation ID", copied: "Copied", introPill: "SOCIAL GOOD · OPEN AGENTIC WEB", heroTitle: "Learning and support in Vilnius", heroSub: "Compare courses, social services and volunteer roles. Check the details with each provider.", noPay: "Free resources listed", reviewed: "Dated source notes", network: "Official sources", handoff: "Handoff safety", sourcesCount: "official sources", selected: "Selected", dismiss: "Dismiss", empty: "No official-source records matched. Try a broader search or another category.", footer: "Opportunity cards link to public provider pages. The agent network and handoff records are clearly simulated.", queue: "Personal plan", started: "Prepared", awaiting: "Needs your confirmation", unknownState: "Result unknown", succeededState: "Verified complete", retryState: "Safe to continue", loading: "Checking independent sites…", profileNote: "These preferences stay in this browser and are not sent to providers.", checked: "Checked", facts: "Current status", sourceLink: "Open agent definition"
  },
  ru: {
    saveOffer:"В план", removeOffer:"Убрать из плана", navDiscover: "Возможности", navPlan: "Мой план", navActivity: "Действия", search: "Что вы ищете?", searchHint: "Например: бесплатные курсы английского в Вильнюсе", searchGo: "Найти варианты", greeting: "Нашлись реальные ресурсы на официальных сайтах организаций и служб Вильнюса. Проверьте у источника актуальность набора и условия участия.", profile: "Ваши предпочтения", profileSummary: "Вильнюс · английский · 18+", edit: "Изменить", matched: "Реальные возможности и услуги", matchedHint: "Уточните набор и условия участия на сайте организации.", all: "Все варианты", course: "Обучение", support: "Поддержка", volunteer: "Волонтёрство", source: "Источник и условия", details: "Подробнее", book: "Открыть сайт организации", bookingBlocked: "Статус записи", continueBooking: "Продолжить запись", simulation: "СИМУЛЯЦИЯ", verified: "ОФИЦИАЛЬНЫЕ ИСТОЧНИКИ", openSource: "Открыть источник", currentStatus: "Актуальность", testHandoff: "Запустить симуляцию OpenHandoff", updated: "Проверено", quality: "Надёжность данных", synthetic: "Официальный источник", agentNetwork: "Симуляция протокола агентов", agentNetworkDesc: "Эти три независимых демо-сайта показывают обнаружение агентов Open Agentic Web. Это вымышленные сайты, отдельно от реального каталога.", agents: "агента подключены", local: "Демо-сайт не проверен", verifyTitle: "OpenHandoff · защита операций", verifyHint: "Тайм-аут не доказывает, что действие не выполнено. Перед повтором проверьте статус у поставщика.", noOperations: "Операций записи пока нет.", secure: "Данные остаются у вас", secureText: "Имя, почта и данные об иммиграционном статусе не нужны. Предпочтения остаются в этом браузере.", walkthrough: "Сценарий демо", walkthroughHint: "Выберите тестовый путь. Все записи локальные и синтетические.", scenarioNormal: "Обычное подтверждение", scenarioCommitted: "Поставщик принял · ответ потерян", scenarioAbsent: "Тайм-аут · отсутствие записи подтверждено", scenarioNoVerify: "Тайм-аут · поставщик не может проверить", scenarioOffline: "Поставщик недоступен до отправки", scenarioAgentOffline: "Один агент недоступен", connect: "Проверить демо-агентов", connectHint: "Только чтение публичных файлов · без личных данных", consentTitle: "Подключиться к трём симулированным агентам?", consentText: "Это техническое демо только для чтения на вымышленных сайтах-партнёрах. Оно не ищет реальные возможности: они отдельно перечислены в каталоге официальных источников.", consentAllow: "Запустить демо-поиск", cancel: "Отмена", connected: "Демо-сайты проверены", partial: "Некоторые демо-сайты недоступны. На каталог официальных источников это не влияет.", bookingTitle: "Проверьте запись в демо", bookingText: "Симулированному поставщику передаются только ID предложения, желаемое время и ключ идемпотентности. Имя и контакты не запрашиваются.", bookingConfirm: "Подтвердить запись в демо", bookingCancel: "Вернуться к вариантам", pending: "Готовим безопасную передачу…", unknown: "Результат неизвестен · сначала проверка", verification: "Проверить запись у поставщика", safeRetry: "Безопасно повторить тот же запрос", retryConsent: "Подтвердить безопасный повтор", alt: "Другой поставщик", confirmed: "Запись подтверждена проверкой", failed: "Не удалось связаться с поставщиком", wait: "Поставщик недоступен", noVerification: "Проверка недоступна. Результат неизвестен. Не повторяйте запрос.", absence: "Поставщик подтвердил отсутствие записи. Теперь безопасно повторить запрос с тем же ключом идемпотентности.", verifiedExisting: "Запись найдена по исходному ключу идемпотентности. Дубликат не создан.", retrying: "Отправляем разрешённый повтор с тем же ключом…", operationHistory: "История операций", openHandoff: "Автомат состояний OpenHandoff", howItWorks: "Переиспользуемый браузерный модуль надёжности: хранит согласие, ключи идемпотентности, подтверждения поставщика и шаги восстановления в IndexedDB.", runtime: "Runtime Open Agentic Web", runtimeHint: "Официальный браузерный runtime Neuro SAN · используйте свой ключ модели", runtimeConsent: "При использовании live-чата выбранный вами поставщик модели получит отправленный текст. Проверьте разрешения партнёров. При постоянном разрешении повторного запроса может не быть.", preferences: "Настройки", city: "Город", age: "Возраст", language: "Язык общения", goal: "Что ищете", save: "Сохранить", adults: "18+", russian: "Русский", english: "Английский", sourceLine: "Официальный источник", criteria: "Опубликованные условия", confidence: "Примечание к источнику", sourceNotice: "Проверено по указанной официальной странице. Расписание, набор и условия могут измениться.", matches: "Город и возраст предварительно подходят; прочие условия не проверены", mayNotMatch: "Некоторые базовые условия не совпадают; проверьте все требования у поставщика", ready: "Доступен", sourceUnavailable: "Источник недоступен", peerNetwork: "Публичная сеть агента", retryNeeded: "Отсутствие записи проверено", notSent: "Запрос не отправлен", openPanel: "Открыть", close: "Закрыть", noNetwork: "Манифест агента или каталог не прошёл проверку.", newUpdate: "Снимок каталога", date: "18 дек. 2026", languageCourse: "Бесплатное обучение английскому", socialHelp: "Местная поддержка и волонтёрство", planEmpty: "Сохраните вариант, чтобы собрать план следующих шагов.", planOne: "Ваши следующие шаги", planCopy: "Краткий план с прямыми ссылками на источники предложений.", noPii: "Не вводите личные данные в запросы агентам.", simulationNotice: "Сеть ниже симулирована. Карточки возможностей ведут на официальные источники и не отправляют заявки.", chatLead: "Открытый агентный интернет", chatExpand: "Открыть чат с агентом", chatDesc: "Официальный браузерный runtime может обращаться к опубликованным демо-сетям после вашего согласия. Эти агенты симулированы. Карточки возможностей основаны на официальных источниках. Для live-ответов языковой модели нужен собственный ключ.", noChatKey: "Чтобы начать разговор с языковой моделью, добавьте собственный ключ в настройках. Каталог проверенных источников работает без ключа.", demoSources: "Источники демо", role: "Роль агента", connection: "Разрешение на подключение", eventLog: "Журнал действий", safeFallback: "Предлагайте альтернативу только после того, как первый поставщик подтвердил отсутствие записи или доказано, что запрос не отправлялся.", copyId: "Скопировать ID операции", copied: "Скопировано", introPill: "СОЦИАЛЬНЫЙ ЭФФЕКТ · OPEN AGENTIC WEB", heroTitle: "Обучение и помощь в Вильнюсе", heroSub: "Сравните курсы, социальные услуги и волонтёрские программы. Уточните условия у организаторов.", noPay: "Есть бесплатные ресурсы", reviewed: "Дата проверки указана", network: "Официальные источники", handoff: "Защита передачи", sourcesCount: "официальных источников", selected: "Выбрано", dismiss: "Закрыть", empty: "В официальном каталоге нет совпадений. Попробуйте более общий запрос или другую категорию.", footer: "Карточки ведут на публичные страницы организаций. Сеть агентов и записи операций явно симулируются.", queue: "Мой план", started: "Подготовлено", awaiting: "Ждёт вашего согласия", unknownState: "Результат неизвестен", succeededState: "Успешно проверено", retryState: "Можно безопасно продолжить", loading: "Проверяем независимые сайты…", profileNote: "Предпочтения хранятся в браузере и не отправляются поставщикам.", checked: "Проверено", facts: "Актуальность", sourceLink: "Открыть определение агента"
  },
} as const;

const initialOffers = catalogData.opportunities as Offer[];
const simulationOffer: Offer = {
  facets: { ...initialOffers[0].facets },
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

function discover(offers: Offer[], query: string, filter: string, city: string, language: Language) {
  const {results, summary} = searchOpportunities(offers,query,filter,city,language);
  return {summary, results: results.map(offer => localizeOffer(offer, language))};
}

function registerAgentActions(actions: BrowserActionRegistry) {
  actions.register({
    name: "search_live_opportunities",
    description: "Retrieve current publication leads from official Vilnius, Kursuok, Lithuanian Red Cross and National Library sources by a fixed topic. No raw user text, profile or identifiers are sent. Leads require provider confirmation; do not claim enrollment, cost, language or eligibility.",
    inputSchema: {type:"object",properties:{topic:{type:"string",enum:liveTopics}},required:["topic"],additionalProperties:false},
    effect:"read", availability:"local-only", execute:liveSearchAction,
  });
  actions.register({
    name: "search_scout_signals",
    description: "Search the dated evidence trail for real published services and future leads. Distinguish act, watch, and clarify. Never infer free access or open registration from funding or procurement.",
    inputSchema: { type: "object", properties: {
      query: {type:"string",maxLength:300},
      group: {type:"string",enum:["all","act","watch","clarify"]},
      language: {type:"string",enum:["en","ru"]},
    }, additionalProperties: false },
    effect: "read", availability: "local-only",
    execute: scoutAction,
  });
  actions.register({
    name: "search_verified_opportunities",
    description: "Search the dated local directory. Include the request in query to compare price, subject, level and format. Keep alternatives and unknown conditions separate. No live vacancy or eligibility information.",
    inputSchema: { type: "object", properties: {
      city: {type:"string", minLength:1, maxLength:80},
      query: {type:"string",maxLength:300,description:"Non-identifying request in English or Russian"},
      language: {type:"string",enum:["en","ru"]},
      interest: {type:"string",enum:["all","learning","support","volunteering"]},
    }, required: ["city","interest"], additionalProperties: false },
    effect: "read", availability: "local-only",
    execute: ({city,interest,query="",language}) => {
      if (!city?.trim() || city.length>80 || typeof query!=="string" || query.length>300 ||
          !["learning","volunteering","support","all"].includes(interest)) throw Error("Invalid search options.");
      const locale = language==="ru" || (!language && /[а-яё]/i.test(query)) ? "ru":"en";
      const {results,summary} = discover(initialOffers,query,interest,city,locale);
      return {liveWebSearch:false, simulated:false, notice:catalogData.notice, updatedAt:catalogData.updatedAt,
        summary, results:results.map(({id,title,provider,place,schedule,cost,language,criteria,confidence,source,sourceUrl,checkedAt,availability,match,matchLabel,matchReason})=>
          ({id,title,provider,place,schedule,cost,language,criteria,confidence,source,sourceUrl,checkedAt,availability,match,matchLabel,matchReason}))};
    },
  });
  actions.register({
    name: "get_handoff_status",
    description: "Reads the user's locally stored SocialBridge demo handoff states and evidence. It does not change, retry or verify an operation.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    effect: "read", availability: "local-only",
    execute: () => {
      const dataset = (window as WindowWithBridge).socialBridgeDataset;
      if (!dataset) throw new Error("The local operation ledger is not ready.");
      return { simulated: true, operations: dataset.operations.map((operation) => ({ id: operation.id, provider: operation.provider, serviceId: operation.serviceId, state: operation.state, attempts: operation.attempts, updatedAt: operation.updatedAt, evidence: operation.proof?.evidence })) };
    },
  });
}

function Icon({ name, size = 18 }: { name: string; size?: number }) { return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name] || iconPaths.sparkle} /></svg>; }
function stamp(kind: Proof["kind"], operation: Operation, evidence: string, reference?: string): Proof { return { kind, attempt: operation.attempts, provider: operation.provider, serviceId: operation.serviceId, idempotencyKey: operation.idempotencyKey, checkedAt: new Date().toISOString(), evidence, reference }; }
const demoLock = 'socialbridge:demo-write';
function checkLegacyJournal() {
  const raw = localStorage.getItem("socialbridge-openhandoff:operations");
  if (raw === null) return;
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.length) throw Error("Legacy journal needs reconciliation");
}
function safePreference(key: string, fallback: string) { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } }
function shortId(value: string) { return value ? value.slice(0, 8).toUpperCase() : "—"; }
function stateLabel(state: Operation["state"], t: (key: keyof (typeof messages)["en"]) => string) { return ({ awaiting_confirmation: t("awaiting"), in_progress: t("pending"), outcome_unknown: t("unknownState"), verifying: t("verification"), retryable: t("retryState"), succeeded: t("succeededState"), failed: t("failed") } as Record<string, string>)[state] || state; }

export default function App() {
  const [language, setLanguage] = useState<Language>("en");
  const t = (key: keyof (typeof messages)["en"]) => language === "en" ? messages.en[key] : (messages.ru[key as keyof typeof messages.ru] ?? messages.en[key]);
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [activeTab, setActiveTab] = useState<"discover" | "plan" | "activity" | "scout">("discover");
  const scoutLabel = language === "ru" ? "Разведка" : "Scout";
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState(() => safePreference("socialbridge:city", "Vilnius"));
  const [age, setAge] = useState(() => safePreference("socialbridge:age", "18+"));
  const [preferredLanguage, setPreferredLanguage] = useState(() => safePreference("socialbridge:language", "English"));
  const [draft,setDraft] = useState({city,age,preferredLanguage});
  function editProfile(){setDraft({city,age,preferredLanguage});setShowPreferences(true)}
  const [saved,setSaved]=useState(()=>safePreference("socialbridge:plan","").split(",").filter(id=>initialOffers.some(x=>x.id===id)));
  function toggleSaved(id:string){
    const next=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];
    setSaved(next);
    try { localStorage.setItem("socialbridge:plan",next.join(",")); }
    catch { setMessage(language==="ru"?"План доступен только в этой вкладке.":"Plan available in this tab only."); }
  }
  const [showPreferences, setShowPreferences] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [showBooking, setShowBooking] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState<Offer | null>(null);
  const [offers] = useState<Offer[]>(initialOffers);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [discoveryState, setDiscoveryState] = useState<"idle" | "loading" | "complete" | "partial">("idle");
  const [message, setMessage] = useState("");
  const [runtimeOpen, setRuntimeOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(true);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [activeOperationId, setActiveOperationId] = useState("");
  const [activity, setActivity] = useState<{text:string;at:string}[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [chatStarted, setChatStarted] = useState(false);
  const [unavailable, setUnavailable] = useState(true);
  const [reviewed, setReviewed] = useState<Operation>();
  const bookingLock = useRef(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const ledger = useMemo(() => new OperationLedger(createIndexedDbStorage()), []);
  const activeOperation = operations.find((operation) => operation.id === activeOperationId) || operations[0];
  // Each lab scenario is a separate simulation. Keep its history across switches.
  function findDemoOperation(offer: Offer) {
    return operations.find((operation) =>
      operation.serviceId === offer.id &&
      operation.provider === offer.provider &&
      (operation.metadata?.demoScenario ?? "normal") === scenario &&
      operation.state !== "failed"
    );
  }
  const selectedOperation = reviewed;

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
            if (op.state === "retryable" && op.proof?.kind !== "not_sent" && evidence(op).kind !== "absence") {
              await ledger.revokeRetry(op.id);
            }
          }
          if (live) { setOperations(ledger.all()); setUnavailable(false); }
        });
      } catch { if(live) setUnavailable(true); }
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
    if (!showConsent && !showBooking && !showPreferences) return;
    const previous = document.activeElement;
    modalRef.current?.focus();
    return () => { if (previous instanceof HTMLElement) requestAnimationFrame(()=>previous.focus()); };
  }, [showConsent, showBooking, showPreferences]);

  useEffect(() => {
    if (!runtimeOpen || chatStarted) return;
    let cancelled = false;
    void (async () => {
      try {
        await installRuntimeGuard();
        const runtimeUrl = `${window.location.origin}/runtime/index.js`;
        const { boot } = await import(/* @vite-ignore */ runtimeUrl) as { boot: (root: string, options: Record<string, unknown>) => Promise<{ engine: unknown; actions: BrowserActionRegistry }> };
        if (cancelled) return;
        const session = await boot("#agent-runtime-chat", { originUrl: `${window.location.origin}/`, sandboxWorkerUrl: `${window.location.origin}/runtime/sandbox-worker.js` });
        registerAgentActions(session.actions);
        if (!cancelled) setChatStarted(true);
      } catch (error) {
        console.error("Open Agentic Web runtime could not start", error);
        if (!cancelled) setMessage(language === "ru" ? "Runtime Open Agentic Web не загрузился. Каталог и OpenHandoff продолжают работать." : "The Open Agentic Web runtime did not load. The catalog and OpenHandoff remain available.");
      }
    })();
    return () => { cancelled = true; };
  }, [runtimeOpen, chatStarted, language]);

  const {results:filteredOffers,summary} = discover(offers,query,filter,city,language);
  const [submitted,setSubmitted]=useState(false);
  useEffect(()=>{ document.documentElement.lang=language; },[language]);
  const researchDate = new Intl.DateTimeFormat(language === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(catalogData.updatedAt));

  const lookup = useRef<AbortController|null>(null);
  async function checkPeers() {
    const controller = new AbortController();
    lookup.current = controller;
    setPeers([]);
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(9000)]);
    const readJSON = async (path:string)=>{
      const response=await fetch(path,{credentials:"omit",cache:"no-store",redirect:"error",signal});
      if(!response.ok) throw Error("Directory unavailable");
      return response.json();
    };
    setShowConsent(false); setDiscoveryState("loading"); setLoading(true); setMessage("");
    try {
      const linkFile = await readJSON("/links.json");
      const manifest = await readJSON("/agent-manifest.json");
      const registry = linkFile.networks?.social_helper || {};
      const peerEntries = ["language_partner","support_partner","backup_partner"].map(key=>[key,registry[key]] as const);
      const outcomes = await Promise.all(peerEntries.map(async ([key, networkUrl]) => {
        const url = new URL(networkUrl);
        const networkName = url.pathname.split("/").filter(Boolean).at(-1) || "";
        try {
          if (scenario === "agent-offline" && key === "support_partner") throw new Error("Simulated partner outage");
          const peer = await fetchPeerArtifacts({ url: networkUrl, signal, allowlistedOrigins: manifest.allowed_peers || [] });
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
    document.querySelector<HTMLElement>("#results")?.focus({preventScroll:true});
  }
  function startLookup() { setShowConsent(true); }
  function openBooking(offer: Offer) {
    const existing = findDemoOperation(offer);
    setSelectedOffer(offer);
    if (existing && (existing.proof?.kind==="not_sent" || !["awaiting_confirmation", "retryable"].includes(existing.state))) {
      setActiveOperationId(existing.id); setHandoffOpen(true); document.querySelector(".operation-card")?.scrollIntoView(); return;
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
    } catch { setUnavailable(true); }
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
      let operation: Operation;
      const current = ledger.all().find(op=>op.provider===selectedOffer.provider && op.serviceId===selectedOffer.id &&
        (op.metadata?.demoScenario ?? "normal")===scenario && op.state!=="failed");
      if (current?.id!==reviewed?.id || current?.state!==reviewed?.state ||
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
        operation = await ledger.create({ idempotencyKey: "demo:"+selectedOffer.id+":"+scenario, provider: selectedOffer.provider, serviceId: selectedOffer.id, request: { preferredSession: selectedOffer.schedule, city: "Vilnius" }, metadata: { demoScenario: scenario } });
        await ledger.confirm(operation.id);
      }
      operation = await ledger.begin(operation.id); setActiveOperationId(operation.id);
      addActivity(`User approved a simulated registration request for ${selectedOffer.title}. Only the offer ID, session and idempotency key are in the request.`);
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

  function verifyOperation(operation:Operation) { return exclusive(()=>verifyLocked(operation)); }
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
      const alternative = operation.serviceId === simulationOffer.id ? simulationAlternative : simulationOffer;
      openBooking(alternative);
      return;
    }
    if (!same) return;
    setReviewed(operation); setSelectedOffer(same); setActiveOperationId(operation.id); setShowBooking(true);
  }

  function copyOperationId(operation: Operation) { void navigator.clipboard?.writeText(operation.id).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }); }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar" aria-label="Primary navigation">
        <a className="brand" href="#main" aria-label="SocialBridge home"><span className="brand-mark"><Icon name="bridge" size={21}/></span><span>social<span>bridge</span></span></a>
        <div className="side-caption">YOUR NEXT STEP</div>
        <nav className="side-nav">
          <button className={activeTab === "discover" ? "active" : ""} onClick={() => setActiveTab("discover")}><span className="nav-icon"><Icon name="sparkle"/></span>{t("navDiscover")}</button>
          <button className={activeTab === "plan" ? "active" : ""} onClick={() => setActiveTab("plan")}><span className="nav-icon"><Icon name="book"/></span>{t("navPlan")}<span className="nav-count">{saved.length}</span></button>
          <button className={activeTab === "activity" ? "active" : ""} onClick={() => setActiveTab("activity")}><span className="nav-icon"><Icon name="clock"/></span>{t("navActivity")}</button>
          <button className={activeTab === "scout" ? "active" : ""} aria-current={activeTab === "scout" ? "page" : undefined} onClick={() => setActiveTab("scout")}><span className="nav-icon"><Icon name="globe"/></span>{scoutLabel}</button>
        </nav>
        <div className="side-spacer" />
        <section className="privacy-card"><span className="privacy-icon"><Icon name="shield"/></span><strong>{t("secure")}</strong><p>{t("secureText")}</p><div className="privacy-foot"><span className="privacy-dot"/> {t("noPii")}</div></section>
        <div className="sidebar-bottom"><span className="avatar">SB</span><div><strong>SocialBridge</strong><small>Vilnius demo</small></div><button className="icon-button" aria-label={language==="en"?"RU":"EN"} onClick={() => setLanguage(language === "en" ? "ru" : "en")}>{language === "en" ? "RU" : "EN"}</button></div>
      </aside>

      <div className="main-column">
        <header className="topbar"><div className="breadcrumbs">SocialBridge <span>/</span> {activeTab === "discover" ? t("navDiscover") : activeTab === "plan" ? t("navPlan") : activeTab === "scout" ? scoutLabel : t("navActivity")}</div><div className="topbar-actions"><div className="demo-chip verified-chip"><span/> {t("verified")}</div><button className="language-switch" onClick={() => setLanguage(language === "en" ? "ru" : "en")} title={language==="en"?"Switch language":"Сменить язык"}>{language === "en" ? "EN · RU" : "RU · EN"}</button><button className="profile-button" title={t("profile")} onClick={editProfile}><span className="avatar small">SB</span><span>{t("profile")}</span><span aria-hidden="true" className="chevron">⌄</span></button></div></header>

        <main id="main" className="content">
          <div className="hero-row"><section className="hero-copy"><span className="eyebrow"><span className="eyebrow-dot"/> {t("introPill")}</span><h1>{t("heroTitle")}</h1><p>{t("heroSub")}</p></section><div className="city-art" aria-hidden="true"/></div>

          <div className="work-grid">
            <section className="primary-work">
              <div hidden={activeTab !== "discover"}>
                <section className="search-card" aria-label={t("search")}><div className="search-avatar"><Icon name="sparkle" size={18}/></div><div className="search-main"><label htmlFor="search-input">{t("search")}</label><div className="search-input-row"><input id="search-input" maxLength={300} value={query} onChange={(event) => {setSubmitted(false);setQuery(event.target.value)}} onKeyDown={(event) => { if (event.key === "Enter") runCatalogSearch(); }} placeholder={t("searchHint")} /><button className="search-submit" onClick={runCatalogSearch}><span>{t("searchGo")}</span><Icon name="arrow" size={16}/></button></div><div className="search-chips"><span><Icon name="pin" size={13}/>{city}</span><span><Icon name="globe" size={13}/>{preferredLanguage}</span><span><Icon name="shield" size={13}/>{age}</span><button onClick={editProfile}>{t("edit")}</button></div></div></section>

                <LiveSearchPanel language={language} query={query}/>
                <div className="section-heading"><div><div className="section-kicker">{t("newUpdate")} · {researchDate}</div><h2 id="results" tabIndex={-1}>{t("matched")}</h2><p>{t("matchedHint")}</p></div>
                  {(!!query || filter!=="all") && <button className="outline-button" onClick={()=>{setFilter("all");setQuery("");setSubmitted(false);document.getElementById("search-input")?.focus();}}>{language==="ru"?"Сбросить":"Reset"}</button>}</div>
                {message && <div className={`inline-message ${discoveryState === "partial" ? "warning" : ""}`} role="status">{message}</div>}
                <div className="filter-tabs" role="group" aria-label={language==="ru"?"Категории":"Filter opportunities"}>{[["all", t("all")], ["course", t("course")], ["support", t("support")], ["volunteer", t("volunteer")]].map(([key, label]) => <button key={key} aria-pressed={filter===key} className={filter === key ? "selected" : ""} onClick={() => setFilter(key)}>{label}</button>)}</div>
                <div role="status" className="search-summary">{(query || filter!=="all" || submitted) && summary}</div>
                <div className="opportunity-list">{filteredOffers.map((offer, index) => <OpportunityCard key={offer.id} offer={offer} index={index} saved={saved.includes(offer.id)} toggle={()=>toggleSaved(offer.id)} t={t} />)}</div>
                <section className="scout-entry page-card"><h2>SocialBridge Scout</h2><p>{language === "ru" ? "Будущие программы, закупки и услуги с проверенными источниками." : "Explore upcoming programmes, procurement and published service evidence."}</p><button className="outline-button" onClick={() => setActiveTab("scout")}>{language === "ru" ? "Открыть разведку" : "Explore Scout"} →</button></section>


                <section className="agent-runtime-card"><div className="runtime-intro"><span className="runtime-mark"><Icon name="globe" size={19}/></span><div><span className="section-kicker">{t("chatLead")}</span><h2>{t("runtime")}</h2><p>{t("chatDesc")}</p></div><button className="runtime-toggle" aria-expanded={runtimeOpen} onClick={() => setRuntimeOpen(!runtimeOpen)}>{runtimeOpen ? t("close") : t("chatExpand")} <span>{runtimeOpen ? "−" : "+"}</span></button></div><div hidden={!runtimeOpen}><div className="runtime-panel"><div className="runtime-privacy"><Icon name="shield" size={16}/><span>{t("runtimeConsent")}</span></div><div id="agent-runtime-chat" className="runtime-mount" aria-live="polite" />{!chatStarted && <div className="runtime-key-note"><Icon name="key" size={16}/>{t("noChatKey")}</div>}</div></div></section>
              </div>

              {activeTab === "scout" && <ScoutPanel language={language} initialQuery={query}/>}
              {activeTab === "plan" && <section className="page-card"><div className="section-heading"><div><div className="section-kicker">SOCIALBRIDGE</div><h2>{t("planOne")}</h2><p>{t("planCopy")}</p></div><Icon name="book" size={22}/></div>{!saved.length && <div className="empty-card"><p>{t("planEmpty")}</p><button className="outline-button" onClick={()=>setActiveTab("discover")}>{t("navDiscover")}</button></div>}
              {offers.filter(x=>saved.includes(x.id)).map(x=>localizeOffer(x,language)).map(x=>
                <div className="plan-step" key={x.id}><div><a href={x.sourceUrl} target="_blank" rel="noreferrer">{x.title} ↗</a>
                <p>{x.availability}</p><button className="text-button" onClick={()=>toggleSaved(x.id)}>{t("removeOffer")}</button></div></div>)}
              {operations.length>0 && <h3>{t("operationHistory")} · {t("simulation")}</h3>}
              {operations.map(op=><button key={op.id} className="outline-button" onClick={()=>{setActiveOperationId(op.id);setHandoffOpen(true);document.querySelector(".operation-card")?.scrollIntoView()}}>{shortId(op.id)} · {stateLabel(op.state,t)}</button>)}</section>}

              {activeTab === "activity" && <section className="page-card"><div className="section-heading"><div><div className="section-kicker">AUDIT TRAIL</div><h2>{t("eventLog")}</h2><p>Consent and operation events are stored locally in this browser.</p></div><Icon name="clock" size={22}/></div><div className="activity-list">{activity.map((item, index) => <div className="activity-item" key={`${item.at}-${index}`}><span className="activity-dot"/><div>{item.text}<small>{new Date(item.at).toLocaleString(language === "ru" ? "ru-RU" : "en-GB")}</small></div></div>)}{operations.flatMap((operation) => operation.events.map((event) => <div className="activity-item" key={`${operation.id}-${event.at}-${event.type}`}><span className="activity-dot"/><div><strong>{event.type.replaceAll("_", " ")}</strong> · {event.detail}<small>{event.at} · {shortId(operation.id)}</small></div></div>))}{!activity.length && !operations.length && <div className="empty-card"><p>{t("noOperations")}</p></div>}</div></section>}
            </section>

            <aside className="insight-rail" aria-label="Agent and operation status">


              <section className="rail-card agent-card"><div className="rail-heading"><div><span className="section-kicker">OPEN AGENTIC WEB</span><h3>{t("agentNetwork")}</h3></div><span className="network-live simulated-network"><i/> {t("simulation")}</span></div><p className="rail-body">{t("agentNetworkDesc")}</p><div className="agent-map" role="group" aria-label="SocialBridge connected to three simulated independent organization agents"><div className="map-lines"><span/><span/><span/></div><div className="agent-node main-node"><span className="node-symbol"><Icon name="bridge" size={17}/></span><b>SocialBridge</b><small>Coordinator</small></div><div className="agent-node peer-node peer-one"><span className="node-symbol"><Icon name="book" size={15}/></span><b>Northstar</b><small>{t("course")}</small></div><div className="agent-node peer-node peer-two"><span className="node-symbol"><Icon name="heart" size={15}/></span><b>Welcome Desk</b><small>{t("support")}</small></div><div className="agent-node peer-node peer-three"><span className="node-symbol"><Icon name="sparkle" size={15}/></span><b>Open Routes</b><small>{t("course")}</small></div></div><div className="agent-status-list">{["Northstar Language Cooperative", "Welcome Desk Vilnius", "Open Routes Learning Circle"].map((name, index) => { const peer = peers[index]; const state = peer?.state || "pending"; return <div key={name}><span className={`status-dot ${state}`}/><span>{name}<small>{state === "connected" ? t("ready") : state === "offline" ? t("sourceUnavailable") : t("local")}</small></span><span className="site-origin">{peer?.origin || `SITE 0${index + 1}`}</span></div>; })}</div><button className="rail-cta" onClick={startLookup} disabled={loading}><span><Icon name="globe" size={15}/>{loading ? t("loading") : t("connect")}</span><Icon name="arrow" size={15}/></button>{discoveryState==="loading" && <button className="outline-button" onClick={()=>lookup.current?.abort()}>{t("cancel")}</button>}<div className="rail-disclaimer"><Icon name="shield" size={14}/><span>{t("simulationNotice")}</span></div></section>

              <section className="rail-card operation-card"><button className="rail-heading expandable" aria-expanded={handoffOpen} onClick={() => setHandoffOpen(!handoffOpen)}><div><span className="section-kicker">OPEN SOURCE · REUSABLE</span><h3>{t("verifyTitle")}</h3></div><span className="toggle-caret">{handoffOpen ? "−" : "+"}</span></button>{handoffOpen && <><p className="rail-body">{t("verifyHint")}</p><div className="state-track"><span className="state-node done">1</span><span className="state-link done"/><span className={`state-node ${activeOperation?.state === "in_progress" ? "current" : activeOperation ? "done" : ""}`}>2</span><span className={`state-link ${activeOperation?.state === "outcome_unknown" || activeOperation?.state === "verifying" ? "warning-link" : ""}`}/><span className={`state-node ${activeOperation?.state === "outcome_unknown" || activeOperation?.state === "verifying" ? "warning-node" : activeOperation?.state === "succeeded" ? "done" : ""}`}>3</span><span className="state-link"/><span className={`state-node ${activeOperation?.state === "succeeded" ? "done" : ""}`}>4</span></div><div className="state-caption"><span>{t("started")}</span><span>{t("awaiting")}</span><span>{t("unknownState")}</span><span>{t("succeededState")}</span></div>{activeOperation ? <OperationRow operation={activeOperation} t={t} onVerify={verifyOperation} onRetry={retryOperation} onCopy={copyOperationId} copied={copied} busy={loading || unavailable}/> : <div className="no-operation"><span className="empty-state-dot"/><span>{t("noOperations")}</span></div>}<div className="module-note"><strong>{t("openHandoff")}</strong><p>{t("howItWorks")}</p><code>packages/openhandoff/</code></div></>}</section>

              <section className="rail-card scenario-card"><div className="rail-heading"><div><span className="section-kicker">RELIABILITY LAB</span><h3>{t("walkthrough")}</h3></div><span className="scenario-glyph"><Icon name="sparkle" size={15}/></span></div><p className="rail-body">{t("walkthroughHint")}</p><label htmlFor="scenario-select" className="visually-hidden">{t("walkthrough")}</label><select id="scenario-select" value={scenario} disabled={loading} onChange={(event) => setScenario(event.target.value as Scenario)}>{(Object.keys(scenarioLabels) as Scenario[]).map((key) => <option key={key} value={key}>{t(scenarioLabels[key])}</option>)}</select><div className="scenario-privacy"><span className="privacy-dot"/>{t("simulation")}{unavailable && <strong role="alert"> · {language==="ru"?"Проверьте хранилище и старый журнал":"Storage unavailable or legacy journal needs review"}</strong>}</div><button className="rail-cta" onClick={() => scenario==="agent-offline"?startLookup():openBooking(simulationOffer)} disabled={loading || unavailable}><span><Icon name="shield" size={15}/>{scenario==="agent-offline"?t("connect"):t("testHandoff")}</span><Icon name="arrow" size={15}/></button></section>
            </aside>
          </div>

          <footer className="footer"><span>{t("footer")}</span><div><a href="/agent-manifest.json">Agent manifest</a><a href="/social_helper.network.json">Social Helper network</a><a href="/openhandoff_demo.network.json">OpenHandoff network</a></div></footer>
        </main>
      </div>

      {showConsent && <Modal title={t("consentTitle")} onClose={() => setShowConsent(false)} innerRef={modalRef}><div className="modal-icon peer-icon"><Icon name="globe" size={23}/></div><p>{t("consentText")}</p><div className="consent-origins"><span><i/> Northstar · education agent</span><span><i/> Welcome Desk · support agent</span><span><i/> Open Routes · alternative course agent</span></div><div className="modal-actions"><button className="text-button" onClick={() => setShowConsent(false)}>{t("cancel")}</button><button className="primary-button" onClick={() => void checkPeers()}>{t("consentAllow")} <Icon name="arrow" size={15}/></button></div></Modal>}
      {showBooking && selectedOffer && <Modal title={t("bookingTitle")} onClose={() => setShowBooking(false)} innerRef={modalRef}><div className="modal-icon booking-icon"><Icon name="book" size={23}/></div><div className="booking-summary"><span className="simulation-tag">{t("simulation")}</span><h3>{selectedOffer.title}</h3><p>{selectedOffer.provider}</p><div><span><Icon name="pin" size={14}/>{selectedOffer.place}</span><span><Icon name="clock" size={14}/>{selectedOffer.schedule}</span></div></div><p className="modal-copy"><strong>{t(scenarioLabels[scenario])}</strong></p><p className="modal-copy">{t("bookingText")}</p><div className="modal-security"><Icon name="shield" size={16}/><span>{t("noPii")}</span></div><div className="modal-actions"><button className="text-button" onClick={() => setShowBooking(false)}>{t("bookingCancel")}</button><button className="primary-button" disabled={loading || (!!selectedOperation && !["retryable", "awaiting_confirmation"].includes(selectedOperation.state))} onClick={() => void confirmBooking(selectedOperation?.state === "retryable" || selectedOperation?.state === "awaiting_confirmation" ? selectedOperation.id : "")}>{selectedOperation?.state === "retryable" ? t("retryConsent") : selectedOperation?.state === "awaiting_confirmation" ? t("continueBooking") : t("bookingConfirm")} <Icon name="check" size={15}/></button></div></Modal>}
      {showPreferences && <Modal title={t("preferences")} onClose={() => setShowPreferences(false)} innerRef={modalRef}><div className="preference-form"><label>{t("city")}<input value={draft.city} onChange={(event)=>setDraft({...draft,city:event.target.value})} maxLength={60}/></label><label>{t("age")}<select value={draft.age} onChange={(event)=>setDraft({...draft,age:event.target.value})}><option>18+</option><option>Under 18</option><option>Prefer not to say</option></select></label><label>{t("language")}<select value={draft.preferredLanguage} onChange={(event)=>setDraft({...draft,preferredLanguage:event.target.value})}><option>English</option><option>Russian</option><option>Lithuanian</option></select></label><p>{t("profileNote")}</p></div><div className="modal-actions"><button className="primary-button full" onClick={() => {setCity(draft.city.trim()||"Vilnius");setAge(draft.age);setPreferredLanguage(draft.preferredLanguage);setShowPreferences(false)}}>{t("save")}</button></div></Modal>}
    </div>
  );
}

function OpportunityCard({ offer, index, t, saved, toggle }: { saved:boolean; toggle:()=>void; offer: Offer & SearchMatch; index: number; t: (key: keyof (typeof messages)["en"]) => string }) {
  const [expanded, setExpanded] = useState(false);
  const isLearning = offer.facets.topic==="course";
  const isVolunteer = offer.facets.topic==="volunteer";
  const relatedUrl = "relatedUrl" in offer ? offer.relatedUrl : undefined;
  return <article className="opportunity-card" data-id={offer.id} data-match={offer.match} style={{ animationDelay: `${index * 70}ms` }}>
    <div className={`offer-icon ${isLearning ? "learning" : isVolunteer ? "volunteer" : "support"}`}><Icon name={isLearning ? "book" : "heart"} size={19}/></div>
    <div className="offer-content">
      <div className="offer-topline"><span className={`category-label ${isLearning ? "learning-text" : isVolunteer ? "volunteer-text" : "support-text"}`}>{offer.category}</span><span className="updated-label">{t("checked")} {offer.checkedAt}</span></div>
      <h3>{offer.title}</h3>
      <div className="provider-line">{offer.provider} <span className={offer.isSimulation ? "simulation-mini" : "verified-mini"}>{offer.isSimulation ? t("simulation") : t("synthetic")}</span></div>
      <div className="offer-facts"><span><Icon name="pin" size={14}/>{offer.place}</span><span><Icon name="clock" size={14}/>{offer.schedule}</span><span className={offer.facets.freePublished?"free-pill":"cost-note"}>{offer.cost}</span></div>
      {offer.matchReason && <p className="match-reason">{offer.matchReason}</p>}
      <div className="offer-bottom">
        <div className="source-confidence"><span className="quality-badge"><i/>{offer.matchLabel}</span><button className="source-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{t("source")} <span>{expanded ? "−" : "+"}</span></button></div>
        <button className="text-button save-offer" aria-pressed={saved} onClick={toggle}>{saved?t("removeOffer"):t("saveOffer")}</button>
        <a className="offer-book-button" href={offer.sourceUrl} target="_blank" rel="noopener noreferrer">{t("openSource")}<Icon name="external" size={14}/></a>
      </div>
      {expanded && <div className="offer-details">
        <div><strong>{t("sourceLine")}</strong><a href={offer.sourceUrl} target="_blank" rel="noopener noreferrer">{offer.source}</a></div>
        <div><strong>{t("criteria")}</strong><ul>{offer.criteria.map((criterion) => <li key={criterion}>{criterion}</li>)}</ul></div>
        <div><strong>{t("currentStatus")}</strong><span>{offer.availability}</span></div>
        <div><strong>{t("confidence")}</strong><span>{offer.confidence} {t("sourceNotice")}</span></div>
        {relatedUrl && <div><strong>{t("details")}</strong><a href={relatedUrl} target="_blank" rel="noopener noreferrer">{t("openSource")}</a></div>}
      </div>}
    </div>
  </article>;
}
function OperationRow({ operation, t, onVerify, onRetry, onCopy, copied, busy }: { operation: Operation; t: (key: keyof (typeof messages)["en"]) => string; onVerify: (operation: Operation) => void; onRetry: (operation: Operation) => void; onCopy: (operation: Operation) => void; copied: boolean; busy: boolean }) {
  const stateClass = operation.state === "succeeded" ? "success" : operation.state === "outcome_unknown" || operation.state === "verifying" ? "unknown" : operation.state === "retryable" ? "retry" : operation.state === "failed" ? "failed" : "pending";
  return <div className="operation-detail" data-state={operation.state} data-event={operation.events.at(-1)?.type} role="status"><div className="operation-header"><span className={`operation-badge ${stateClass}`}><i/>{stateLabel(operation.state, t)}</span><button className="copy-id" onClick={() => onCopy(operation)}>{copied ? t("copied") : `${shortId(operation.id)} · ${t("copyId")}`}</button></div><div className="operation-meta"><span>{operation.provider}</span><span>{operation.attempts} attempt{operation.attempts === 1 ? "" : "s"} · {operation.idempotencyKey.slice(0, 13)}…</span></div>{operation.proof && <div className="proof-note"><Icon name={operation.proof.kind === "receipt" ? "check" : "shield"} size={14}/><span>{operation.proof.evidence}</span></div>}{operation.state === "outcome_unknown" && <button className="verify-button" disabled={busy} onClick={() => onVerify(operation)}><Icon name="shield" size={15}/>{busy ? t("loading") : t("verification")}</button>}{operation.state === "retryable" && <><p className="safe-fallback"><Icon name="check" size={14}/>{operation.proof?.kind === "not_sent" ? t("notSent") : t("retryNeeded")}. {t("safeFallback")}</p><button className="verify-button retry-button" disabled={busy} onClick={() => onRetry(operation)}><Icon name="bridge" size={15}/>{operation.proof?.kind==="not_sent" ? t("alt") : t("safeRetry")}</button></>}{operation.state === "succeeded" && <div className="success-receipt"><span className="receipt-check"><Icon name="check" size={14}/></span><span><strong>{t("confirmed")}</strong><small>Receipt {operation.proof?.reference} · verified against the provider record</small></span></div>}</div>;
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
