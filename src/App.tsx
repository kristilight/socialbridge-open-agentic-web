import { useEffect, useMemo, useRef, useState } from "react";
import { createIndexedDbStorage, OperationLedger, type Proof } from "../packages/openhandoff/index.mjs";
import demoData from "../data/demo-opportunities.json";
import { fetchPeerArtifacts } from "./lib/peer-network.mjs";

type Language = "en" | "ru";
type Scenario = "normal" | "lost-after-commit" | "lost-before-commit" | "no-verifier" | "provider-offline" | "agent-offline";
type Offer = (typeof demoData.opportunities)[number];
type Operation = Awaited<ReturnType<OperationLedger["create"]>>;
type PeerInfo = { key: string; organization: string; origin: string; networkName: string; state: "connected" | "offline" | "pending" };
type ProviderRecord = { operationId: string; idempotencyKey: string; serviceId: string; provider: string; reference: string; at: string };
type WindowWithBridge = Window & { socialBridgeDataset?: { opportunities: Offer[]; operations: Array<Pick<Operation, "id" | "provider" | "serviceId" | "state" | "attempts" | "updatedAt"> & { proof?: Pick<Proof, "kind" | "evidence" | "reference"> }>; notice: string; updatedAt: string } };
type BrowserActionRegistry = { register: (definition: { name: string; description: string; inputSchema: Record<string, unknown>; effect: "read"; availability: "local-only"; execute: (args: Record<string, string>) => unknown }) => string };

