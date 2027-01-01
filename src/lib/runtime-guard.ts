import {localProfile,localOptions} from "./local-profile";
import {localDirectoryChat} from "./directory-chat";
import {freeRequestAllowed,router} from "../../scripts/free-router.mjs";
import { permitsPeer } from "./peer-policy";
import { boundedResponse } from "./peer-network.mjs";
// The vendored runtime uses global fetch for its public artifact loader.
// Install this application-owned boundary before boot; keep the SDK unchanged.
const publicOptions: RequestInit = { credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer" };
type Peer = { origin: string; name: string };
type Manifest = { allowed_peers?: string[]; networks?: Array<{ name: string; hocon: string }>; coded_tools?: unknown; actions?: unknown; mcp?: unknown; mcp_servers?: unknown };
type ConsentInfo = { kind?: string; peerOrigin: string };
type RuntimeContextOptions = { base: string; manifest: Parameters<typeof permitsPeer>[0] };
type RuntimeContext = { requestConsent: (info: ConsentInfo) => Promise<unknown> };
export type RuntimeEngine = {
  consent?: Map<string, unknown>;
  requestConsent: (info: ConsentInfo, composition?: unknown) => Promise<unknown>;
  onConsent: (info: ConsentInfo) => Promise<unknown>;
  resolveRemote: (ref: string, ...args: unknown[]) => Promise<unknown>;
  _makeCtx: (options: RuntimeContextOptions) => RuntimeContext;
};
type CurrentPeerCheck = (peer: Peer) => Promise<void>;

function validPeerManifest(manifest: Manifest, peer: Peer) {
  if (!Array.isArray(manifest.networks) || manifest.networks.length !== 1 ||
      manifest.coded_tools || manifest.actions || manifest.mcp || manifest.mcp_servers) {
    throw new Error("Unsupported peer artifact capabilities.");
  }
  const entry = manifest.networks[0];
  if (entry.name !== peer.name) throw new Error("No published network named '" + peer.name + "'.");
  if (!["./" + peer.name + ".network.json", "/" + peer.name + ".network.json", peer.name + ".network.json"].includes(entry.hocon)) {
    throw new Error("Peer network artifact is outside its approved destination.");
  }
}

function validAgentNames(tools: Array<Record<string, unknown>>) {
  const names = new Set(tools.map(agent => agent?.name));
  if (names.size !== tools.length || [...names].some(name =>
    typeof name !== "string" || !/^[a-zA-Z0-9_-]+$/.test(name) ||
    ["__proto__", "constructor", "prototype"].includes(name))) {
    throw new Error("Unsupported peer graph tools.");
  }
  return names;
}

function validPeerGraph(value: unknown, allowedNetworks: Set<string>) {
  const graph = value as { tools?: Array<Record<string, unknown>> };
  if (!graph || !Array.isArray(graph.tools) || !graph.tools.length ||
    Object.keys(graph).some(key => !["metadata", "llm_config", "max_steps", "tools"].includes(key))) {
    throw new Error("Unsupported peer graph capabilities.");
  }
  const names = validAgentNames(graph.tools);
  for (const agent of graph.tools) {
    if (!agent || typeof agent.name !== "string" || typeof agent.instructions !== "string" || !agent.function ||
      Object.keys(agent).some(key => !["name", "function", "instructions", "tools"].includes(key)) ||
      (agent.tools !== undefined && (!Array.isArray(agent.tools) || agent.tools.some(ref =>
        typeof ref !== "string" || (!names.has(ref) && !allowedNetworks.has(ref)))))) {
      throw new Error("Unsupported peer graph tools.");
    }
  }
}

export function createRuntimeGuard(nativeFetch: typeof fetch, siteOrigin: string, peers: Peer[], localAI = false, assertCurrent?: CurrentPeerCheck, freeOnly=()=>false): typeof fetch {
  const peerMap = new Map(peers.map(peer => [peer.origin, peer]));
  const allowedNetworks = new Set([siteOrigin + "/social_helper", siteOrigin + "/openhandoff_demo", ...peers.map(peer => peer.origin + "/" + peer.name)]);
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString(), siteOrigin);
    const peer = peerMap.get(url.origin);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const credentials = init?.credentials ?? (input instanceof Request ? input.credentials : "same-origin");
    if (localAI && (method !== "GET" || url.origin === localProfile.origin ||
        new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).has("authorization"))) {
      const request = new Request(input instanceof Request ? input : url,init);
      const auth = request.headers.get("authorization");
      if (url.href === localProfile.endpoint && method === "POST" && auth === "Bearer "+localOptions.byokKey) {
        return localDirectoryChat(request,nativeFetch);
      }
      throw Error("Only local inference is enabled in this session.");
    }
    if (freeOnly() && method === "POST" && (url.pathname.endsWith("/chat/completions") ||
        new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).has("authorization"))) {
      const request=new Request(input instanceof Request ? input : url,init);
      if (peer || url.href!==router+"/chat/completions" || !freeRequestAllowed(await request.clone().json().catch(()=>null)))
        throw Error("Blocked. Select OpenRouter and openrouter/free in AI model settings.");
      return nativeFetch(request,{credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
    }
    const publicGet = method === "GET" && credentials === "omit";
    const localArtifact = url.origin === siteOrigin && ["/agent-manifest.json", "/links.json", "/social_helper.network.json", "/openhandoff_demo.network.json"].includes(url.pathname);
    if (!peer && !localArtifact && !(publicGet && url.origin !== siteOrigin)) return nativeFetch(input, init);
    const request = new Request(input instanceof Request ? input : url, init);
    if (!publicGet || url.username || url.password || url.search || url.hash ||
      request.headers.has("authorization") || request.headers.has("cookie")) throw new Error("Blocked unsafe public artifact request.");
    if (!localArtifact && (!peer || !["/agent-manifest.json", "/links.json", "/catalog.json", "/" + peer.name + ".network.json"].includes(url.pathname))) {
      throw new Error("Blocked public artifact outside the approved destination.");
    }
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(6000)]);
    if (peer) await assertCurrent?.(peer);
    signal.throwIfAborted();
    const response = await boundedResponse(await nativeFetch(request, { ...publicOptions, signal }));
    if (peer && url.pathname === "/agent-manifest.json" && response.ok) {
      validPeerManifest(await response.clone().json(), peer);
    } else if (peer && url.pathname.endsWith(".network.json") && response.ok) {
      validPeerGraph(await response.clone().json(), allowedNetworks);
    } else if (peer && url.pathname === "/links.json" && response.ok) {
      const links = await response.clone().json();
      if (Object.keys(links.networks ?? {}).length) throw new Error("Unexpected peer link bindings.");
    } else if (localArtifact && url.pathname.endsWith(".network.json") && response.ok) {
      // The SDK's consent callback identifies a host, not a complete URL. Bind
      // every cross-origin graph reference to the exact published peer first.
      const graph = await response.clone().json();
      if (Object.keys(graph.link_slots ?? {}).length || Object.keys(graph.links ?? {}).length) {
        throw new Error("Blocked dynamic runtime destinations.");
      }
      if (!Array.isArray(graph.tools) || !graph.tools.length) throw new Error("Invalid runtime network.");
      const localNames = validAgentNames(graph.tools);
      for (const agent of graph.tools ?? []) {
        for (const ref of agent.tools ?? []) {
          if (typeof ref !== "string" || (!localNames.has(ref) && !allowedNetworks.has(ref))) {
            throw new Error("Blocked runtime network outside the published bindings.");
          }
        }
      }
    }
    return response;
  };
}

