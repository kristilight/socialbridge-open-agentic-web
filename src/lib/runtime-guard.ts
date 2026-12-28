import {localDirectoryChat} from "./directory-chat";
import { permitsPeer } from "./peer-policy";
// The vendored runtime uses global fetch for its public artifact loader.
// Install this application-owned boundary before boot; keep the SDK unchanged.
const artifactLimit = 1024 * 1024;
const publicOptions: RequestInit = { credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer" };
type Peer = { origin: string; name: string };
type Manifest = { allowed_peers?: string[]; networks?: Array<{ name: string; hocon: string }>; coded_tools?: unknown; actions?: unknown; mcp?: unknown; mcp_servers?: unknown };

async function boundedResponse(response: Response, limit = artifactLimit) {
  if (!response.ok) return response;
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Missing public artifact body.");
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) throw new Error("Public artifact exceeds the size limit.");
      chunks.push(new Uint8Array(value));
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally { reader.releaseLock(); }
  return new Response(new Blob(chunks), { status: response.status, statusText: response.statusText, headers: response.headers });
}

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

function validPeerGraph(value: unknown, allowedNetworks: Set<string>) {
  const graph = value as { tools?: Array<Record<string, unknown>> };
  if (!graph || !Array.isArray(graph.tools) || !graph.tools.length ||
    Object.keys(graph).some(key => !["metadata", "llm_config", "max_steps", "tools"].includes(key))) {
    throw new Error("Unsupported peer graph capabilities.");
  }
  const names = new Set(graph.tools.map(agent => agent?.name));
  if (names.size !== graph.tools.length || [...names].some(name =>
    typeof name !== "string" || !/^[a-zA-Z0-9_-]+$/.test(name) ||
    ["__proto__", "constructor", "prototype"].includes(name))) {
    throw new Error("Unsupported peer graph tools.");
  }
  for (const agent of graph.tools) {
    if (!agent || typeof agent.name !== "string" || typeof agent.instructions !== "string" || !agent.function ||
      Object.keys(agent).some(key => !["name", "function", "instructions", "tools"].includes(key)) ||
      (agent.tools !== undefined && (!Array.isArray(agent.tools) || agent.tools.some(ref =>
        typeof ref !== "string" || (!names.has(ref) && !allowedNetworks.has(ref)))))) {
      throw new Error("Unsupported peer graph tools.");
    }
  }
}

export function createRuntimeGuard(nativeFetch: typeof fetch, siteOrigin: string, peers: Peer[], localAI = false): typeof fetch {
  const peerMap = new Map(peers.map(peer => [peer.origin, peer]));
  const allowedNetworks = new Set([siteOrigin + "/social_helper", siteOrigin + "/openhandoff_demo", ...peers.map(peer => peer.origin + "/" + peer.name)]);
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString(), siteOrigin);
    const peer = peerMap.get(url.origin);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const credentials = init?.credentials ?? (input instanceof Request ? input.credentials : "same-origin");
    if (localAI && (method !== "GET" || url.origin === "http://127.0.0.1:18089" ||
        new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).has("authorization"))) {
      const request = new Request(input instanceof Request ? input : url,init);
      const auth = request.headers.get("authorization");
      if (url.href === "http://127.0.0.1:18089/v1/chat/completions" && method === "POST" && auth === "Bearer local-only") {
        return localDirectoryChat(request,nativeFetch);
      }
      throw Error("Only local inference is enabled in this session.");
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
    const response = await boundedResponse(await nativeFetch(request, { ...publicOptions, signal }));
    if (peer && url.pathname === "/agent-manifest.json" && response.ok) {
      validPeerManifest(await response.clone().json(), peer);
    } else if (peer && url.pathname.endsWith(".network.json") && response.ok) {
      validPeerGraph(await response.clone().json(), allowedNetworks);
    } else if (peer && url.pathname === "/links.json" && response.ok) {
      const links = await response.clone().json();
      if (Object.keys(links.networks ?? {}).length) throw new Error("Unexpected peer link bindings.");
    }
    return response;
  };
}

let installation: Promise<void> | undefined;
export function installRuntimeGuard(localAI = false): Promise<void> {
  if (installation) return installation;
  installation = (async () => {
    const nativeFetch = window.fetch.bind(window);
    const siteOrigin = window.location.origin;
    const get = async (path: string) => {
      const response = await boundedResponse(await nativeFetch(siteOrigin + path, { ...publicOptions, signal: AbortSignal.timeout(6000) }));
      if (!response.ok) throw new Error("Cannot load trusted runtime configuration.");
      return response.json();
    };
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
    if (new Set(peers.map(peer => peer.origin)).size !== peers.length) throw new Error("Duplicate peer origin.");
    window.fetch = createRuntimeGuard(nativeFetch, siteOrigin, peers.filter(peer => permitsPeer(manifest,peer.origin)),localAI);
  })().catch(error => { installation = undefined; throw error; });
  return installation;
}