const messages = {
  en: {
    navDiscover: "Discover", navPlan: "My plan", navActivity: "Activity", search: "What would help you take the next step?", searchHint: "Try “free English classes in Vilnius”", searchGo: "Find options", greeting: "I found a few starting points for Vilnius. These are sample offers from three simulated partner sites.", profile: "Your preferences", profileSummary: "Vilnius · English · Adults 18+", edit: "Edit", matched: "Options for you", matchedHint: "Matched against the preferences you shared. Check the original provider before relying on eligibility.", all: "All options", course: "Learning", support: "Support", volunteer: "Volunteer", source: "Source and eligibility", details: "View details", book: "Start a demo booking", bookingBlocked: "View booking status", continueBooking: "Continue approved booking", simulation: "SIMULATED", updated: "Updated", quality: "Evidence quality", synthetic: "Synthetic demo data", agentNetwork: "Independent agent network", agentNetworkDesc: "Each partner publishes its own public agent network. Contact is opt-in.", agents: "agents connected", local: "Local fixtures ready", verifyTitle: "OpenHandoff · operation safety", verifyHint: "A timeout is not proof of failure. Check the provider before any retry.", noOperations: "No booking operations yet.", secure: "Private by default", secureText: "No name, email or immigration details are needed. Your preferences stay in this browser.", walkthrough: "Demo scenario", walkthroughHint: "Choose a test path. Each run uses local synthetic records.", scenarioNormal: "Normal confirmation", scenarioCommitted: "Provider accepted · response lost", scenarioAbsent: "Timeout · provider confirms absence", scenarioNoVerify: "Timeout · provider cannot verify", scenarioOffline: "Provider unreachable before send", scenarioAgentOffline: "One partner agent unavailable", connect: "Check independent providers", connectHint: "Read-only public files · no personal data", consentTitle: "Contact 3 independent demo sites?", consentText: "SocialBridge will request each site's public agent manifest, network definition and synthetic catalog. No preference data, cookies or credentials are sent.", consentAllow: "Allow public lookup", cancel: "Cancel", connected: "Provider lookup complete", partial: "One provider is unavailable in this simulated run. Other sources still returned.", bookingTitle: "Review this simulated booking", bookingText: "Only the synthetic opportunity ID, preferred session and an idempotency key would be sent to this simulated provider. A name and contact details are not requested.", bookingConfirm: "Confirm demo booking", bookingCancel: "Keep browsing", pending: "Preparing secure handoff…", unknown: "Result unknown · check before retry", verification: "Check provider record", safeRetry: "Retry same request safely", retryConsent: "Confirm safe retry", alt: "Find another provider", confirmed: "Verified booking", failed: "Could not reach provider", wait: "Provider unavailable", noVerification: "The provider cannot verify this request. It will stay unknown; do not retry.", absence: "Provider confirms no matching booking. A retry is now safe with the same idempotency key.", verifiedExisting: "Provider record matched the original idempotency key. No duplicate was created.", retrying: "Sending the approved same-key retry…", operationHistory: "Operation history", openHandoff: "OpenHandoff state machine", howItWorks: "A reusable browser-side reliability module that records consent, idempotency, provider evidence and recovery steps in IndexedDB.", runtime: "Open Agentic Web runtime", runtimeHint: "Official Neuro SAN browser runtime · bring your own provider key", runtimeConsent: "When you use the live chat, your chosen model provider receives the text you send. Peer networks receive only what you approve on each consent card.", preferences: "Edit preferences", city: "City", age: "Age range", language: "Preferred language", goal: "Looking for", save: "Save preferences", adults: "18+", russian: "Russian", english: "English", sourceLine: "Published by", criteria: "Published criteria", confidence: "How reliable is this?", sourceNotice: "Synthetic fixture only. Do not rely on this as a real offer or eligibility decision.", matches: "City and age appear to match; other requirements are unchecked", mayNotMatch: "Some basic profile checks do not match; review all criteria with the provider", ready: "Ready", sourceUnavailable: "Source unavailable", peerNetwork: "Public agent network", retryNeeded: "Verified no record", notSent: "Request not sent", openPanel: "Open", close: "Close", noNetwork: "Peer manifest or catalog did not pass validation.", newUpdate: "Sources checked", date: "18 Dec 2026", languageCourse: "Free English learning", socialHelp: "Local support and volunteering", planEmpty: "Save an opportunity to build a simple next-steps plan.", planOne: "Your next steps", planCopy: "A short plan, with each offer linked to its own source.", noPii: "No personal identifiers are sent between agents.", simulationNotice: "Demo only · every organization, offer, requirement and booking record is simulated.", chatLead: "Ask the open agent network", chatExpand: "Open agent chat", chatDesc: "The official browser runtime can call independent published agent networks after your approval. A model provider key is optional for the deterministic demo; required for live language-model turns.", noChatKey: "Add your own provider in model settings to start a real model conversation. The local demo remains available without a key.", demoSources: "Demo sources", role: "Agent role", connection: "Contact permission", eventLog: "Activity log", safeFallback: "Only offer an alternative after the first provider confirms no record, or proves the request was never sent.", copyId: "Copy operation ID", copied: "Copied", introPill: "SOCIAL GOOD · OPEN AGENTIC WEB", heroTitle: "Support that finds its way to you.", heroSub: "One clear plan from independent local agents, with a careful handoff when you choose to act.", noPay: "Free to explore", reviewed: "Source details shown", network: "Open network", handoff: "Handoff safety", sourcesCount: "simulated sources", selected: "Selected", dismiss: "Dismiss", empty: "No matching sample options. Try another category.", footer: "Built for the Open Agentic Web Challenge · All partner data is synthetic.", queue: "Personal plan", started: "Prepared", awaiting: "Needs your confirmation", unknownState: "Result unknown", succeededState: "Verified complete", retryState: "Safe to continue", loading: "Checking independent sites…", profileNote: "These preferences stay in this browser and are not sent to providers.", checked: "Checked", facts: "Data and proof", sourceLink: "Open agent definition"
  },
  ru: {
    navDiscover: "Возможности", navPlan: "Мой план", navActivity: "Действия", search: "Что поможет вам сделать следующий шаг?", searchHint: "Например: бесплатные курсы английского в Вильнюсе", searchGo: "Найти варианты", greeting: "Для Вильнюса нашлось несколько отправных точек. Это демонстрационные предложения трёх симулированных сайтов-партнёров.", profile: "Ваши предпочтения", profileSummary: "Вильнюс · английский · 18+", edit: "Изменить", matched: "Подходящие варианты", matchedHint: "Сопоставлено с указанными вами предпочтениями. Перед принятием решения проверьте условия у источника.", all: "Все варианты", course: "Обучение", support: "Поддержка", volunteer: "Волонтёрство", source: "Источник и условия", details: "Подробнее", book: "Записаться (демо)", bookingBlocked: "Статус записи", continueBooking: "Продолжить запись", simulation: "СИМУЛЯЦИЯ", updated: "Обновлено", quality: "Надёжность данных", synthetic: "Тестовые синтетические данные", agentNetwork: "Независимая сеть агентов", agentNetworkDesc: "У каждого партнёра своя публичная сеть агентов. Подключение только с вашего согласия.", agents: "агента подключены", local: "Локальные данные загружены", verifyTitle: "OpenHandoff · защита операций", verifyHint: "Тайм-аут не доказывает, что действие не выполнено. Перед повтором проверьте статус у поставщика.", noOperations: "Операций записи пока нет.", secure: "Данные остаются у вас", secureText: "Имя, почта и данные об иммиграционном статусе не нужны. Предпочтения остаются в этом браузере.", walkthrough: "Сценарий демо", walkthroughHint: "Выберите тестовый путь. Все записи локальные и синтетические.", scenarioNormal: "Обычное подтверждение", scenarioCommitted: "Поставщик принял · ответ потерян", scenarioAbsent: "Тайм-аут · отсутствие записи подтверждено", scenarioNoVerify: "Тайм-аут · поставщик не может проверить", scenarioOffline: "Поставщик недоступен до отправки", scenarioAgentOffline: "Один агент недоступен", connect: "Проверить независимых поставщиков", connectHint: "Только чтение публичных файлов · без личных данных", consentTitle: "Подключиться к 3 сайтам демо?", consentText: "SocialBridge запросит публичный манифест агента, определение сети и синтетический каталог каждого сайта. Предпочтения, cookie и учётные данные не отправляются.", consentAllow: "Разрешить публичный поиск", cancel: "Отмена", connected: "Проверка поставщиков завершена", partial: "В этом симулированном сценарии один агент недоступен. Остальные источники ответили.", bookingTitle: "Проверьте запись в демо", bookingText: "Симулированному поставщику передаются только ID предложения, желаемое время и ключ идемпотентности. Имя и контакты не запрашиваются.", bookingConfirm: "Подтвердить запись в демо", bookingCancel: "Вернуться к вариантам", pending: "Готовим безопасную передачу…", unknown: "Результат неизвестен · сначала проверка", verification: "Проверить запись у поставщика", safeRetry: "Безопасно повторить тот же запрос", retryConsent: "Подтвердить безопасный повтор", confirmed: "Запись подтверждена проверкой", failed: "Не удалось связаться с поставщиком", wait: "Поставщик недоступен", noVerification: "Поставщик не умеет проверять запись. Статус останется неизвестным; не повторяйте запрос.", absence: "Поставщик подтвердил отсутствие записи. Теперь безопасно повторить запрос с тем же ключом идемпотентности.", verifiedExisting: "Запись найдена по исходному ключу идемпотентности. Дубликат не создан.", retrying: "Отправляем разрешённый повтор с тем же ключом…", operationHistory: "История операций", openHandoff: "Автомат состояний OpenHandoff", howItWorks: "Переиспользуемый браузерный модуль надёжности: хранит согласие, ключи идемпотентности, подтверждения поставщика и шаги восстановления в IndexedDB.", runtime: "Runtime Open Agentic Web", runtimeHint: "Официальный браузерный runtime Neuro SAN · используйте свой ключ модели", runtimeConsent: "При использовании live-чата выбранный вами поставщик модели получит отправленный текст. Сети партнёров получат только одобренный вами запрос из отдельной карточки согласия.", preferences: "Настройки", city: "Город", age: "Возраст", language: "Язык общения", goal: "Что ищете", save: "Сохранить", adults: "18+", russian: "Русский", english: "Английский", sourceLine: "Опубликовано", criteria: "Опубликованные условия", confidence: "Насколько надёжны данные?", sourceNotice: "Только тестовая фикстура. Не полагайтесь на неё как на реальное предложение или решение о праве на помощь.", matches: "Город и возраст предварительно подходят; прочие условия не проверены", mayNotMatch: "Некоторые базовые условия не совпадают; проверьте все требования у поставщика", ready: "Доступен", sourceUnavailable: "Источник недоступен", peerNetwork: "Публичная сеть агента", retryNeeded: "Отсутствие записи проверено", notSent: "Запрос не отправлен", openPanel: "Открыть", close: "Закрыть", noNetwork: "Манифест агента или каталог не прошёл проверку.", newUpdate: "Источники проверены", date: "18 дек. 2026", languageCourse: "Бесплатное обучение английскому", socialHelp: "Местная поддержка и волонтёрство", planEmpty: "Сохраните вариант, чтобы собрать план следующих шагов.", planOne: "Ваши следующие шаги", planCopy: "Краткий план с прямыми ссылками на источники предложений.", noPii: "Агенты не передают друг другу персональные идентификаторы.", simulationNotice: "Только демо · все организации, предложения, требования и записи симулированы.", chatLead: "Открытый агентный интернет", chatExpand: "Открыть чат с агентом", chatDesc: "Официальный браузерный runtime может обращаться к независимым сетям агентов после вашего согласия. Ключ модели не нужен для сценария демо; он нужен для общения с реальной языковой моделью.", noChatKey: "Чтобы начать общение с языковой моделью, добавьте собственный ключ в настройках модели. Локальное демо работает и без ключа.", demoSources: "Источники демо", role: "Роль агента", connection: "Разрешение на подключение", eventLog: "Журнал действий", safeFallback: "Предлагайте альтернативу только после того, как первый поставщик подтвердил отсутствие записи или доказано, что запрос не отправлялся.", copyId: "Скопировать ID операции", copied: "Скопировано", introPill: "СОЦИАЛЬНЫЙ ЭФФЕКТ · OPEN AGENTIC WEB", heroTitle: "Помощь, которая находит дорогу к вам.", heroSub: "Один понятный план от независимых локальных агентов и безопасная передача, когда вы решите действовать.", noPay: "Поиск бесплатный", reviewed: "Источники указаны", network: "Открытая сеть", handoff: "Защита передачи", sourcesCount: "симулированных источника", selected: "Выбрано", dismiss: "Закрыть", empty: "Нет совпадающих демонстрационных вариантов. Выберите другую категорию.", footer: "Создано для Open Agentic Web Challenge · Все данные партнёров синтетические.", queue: "Мой план", started: "Подготовлено", awaiting: "Ждёт вашего согласия", unknownState: "Результат неизвестен", succeededState: "Успешно проверено", retryState: "Можно безопасно продолжить", loading: "Проверяем независимые сайты…", profileNote: "Предпочтения хранятся в браузере и не отправляются поставщикам.", checked: "Проверено", facts: "Данные и подтверждение", sourceLink: "Открыть определение агента"
  },
} as const;