export function protectRuntimeEngine(engine: RuntimeEngine, siteOrigin: string, peers: Peer[], assertCurrent: CurrentPeerCheck, openFetchScope: (peer: Peer, check: () => Promise<void>) => () => void = () => () => undefined) {
  const requestConsent = engine.requestConsent.bind(engine);
  const showConsent = engine.onConsent.bind(engine);
  const resolveRemote = engine.resolveRemote.bind(engine);
  const makeContext = engine._makeCtx.bind(engine);
  const approvals = new Set<string>();
  const checkCurrent = async (peer: Peer) => {
    try { await assertCurrent(peer); }
    catch (error) {
      approvals.delete(peer.origin);
      engine.consent?.delete(new URL(peer.origin).host);
      throw error;
    }
  };
  const peerForConsent = (info: ConsentInfo) => {
    // Unknown or ambiguous hosts are never sent to the SDK consent UI.
    const matches = peers.filter(peer => new URL(peer.origin).host === info.peerOrigin);
    if (info.kind !== "network" || matches.length !== 1) throw new Error("Blocked unapproved runtime destination.");
    return matches[0];
  };
  const checkConsent = async (info: ConsentInfo) => {
    const peer = peerForConsent(info);
    await checkCurrent(peer);
    return peer;
  };
  // The SDK exposes only a host to requestConsent. Its context carries the
  // immediate caller's manifest, whose policy must also be checked before UI.
  engine._makeCtx = options => {
    const context = makeContext(options);
    const ask = context.requestConsent.bind(context);
    context.requestConsent = async info => {
      const peer = peerForConsent(info);
      if (!permitsPeer(options.manifest, peer.origin, new URL(options.base).origin !== siteOrigin)) {
        throw new Error("Blocked runtime destination by caller policy.");
      }
      return ask(info);
    };
    return context;
  };
  // The SDK queues dialogs. Recheck when a queued dialog actually opens.
  engine.onConsent = async info => {
    const peer = await checkConsent(info);
    const decision = await showConsent(info);
    if (decision !== "allow" && decision !== "always") return "decline";
    await checkCurrent(peer);
    return decision;
  };
  engine.requestConsent = async (info, composition) => {
    const peer = await checkConsent(info);
    const decision = await requestConsent(info, composition);
    if (decision === "allow") {
      await checkCurrent(peer);
      approvals.add(peer.origin);
    }
    return decision;
  };
  // Also cover cached SDK sessions, for which there may be no artifact fetch.
  engine.resolveRemote = async (ref, ...args) => {
    const url = new URL(ref, siteOrigin);
    if (url.origin !== siteOrigin) {
      const peer = peers.find(candidate => url.href === candidate.origin + "/" + candidate.name);
      if (!peer) throw new Error("Blocked runtime network outside the published bindings.");
      if (!approvals.delete(peer.origin)) throw new Error("Blocked runtime network without consent.");
      await checkCurrent(peer);
      const closeFetchScope = openFetchScope(peer, () => checkCurrent(peer));
      try {
        const session = await resolveRemote(ref, ...args);
        await checkCurrent(peer);
        return session;
      }
      finally { closeFetchScope(); }
    }
    return resolveRemote(ref, ...args);
  };
}