const initialOffers = demoData.opportunities as Offer[];
const scenarioLabels: Record<Scenario, keyof (typeof messages)["en"]> = { normal: "scenarioNormal", "lost-after-commit": "scenarioCommitted", "lost-before-commit": "scenarioAbsent", "no-verifier": "scenarioNoVerify", "provider-offline": "scenarioOffline", "agent-offline": "scenarioAgentOffline" };
const iconPaths: Record<string, string> = {
  bridge: "M4 12h16M14 6l6 6-6 6M4 6v12", pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z M12 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z", book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5zM4 16h16M8 7h8M8 11h6", heart: "M20.8 8.7c0 5.2-8.8 10.1-8.8 10.1S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z", check: "m5 12 4 4L19 6", clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z M9 12l2 2 4-4", arrow: "M5 12h14M13 6l6 6-6 6", globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20", external: "M14 3h7v7m-1-6-9 9M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6", sparkle: "m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z", close: "m18 6-12 12M6 6l12 12"
};

function registerAgentActions(actions: BrowserActionRegistry) {
  actions.register({
    name: "search_demo_catalog",
    description: "Searches the current synthetic SocialBridge catalogue by city and need. Returns fixture sources, published criteria and update date. It does not contact a provider or submit an application.",
    inputSchema: { type: "object", properties: { city: { type: "string", minLength: 1, maxLength: 80 }, interest: { type: "string", enum: ["all", "learning", "support", "volunteering"] } }, required: ["city", "interest"], additionalProperties: false },
    effect: "read", availability: "local-only",
    execute: ({ city, interest }) => {
      const dataset = (window as WindowWithBridge).socialBridgeDataset;
      if (!dataset) throw new Error("The local synthetic catalogue is not ready.");
      const cityNeedle = city.trim().toLowerCase();
      const results = dataset.opportunities.filter((offer) => {
        const category = `${offer.category} ${offer.title}`.toLowerCase();
        const interestMatches = interest === "all" || (interest === "learning" ? category.includes("english") : interest === "volunteering" ? category.includes("volunteer") : category.includes("support"));
        return interestMatches && (offer.place.toLowerCase().includes(cityNeedle) || cityNeedle === "vilnius");
      }).slice(0, 8).map(({ id, title, provider, place, schedule, cost, language, criteria, confidence, source, updated }) => ({ id, title, provider, place, schedule, cost, language, criteria, confidence, source, updated }));
      return { simulated: true, notice: dataset.notice, updatedAt: dataset.updatedAt, results };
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
function stamp(kind: Proof["kind"], operation: Operation, evidence: string, reference?: string): Proof { return { kind, provider: operation.provider, serviceId: operation.serviceId, idempotencyKey: operation.idempotencyKey, checkedAt: new Date().toISOString(), evidence, reference }; }
let providerRecordCache: ProviderRecord[] | undefined;
function safePreference(key: string, fallback: string) { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } }
function getProviderRecords(): ProviderRecord[] {
  if (providerRecordCache) return providerRecordCache;
  try { providerRecordCache = JSON.parse(localStorage.getItem("socialbridge:simulated-provider:v1") || "[]"); }
  catch { providerRecordCache = []; }
  return providerRecordCache || [];
}
function saveProviderRecord(record: ProviderRecord) {
  const items = getProviderRecords().filter((item) => item.idempotencyKey !== record.idempotencyKey);
  items.push(record); providerRecordCache = items;
  try { localStorage.setItem("socialbridge:simulated-provider:v1", JSON.stringify(items)); } catch { /* The demo provider remains usable in this tab when storage is disabled. */ }
}
function shortId(value: string) { return value ? value.slice(0, 8).toUpperCase() : "—"; }
function stateLabel(state: Operation["state"], t: (key: keyof (typeof messages)["en"]) => string) { return ({ awaiting_confirmation: t("awaiting"), in_progress: t("pending"), outcome_unknown: t("unknownState"), verifying: t("verification"), retryable: t("retryState"), succeeded: t("succeededState"), failed: t("failed") } as Record<string, string>)[state] || state; }

export default function App() {
  const [language, setLanguage] = useState<Language>("en");
  const t = (key: keyof (typeof messages)["en"]) => language === "en" ? messages.en[key] : (messages.ru[key as keyof typeof messages.ru] ?? messages.en[key]);
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [activeTab, setActiveTab] = useState<"discover" | "plan" | "activity">("discover");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState(() => safePreference("socialbridge:city", "Vilnius"));
  const [age, setAge] = useState(() => safePreference("socialbridge:age", "18+"));
  const [preferredLanguage, setPreferredLanguage] = useState(() => safePreference("socialbridge:language", "English"));
  const [showPreferences, setShowPreferences] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [showBooking, setShowBooking] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState<Offer | null>(null);
  const [offers, setOffers] = useState<Offer[]>(initialOffers);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [discoveryState, setDiscoveryState] = useState<"idle" | "loading" | "complete" | "partial">("idle");
  const [message, setMessage] = useState("");
  const [runtimeOpen, setRuntimeOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(true);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [activeOperationId, setActiveOperationId] = useState("");
  const [activity, setActivity] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [chatStarted, setChatStarted] = useState(false);
  const bookingLock = useRef(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const ledger = useMemo(() => new OperationLedger(createIndexedDbStorage()), []);
  const activeOperation = operations.find((operation) => operation.id === activeOperationId) || operations[0];
  const selectedOperation = selectedOffer ? operations.find((operation) => operation.serviceId === selectedOffer.id && operation.provider === selectedOffer.provider && operation.state !== "failed") : undefined;

  useEffect(() => {
    let live = true;
    void ledger.ready().then(() => { if (live) setOperations(ledger.all()); });
    return () => { live = false; };
  }, [ledger]);

  useEffect(() => {
    const root = window as WindowWithBridge;
    root.socialBridgeDataset = { opportunities: offers, operations: operations.map(({ id, provider, serviceId, state, attempts, updatedAt, proof }) => ({ id, provider, serviceId, state, attempts, updatedAt, ...(proof ? { proof: { kind: proof.kind, evidence: proof.evidence, reference: proof.reference } } : {}) })), notice: demoData.notice, updatedAt: demoData.updatedAt };
  }, [offers, operations]);

  useEffect(() => { try { localStorage.setItem("socialbridge:city", city); localStorage.setItem("socialbridge:age", age); localStorage.setItem("socialbridge:language", preferredLanguage); } catch { /* Preferences stay in component state for this tab. */ } }, [city, age, preferredLanguage]);

  useEffect(() => {
    if (showConsent || showBooking || showPreferences) modalRef.current?.focus();
  }, [showConsent, showBooking, showPreferences]);

  useEffect(() => {
    if (!runtimeOpen || chatStarted) return;
    let cancelled = false;
    void (async () => {
      try {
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

  const filteredOffers = offers.filter((offer) => {
    const categoryMatches = filter === "all" || (filter === "course" ? offer.category.toLowerCase().includes("english") : filter === "support" ? offer.category.toLowerCase().includes("support") : offer.category.toLowerCase().includes("volunteer"));
    const searchMatches = `${offer.title} ${offer.provider} ${offer.category} ${offer.language} ${offer.place}`.toLowerCase().includes(query.toLowerCase());
    return categoryMatches && searchMatches;
  });

  async function checkPeers() {
    setShowConsent(false); setDiscoveryState("loading"); setLoading(true); setMessage("");
    try {
      const linkFile = await fetch("/links.json", { credentials: "omit", cache: "no-store" }).then((response) => response.json());
      const manifest = await fetch("/agent-manifest.json", { credentials: "omit", cache: "no-store" }).then((response) => response.json());
      const registry = linkFile.networks?.social_helper || {};
      const peerEntries = Object.entries(registry) as Array<[string, string]>;
      const outcomes = await Promise.all(peerEntries.map(async ([key, networkUrl]) => {
        const url = new URL(networkUrl);
        const networkName = url.pathname.split("/").filter(Boolean).at(-1) || "";
        try {
          if (scenario === "agent-offline" && key === "support_partner") throw new Error("Simulated partner outage");
          const peer = await fetchPeerArtifacts({ url: networkUrl, allowlistedOrigins: manifest.allowed_peers || [] });
          addActivity(`Read public agent manifest and synthetic catalog from ${peer.origin}; credentials omitted.`);
          const peerOffers = peer.opportunities.map((offer) => ({ ...offer, source: `${peer.organization} · ${offer.source}`, confidence: "Synthetic peer fixture; not a current real-world offer" })) as Offer[];
          return { peer: { key, organization: peer.organization, origin: peer.origin, networkName: peer.networkName, state: "connected" as const }, offers: peerOffers };
        } catch (error) {
          addActivity(`Partner ${url.origin} unavailable: ${error instanceof Error ? error.message : String(error)}.`);
          return { peer: { key, organization: key, origin: url.origin, networkName, state: "offline" as const }, offers: [] as Offer[] };
        }
      }));
      const found = outcomes.map((result) => result.peer);
      const joined = outcomes.flatMap((result) => result.offers);
      setOffers(joined);
      setPeers(found);
      const partial = found.some((peer) => peer.state === "offline");
      setDiscoveryState(partial ? "partial" : "complete");
      setMessage(partial ? t("partial") : `${t("connected")}: ${found.length} independent simulation sites.`);
    } catch (error) {
      console.error(error);
      setDiscoveryState("partial"); setPeers((current) => current.map((peer) => peer.state === "pending" ? { ...peer, state: "offline" } : peer));
      setMessage(t("noNetwork"));
    } finally { setLoading(false); }
  }

  function startLookup() { setShowConsent(true); }
  function openBooking(offer: Offer) {
    const existing = operations.find((operation) => operation.serviceId === offer.id && operation.provider === offer.provider && operation.state !== "failed");
    setSelectedOffer(offer);
    if (existing && !["awaiting_confirmation", "retryable"].includes(existing.state)) {
      setActiveOperationId(existing.id); setActiveTab("plan"); return;
    }
    setActiveOperationId(existing?.id || ""); setShowBooking(true);
  }
  function addActivity(text: string) { setActivity((items) => [text, ...items].slice(0, 20)); }
  function refreshOperations() { setOperations(ledger.all()); }

  async function confirmBooking(retryId = "") {
    if (!selectedOffer || bookingLock.current) return;
    bookingLock.current = true;
    setShowBooking(false); setLoading(true);
    try {
      let operation: Operation;
      if (retryId) {
        operation = ledger.get(retryId)!;
        if (operation.state === "retryable") await ledger.approveRetry(retryId);
        else if (operation.state === "awaiting_confirmation") await ledger.confirm(retryId);
        else throw new Error("This operation is not ready to continue.");
      } else {
        const duplicate = operations.find((item) => item.provider === selectedOffer.provider && item.serviceId === selectedOffer.id && item.state !== "failed");
        if (duplicate) throw new Error("An operation already exists for this offer. Check its current status before starting another.");
        operation = await ledger.create({ provider: selectedOffer.provider, serviceId: selectedOffer.id, request: { preferredSession: selectedOffer.schedule, city }, metadata: { demoScenario: scenario } });
        await ledger.confirm(operation.id);
      }
      await ledger.begin(operation.id); setActiveOperationId(operation.id);
      addActivity(`User approved a simulated registration request for ${selectedOffer.title}. Only the offer ID, session and idempotency key are in the request.`);
      const reference = `SB-${shortId(operation.id)}`;
      const failPreflight = scenario === "provider-offline" && selectedOffer.agent === "language_programs";
      if (failPreflight) {
        await ledger.markNotStarted(operation.id, stamp("not_sent", operation, "The simulated transport failed its preflight. No request bytes reached this provider."));
      } else if (scenario === "lost-after-commit") {
        saveProviderRecord({ operationId: operation.id, idempotencyKey: operation.idempotencyKey, serviceId: operation.serviceId, provider: operation.provider, reference, at: new Date().toISOString() });
        await ledger.markUnknown(operation.id, "The simulated provider saved the request, then the response connection was lost.");
      } else if (scenario === "lost-before-commit" || scenario === "no-verifier") {
        await ledger.markUnknown(operation.id, "The simulated connection ended after a write began; the provider response did not arrive.");
      } else {
        saveProviderRecord({ operationId: operation.id, idempotencyKey: operation.idempotencyKey, serviceId: operation.serviceId, provider: operation.provider, reference, at: new Date().toISOString() });
        await ledger.markSucceeded(operation.id, stamp("receipt", operation, "Provider returned a simulation receipt for the exact idempotency key.", reference));
      }
      refreshOperations();
      if (scenario === "provider-offline") setMessage(t("wait"));
      else if (scenario === "lost-after-commit" || scenario === "lost-before-commit" || scenario === "no-verifier") setMessage(t("unknown"));
      else setMessage(t("confirmed"));
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setLoading(false); bookingLock.current = false; }
  }

  async function verifyOperation(operation: Operation) {
    setLoading(true); setMessage("");
    try {
      await ledger.startVerification(operation.id); addActivity(`Checked ${operation.provider} using the original idempotency key.`);
      if (operation.metadata?.demoScenario === "no-verifier") {
        await ledger.verificationUnavailable(operation.id, "This simulation provider exposes no read-after-write verification capability."); setMessage(t("noVerification"));
      } else {
        const record = getProviderRecords().find((item) => item.provider === operation.provider && item.serviceId === operation.serviceId && item.idempotencyKey === operation.idempotencyKey);
        if (record) { await ledger.verifyPresent(operation.id, stamp("receipt", operation, "Read-after-write lookup returned the stored simulation record matching the original idempotency key.", record.reference)); setMessage(t("verifiedExisting")); }
        else { await ledger.verifyAbsent(operation.id, stamp("absence", operation, "Provider lookup for the exact idempotency key returned no matching booking record.")); setMessage(t("absence")); }
      }
      refreshOperations();
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setLoading(false); }
  }

  async function retryOperation(operation: Operation) {
    const same = offers.find((offer) => offer.id === operation.serviceId);
    if (operation.proof?.kind === "not_sent") {
      const alternative = offers.find((offer) => offer.id !== operation.serviceId && offer.category.toLowerCase().includes("english") && offer.provider !== operation.provider);
      if (alternative) { setSelectedOffer(alternative); setActiveOperationId(""); setShowBooking(true); }
      return;
    }
    if (!same) return;
    setSelectedOffer(same); setActiveOperationId(operation.id); setShowBooking(true);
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
          <button className={activeTab === "plan" ? "active" : ""} onClick={() => setActiveTab("plan")}><span className="nav-icon"><Icon name="book"/></span>{t("navPlan")}<span className="nav-count">{operations.length}</span></button>
          <button className={activeTab === "activity" ? "active" : ""} onClick={() => setActiveTab("activity")}><span className="nav-icon"><Icon name="clock"/></span>{t("navActivity")}</button>
        </nav>
        <div className="side-spacer" />
        <section className="privacy-card"><span className="privacy-icon"><Icon name="shield"/></span><strong>{t("secure")}</strong><p>{t("secureText")}</p><div className="privacy-foot"><span className="privacy-dot"/> {t("noPii")}</div></section>
        <div className="sidebar-bottom"><span className="avatar">SB</span><div><strong>SocialBridge</strong><small>Vilnius demo</small></div><button className="icon-button" aria-label="Language" onClick={() => setLanguage(language === "en" ? "ru" : "en")}>{language === "en" ? "RU" : "EN"}</button></div>
      </aside>

      <div className="main-column">
        <header className="topbar"><div className="breadcrumbs">SocialBridge <span>/</span> {activeTab === "discover" ? t("navDiscover") : activeTab === "plan" ? t("navPlan") : t("navActivity")}</div><div className="topbar-actions"><div className="demo-chip"><span/> {t("simulation")}</div><button className="language-switch" onClick={() => setLanguage(language === "en" ? "ru" : "en")} aria-label="Switch language">{language === "en" ? "EN · RU" : "RU · EN"}</button><button className="profile-button" onClick={() => setShowPreferences(true)}><span className="avatar small">SB</span><span>{t("profile")}</span><span className="chevron">⌄</span></button></div></header>

        <main id="main" className="content">
          <div className="hero-row"><section className="hero-copy"><span className="eyebrow"><span className="eyebrow-dot"/> {t("introPill")}</span><h1>{t("heroTitle")}</h1><p>{t("heroSub")}</p><div className="hero-metrics"><span><i className="metric-icon"><Icon name="heart" size={16}/></i>{t("noPay")}</span><span><i className="metric-icon"><Icon name="globe" size={16}/></i>{t("network")}</span><span><i className="metric-icon"><Icon name="shield" size={16}/></i>{t("handoff")}</span></div></section><div className="hero-illustration" aria-hidden="true"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="orbit-dot dot-a"/><div className="orbit-dot dot-b"/><div className="orbit-dot dot-c"/><div className="illustration-core"><Icon name="bridge" size={36}/></div><div className="floating-card float-card-one"><span className="mini-check"><Icon name="check" size={12}/></span> Your goals, together</div><div className="floating-card float-card-two"><span className="mini-spark"><Icon name="sparkle" size={12}/></span> 3 local agents</div></div></div>

          <div className="work-grid">
            <section className="primary-work">
              {activeTab === "discover" && <>
                <section className="search-card" aria-label={t("search")}><div className="search-avatar"><Icon name="sparkle" size={18}/></div><div className="search-main"><label htmlFor="search-input">{t("search")}</label><div className="search-input-row"><input id="search-input" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") startLookup(); }} placeholder={t("searchHint")} /><button className="search-submit" onClick={startLookup}><span>{t("searchGo")}</span><Icon name="arrow" size={16}/></button></div><div className="search-chips"><span><Icon name="pin" size={13}/>{city}</span><span><Icon name="globe" size={13}/>{preferredLanguage}</span><span><Icon name="shield" size={13}/>{t("adults")}</span><button onClick={() => setShowPreferences(true)}>{t("edit")}</button></div></div></section>

                <div className="section-heading"><div><div className="section-kicker">{t("newUpdate")} · {t("date")}</div><h2>{t("matched")}</h2><p>{t("matchedHint")}</p></div><button className="outline-button" onClick={startLookup} disabled={loading}><Icon name="globe" size={16}/>{loading ? t("loading") : t("connect")}</button></div>
                {message && <div className={`inline-message ${discoveryState === "partial" ? "warning" : ""}`} role="status">{message}</div>}
                <div className="filter-tabs" role="group" aria-label="Filter opportunities">{[["all", t("all")], ["course", t("course")], ["support", t("support")], ["volunteer", t("volunteer")]].map(([key, label]) => <button key={key} className={filter === key ? "selected" : ""} onClick={() => setFilter(key)}>{label}</button>)}</div>
                <div className="opportunity-list">{filteredOffers.map((offer, index) => <OpportunityCard key={offer.id} offer={offer} index={index} city={city} age={age} operationState={operations.find((operation) => operation.serviceId === offer.id && operation.provider === offer.provider && operation.state !== "failed")?.state} t={t} onBook={openBooking}/>)}</div>
                {!filteredOffers.length && <div className="empty-card"><div className="empty-icon"><Icon name="sparkle"/></div><p>{t("empty")}</p></div>}

                <section className="agent-runtime-card"><div className="runtime-intro"><span className="runtime-mark"><Icon name="globe" size={19}/></span><div><span className="section-kicker">{t("chatLead")}</span><h2>{t("runtime")}</h2><p>{t("chatDesc")}</p></div><button className="runtime-toggle" aria-expanded={runtimeOpen} onClick={() => setRuntimeOpen(!runtimeOpen)}>{runtimeOpen ? t("close") : t("chatExpand")} <span>{runtimeOpen ? "−" : "+"}</span></button></div>{runtimeOpen && <div className="runtime-panel"><div className="runtime-privacy"><Icon name="shield" size={16}/><span>{t("runtimeConsent")}</span></div><div id="agent-runtime-chat" className="runtime-mount" aria-live="polite" />{!chatStarted && <div className="runtime-key-note"><Icon name="key" size={16}/>{t("noChatKey")}</div>}</div>}</section>
              </>}

              {activeTab === "plan" && <section className="page-card"><div className="section-heading"><div><div className="section-kicker">SOCIALBRIDGE</div><h2>{t("planOne")}</h2><p>{t("planCopy")}</p></div><Icon name="book" size={22}/></div>{activeOperation ? <div className="plan-operation"><OperationRow operation={activeOperation} t={t} onVerify={verifyOperation} onRetry={retryOperation} onCopy={copyOperationId} copied={copied} busy={loading}/></div> : <div className="empty-card"><p>{t("planEmpty")}</p><button className="outline-button" onClick={() => setActiveTab("discover")}>{t("navDiscover")}</button></div>}{operations.filter((operation) => operation.state === "succeeded").map((operation) => <div className="plan-step" key={operation.id}><span className="step-check"><Icon name="check" size={14}/></span><div><strong>{offers.find((offer) => offer.id === operation.serviceId)?.title || operation.serviceId}</strong><small>{operation.proof?.reference} · {operation.proof?.evidence}</small></div></div>)}</section>}

              {activeTab === "activity" && <section className="page-card"><div className="section-heading"><div><div className="section-kicker">AUDIT TRAIL</div><h2>{t("eventLog")}</h2><p>Consent and operation events are stored locally in this browser.</p></div><Icon name="clock" size={22}/></div><div className="activity-list">{activity.map((item, index) => <div className="activity-item" key={`${item}-${index}`}><span className="activity-dot"/><div>{item}<small>{new Date().toLocaleString(language === "ru" ? "ru-RU" : "en-GB")}</small></div></div>)}{operations.flatMap((operation) => operation.events.map((event) => <div className="activity-item" key={`${operation.id}-${event.at}-${event.type}`}><span className="activity-dot"/><div><strong>{event.type.replaceAll("_", " ")}</strong> · {event.detail}<small>{event.at} · {shortId(operation.id)}</small></div></div>))}{!activity.length && !operations.length && <div className="empty-card"><p>{t("noOperations")}</p></div>}</div></section>}
            </section>

            <aside className="insight-rail" aria-label="Agent and operation status">
              <section className="rail-card preference-rail"><div className="rail-heading"><div><span className="section-kicker">MATCHING PROFILE</span><h3>{t("profile")}</h3></div><button className="text-button" onClick={() => setShowPreferences(true)}>{t("edit")}</button></div><div className="profile-place"><span className="place-icon"><Icon name="pin" size={15}/></span><div><strong>{city}, Lithuania</strong><small>{t("profileSummary")}</small></div></div><div className="preference-pills"><span>{age}</span><span>{preferredLanguage}</span><span>Learning + support</span></div><p className="rail-note"><Icon name="shield" size={14}/>{t("profileNote")}</p></section>

              <section className="rail-card agent-card"><div className="rail-heading"><div><span className="section-kicker">OPEN AGENTIC WEB</span><h3>{t("agentNetwork")}</h3></div><span className="network-live"><i/> LIVE</span></div><p className="rail-body">{t("agentNetworkDesc")}</p><div className="agent-map" aria-label="SocialBridge connected to three simulated independent organization agents"><div className="map-lines"><span/><span/><span/></div><div className="agent-node main-node"><span className="node-symbol"><Icon name="bridge" size={17}/></span><b>SocialBridge</b><small>Coordinator</small></div><div className="agent-node peer-node peer-one"><span className="node-symbol"><Icon name="book" size={15}/></span><b>Northstar</b><small>{t("course")}</small></div><div className="agent-node peer-node peer-two"><span className="node-symbol"><Icon name="heart" size={15}/></span><b>Welcome Desk</b><small>{t("support")}</small></div><div className="agent-node peer-node peer-three"><span className="node-symbol"><Icon name="sparkle" size={15}/></span><b>Open Routes</b><small>{t("course")}</small></div></div><div className="agent-status-list">{["Northstar Language Cooperative", "Welcome Desk Vilnius", "Open Routes Learning Circle"].map((name, index) => { const peer = peers[index]; const state = peer?.state || "pending"; return <div key={name}><span className={`status-dot ${state}`}/><span>{name}<small>{state === "connected" ? t("ready") : state === "offline" ? t("sourceUnavailable") : t("local")}</small></span><span className="site-origin">{peer?.origin || `SITE 0${index + 1}`}</span></div>; })}</div><button className="rail-cta" onClick={startLookup} disabled={loading}><span><Icon name="globe" size={15}/>{loading ? t("loading") : t("connect")}</span><Icon name="arrow" size={15}/></button><div className="rail-disclaimer"><Icon name="shield" size={14}/><span>{t("simulationNotice")}</span></div></section>

              <section className="rail-card operation-card"><button className="rail-heading expandable" aria-expanded={handoffOpen} onClick={() => setHandoffOpen(!handoffOpen)}><div><span className="section-kicker">OPEN SOURCE · REUSABLE</span><h3>{t("verifyTitle")}</h3></div><span className="toggle-caret">{handoffOpen ? "−" : "+"}</span></button>{handoffOpen && <><p className="rail-body">{t("verifyHint")}</p><div className="state-track"><span className="state-node done">1</span><span className="state-link done"/><span className={`state-node ${activeOperation?.state === "in_progress" ? "current" : activeOperation ? "done" : ""}`}>2</span><span className={`state-link ${activeOperation?.state === "outcome_unknown" || activeOperation?.state === "verifying" ? "warning-link" : ""}`}/><span className={`state-node ${activeOperation?.state === "outcome_unknown" || activeOperation?.state === "verifying" ? "warning-node" : activeOperation?.state === "succeeded" ? "done" : ""}`}>3</span><span className="state-link"/><span className={`state-node ${activeOperation?.state === "succeeded" ? "done" : ""}`}>4</span></div><div className="state-caption"><span>{t("started")}</span><span>{t("awaiting")}</span><span>{t("unknownState")}</span><span>{t("succeededState")}</span></div>{activeOperation ? <OperationRow operation={activeOperation} t={t} onVerify={verifyOperation} onRetry={retryOperation} onCopy={copyOperationId} copied={copied} busy={loading}/> : <div className="no-operation"><span className="empty-state-dot"/><span>{t("noOperations")}</span></div>}<div className="module-note"><strong>{t("openHandoff")}</strong><p>{t("howItWorks")}</p><code>packages/openhandoff/</code></div></>}</section>

              <section className="rail-card scenario-card"><div className="rail-heading"><div><span className="section-kicker">RELIABILITY LAB</span><h3>{t("walkthrough")}</h3></div><span className="scenario-glyph"><Icon name="sparkle" size={15}/></span></div><p className="rail-body">{t("walkthroughHint")}</p><label htmlFor="scenario-select" className="visually-hidden">{t("walkthrough")}</label><select id="scenario-select" value={scenario} disabled={loading} onChange={(event) => setScenario(event.target.value as Scenario)}>{(Object.keys(scenarioLabels) as Scenario[]).map((key) => <option key={key} value={key}>{t(scenarioLabels[key])}</option>)}</select><div className="scenario-privacy"><span className="privacy-dot"/>{t("synthetic")}</div></section>
            </aside>
          </div>

          <footer className="footer"><span>{t("footer")}</span><div><a href="/agent-manifest.json">Agent manifest</a><a href="/social_helper.network.json">Social Helper network</a><a href="/openhandoff_demo.network.json">OpenHandoff network</a></div></footer>
        </main>
      </div>

      {showConsent && <Modal title={t("consentTitle")} onClose={() => setShowConsent(false)} innerRef={modalRef}><div className="modal-icon peer-icon"><Icon name="globe" size={23}/></div><p>{t("consentText")}</p><div className="consent-origins"><span><i/> Northstar · education agent</span><span><i/> Welcome Desk · support agent</span><span><i/> Open Routes · alternative course agent</span></div><div className="modal-actions"><button className="text-button" onClick={() => setShowConsent(false)}>{t("cancel")}</button><button className="primary-button" onClick={() => void checkPeers()}>{t("consentAllow")} <Icon name="arrow" size={15}/></button></div></Modal>}
      {showBooking && selectedOffer && <Modal title={t("bookingTitle")} onClose={() => setShowBooking(false)} innerRef={modalRef}><div className="modal-icon booking-icon"><Icon name="book" size={23}/></div><div className="booking-summary"><span className="simulation-tag">{t("simulation")}</span><h3>{selectedOffer.title}</h3><p>{selectedOffer.provider}</p><div><span><Icon name="pin" size={14}/>{selectedOffer.place}</span><span><Icon name="clock" size={14}/>{selectedOffer.schedule}</span></div></div><p className="modal-copy">{t("bookingText")}</p><div className="modal-security"><Icon name="shield" size={16}/><span>{t("noPii")}</span></div><div className="modal-actions"><button className="text-button" onClick={() => setShowBooking(false)}>{t("bookingCancel")}</button><button className="primary-button" disabled={loading || (!!selectedOperation && !["retryable", "awaiting_confirmation"].includes(selectedOperation.state))} onClick={() => void confirmBooking(selectedOperation?.state === "retryable" || selectedOperation?.state === "awaiting_confirmation" ? selectedOperation.id : "")}>{selectedOperation?.state === "retryable" ? t("retryConsent") : selectedOperation?.state === "awaiting_confirmation" ? t("continueBooking") : t("bookingConfirm")} <Icon name="check" size={15}/></button></div></Modal>}
      {showPreferences && <Modal title={t("preferences")} onClose={() => setShowPreferences(false)} innerRef={modalRef}><div className="preference-form"><label>{t("city")}<input value={city} onChange={(event) => setCity(event.target.value)} maxLength={60}/></label><label>{t("age")}<select value={age} onChange={(event) => setAge(event.target.value)}><option>18+</option><option>Under 18</option><option>Prefer not to say</option></select></label><label>{t("language")}<select value={preferredLanguage} onChange={(event) => setPreferredLanguage(event.target.value)}><option>English</option><option>Russian</option><option>Lithuanian</option></select></label><p>{t("profileNote")}</p></div><div className="modal-actions"><button className="primary-button full" onClick={() => setShowPreferences(false)}>{t("save")}</button></div></Modal>}
    </div>
  );
}

function OpportunityCard({ offer, index, city, age, operationState, t, onBook }: { offer: Offer; index: number; city: string; age: string; operationState?: Operation["state"]; t: (key: keyof (typeof messages)["en"]) => string; onBook: (offer: Offer) => void }) {
  const [expanded, setExpanded] = useState(false);
  const isLearning = offer.category.toLowerCase().includes("english");
  const isVolunteer = offer.category.toLowerCase().includes("volunteer");
  const cityMatches = !offer.criteria.some((criterion) => /lives in|currently lives|resides in/i.test(criterion)) || city.toLowerCase().includes("vilnius");
  const ageMatches = !offer.criteria.some((criterion) => /adults 18\+/i.test(criterion)) || age === "18+";
  const hasBasicChecks = offer.criteria.some((criterion) => /lives in|currently lives|resides in|adults 18\+/i.test(criterion));
  const operationLabel = operationState === "retryable" || operationState === "awaiting_confirmation" ? t("continueBooking") : operationState ? t("bookingBlocked") : t("book");
  return <article className="opportunity-card" style={{ animationDelay: `${index * 70}ms` }}><div className={`offer-icon ${isLearning ? "learning" : isVolunteer ? "volunteer" : "support"}`}><Icon name={isLearning ? "book" : isVolunteer ? "heart" : "heart"} size={19}/></div><div className="offer-content"><div className="offer-topline"><span className={`category-label ${isLearning ? "learning-text" : isVolunteer ? "volunteer-text" : "support-text"}`}>{offer.category}</span><span className="updated-label">{t("updated")} {offer.updated}</span></div><h3>{offer.title}</h3><div className="provider-line">{offer.provider} <span className="simulation-mini">{t("simulation")}</span></div><div className="offer-facts"><span><Icon name="pin" size={14}/>{offer.place}</span><span><Icon name="clock" size={14}/>{offer.schedule}</span><span className="free-pill">{offer.cost}</span></div>{hasBasicChecks && <div className="offer-eligibility"><Icon name={cityMatches && ageMatches ? "check" : "shield"} size={13}/>{t(cityMatches && ageMatches ? "matches" : "mayNotMatch")}</div>}<div className="offer-bottom"><div className="source-confidence"><span className="quality-badge"><i/>{t("synthetic")}</span><button className="source-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{t("source")} <span>{expanded ? "−" : "+"}</span></button></div><button className="offer-book-button" onClick={() => onBook(offer)}>{operationLabel}<Icon name="arrow" size={14}/></button></div>{expanded && <div className="offer-details"><div><strong>{t("sourceLine")}</strong><span>{offer.source}</span></div><div><strong>{t("criteria")}</strong><ul>{offer.criteria.map((criterion) => <li key={criterion}>{criterion}</li>)}</ul></div><div><strong>{t("confidence")}</strong><span>{offer.confidence}. {t("sourceNotice")}</span></div><div><strong>{t("facts")}</strong><span>Data updated {offer.updated}; origin is a published synthetic agent network.</span></div></div>}</div></article>;
}

function OperationRow({ operation, t, onVerify, onRetry, onCopy, copied, busy }: { operation: Operation; t: (key: keyof (typeof messages)["en"]) => string; onVerify: (operation: Operation) => void; onRetry: (operation: Operation) => void; onCopy: (operation: Operation) => void; copied: boolean; busy: boolean }) {
  const stateClass = operation.state === "succeeded" ? "success" : operation.state === "outcome_unknown" || operation.state === "verifying" ? "unknown" : operation.state === "retryable" ? "retry" : operation.state === "failed" ? "failed" : "pending";
  return <div className="operation-detail"><div className="operation-header"><span className={`operation-badge ${stateClass}`}><i/>{stateLabel(operation.state, t)}</span><button className="copy-id" onClick={() => onCopy(operation)}>{copied ? t("copied") : `${shortId(operation.id)} · ${t("copyId")}`}</button></div><div className="operation-meta"><span>{operation.provider}</span><span>{operation.attempts} attempt{operation.attempts === 1 ? "" : "s"} · {operation.idempotencyKey.slice(0, 13)}…</span></div>{operation.proof && <div className="proof-note"><Icon name={operation.proof.kind === "receipt" ? "check" : "shield"} size={14}/><span>{operation.proof.evidence}</span></div>}{operation.state === "outcome_unknown" && <button className="verify-button" disabled={busy} onClick={() => onVerify(operation)}><Icon name="shield" size={15}/>{busy ? t("loading") : t("verification")}</button>}{operation.state === "retryable" && <><p className="safe-fallback"><Icon name="check" size={14}/>{operation.proof?.kind === "not_sent" ? t("notSent") : t("retryNeeded")}. {t("safeFallback")}</p><button className="verify-button retry-button" disabled={busy} onClick={() => onRetry(operation)}><Icon name="bridge" size={15}/>{t("safeRetry")}</button></>}{operation.state === "succeeded" && <div className="success-receipt"><span className="receipt-check"><Icon name="check" size={14}/></span><span><strong>{t("confirmed")}</strong><small>Receipt {operation.proof?.reference} · verified against the provider record</small></span></div>}</div>;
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
  }}><div className="modal-header"><h2 id="modal-title">{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><Icon name="close"/></button></div>{children}</div></div>;
}