let installation: Promise<(engine: RuntimeEngine) => void> | undefined;
export function installRuntimeGuard(localAI = false, freeOnly=()=>false): Promise<(engine: RuntimeEngine) => void> {
  if (installation) return installation;
  installation = (async () => {
    const nativeFetch = window.fetch.bind(window);
    const siteOrigin = window.location.origin;
    const get = async (path: string) => {
      const response = await boundedResponse(await nativeFetch(siteOrigin + path, { ...publicOptions, signal: AbortSignal.timeout(6000) }));
      if (!response.ok) throw new Error("Cannot load trusted runtime configuration.");
      return response.json();
    };
    const readConfiguration = async () => {
      const [manifest, links] = await Promise.all([get("/agent-manifest.json"), get("/links.json")]);
      const bindings = links?.networks?.social_helper;
      if (links?.version!==1 || !bindings || !Array.isArray(manifest.allowed_peers)) throw new Error("Missing peer configuration.");
      const peers: Peer[] = Object.values(bindings).map(value => {
        if (typeof value !== "string") throw new Error("Invalid peer URL.");
        const url = new URL(value);
        const name = url.pathname.slice(1);
        const validScheme = url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
        if (!validScheme || url.username || url.password || url.search || url.hash || !/^[a-z0-9_-]+$/i.test(name) ||
          name.toLowerCase() === "mcp" || url.hostname.toLowerCase().split(".").includes("mcp")) throw new Error("Invalid peer destination.");
        return { origin: url.origin, name };
      });
      if (new Set(peers.map(peer => new URL(peer.origin).host)).size !== peers.length) throw new Error("Ambiguous peer destination.");
      return {manifest, peers};
    };
    const {manifest: initialManifest, peers} = await readConfiguration();
    const assertCurrent: CurrentPeerCheck = async peer => {
      const current = await readConfiguration();
      if (!permitsPeer(initialManifest, peer.origin) || !permitsPeer(current.manifest, peer.origin) ||
          !current.peers.some(value => value.origin === peer.origin && value.name === peer.name)) {
        throw new Error("Blocked runtime destination by current peer policy.");
      }
    };
    const activeFetches = new Map<string, Set<() => Promise<void>>>();
    const openFetchScope = (peer: Peer, check: () => Promise<void>) => {
      const checks = activeFetches.get(peer.origin) ?? new Set();
      checks.add(check);
      activeFetches.set(peer.origin, checks);
      return () => {
        checks.delete(check);
        if (!checks.size) activeFetches.delete(peer.origin);
      };
    };
    window.fetch = createRuntimeGuard(nativeFetch, siteOrigin, peers, localAI, async peer => {
      const checks = activeFetches.get(peer.origin);
      if (!checks?.size) throw new Error("Blocked runtime artifact without consent.");
      await Promise.all([...checks].map(check => check()));
      if (!checks.size) throw new Error("Runtime consent scope ended.");
    },freeOnly);
    return (engine: RuntimeEngine) => protectRuntimeEngine(engine, siteOrigin, peers, assertCurrent, openFetchScope);
  })().catch(error => { installation = undefined; throw error; });
  return installation;
}
