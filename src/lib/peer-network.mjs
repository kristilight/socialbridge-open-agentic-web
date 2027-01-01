const requestOptions = { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", cache: "no-store" };

export async function boundedResponse(response, limit = 1024 * 1024) {
  if (!response.ok) return response;
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Missing public artifact body.");
  const chunks = [];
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

/**
 * Fetch a public agent's manifest, resolved network and synthetic catalogue after the
 * caller has obtained consent. The URL and final network name are checked before use.
 * Public strings stay data; this module never evaluates a peer's instructions or code.
 */
export async function fetchPeerArtifacts({ url, allowlistedOrigins, fetchImpl = globalThis.fetch, signal, timeoutMs = 6000 }) {
  if (typeof fetchImpl !== "function") throw new Error("Fetch is unavailable in this browser.");
  const peerUrl = new URL(url);
  const deadline = AbortSignal.timeout(timeoutMs);
  const scope = signal ? AbortSignal.any([signal, deadline]) : deadline;
  scope.throwIfAborted();
  if (peerUrl.username || peerUrl.password || (peerUrl.protocol==="http:" && !["localhost","127.0.0.1","[::1]"].includes(peerUrl.hostname))) throw new Error("Untrusted peer address.");
  if (!new Set(["https:", "http:"]).has(peerUrl.protocol)) throw new Error("Peer URLs must use HTTP or HTTPS.");
  if (!allowlistedOrigins.includes(peerUrl.origin)) throw new Error(`Peer origin is not allow-listed: ${peerUrl.origin}`);
  const networkName = peerUrl.pathname.split("/").filter(Boolean).at(-1);
  if (!networkName || !/^[a-z0-9_-]+$/i.test(networkName)) throw new Error("Peer URL must end in a network name.");
  const get = async (path) => {
    const response = await fetchImpl(new URL(path, `${peerUrl.origin}/`), {
      ...requestOptions,
      signal: scope,
    });
    if (!response.ok) throw new Error(`Peer resource returned HTTP ${response.status}: ${path}`);
    return (await boundedResponse(response)).json();
  };
  const [manifest, network, catalog] = await Promise.all([
    get("/agent-manifest.json"),
    get(`/${networkName}.network.json`),
    get("/catalog.json"),
  ]);
  if (!manifest || !Array.isArray(manifest.networks) || !manifest.networks.some((entry) => entry?.name === networkName)) {
    throw new Error("Peer manifest has no exact match for the requested network.");
  }
  if (!network || !Array.isArray(network.tools) || !network.tools.length || network.tools.some((agent) => !agent?.function?.description || typeof agent.instructions !== "string")) {
    throw new Error("Peer network definition is not a readable agent graph.");
  }
  if (!catalog || typeof catalog.notice !== "string" || !/simulat/i.test(catalog.notice) || typeof catalog.updatedAt !== "string" || !Number.isFinite(Date.parse(catalog.updatedAt)) || !Array.isArray(catalog.opportunities)) {
    throw new Error("Peer catalogue is missing a simulation label, update date or entries.");
  }
  const opportunities = catalog.opportunities.filter(isPublicOpportunity);
  if (opportunities.length !== catalog.opportunities.length) throw new Error("Peer catalogue contains an invalid entry.");
  return {
    networkName,
    origin: peerUrl.origin,
    organization: String(manifest.brand || catalog.organization || networkName),
    notice: catalog.notice,
    updatedAt: catalog.updatedAt,
    opportunities,
    fetchedAt: new Date().toISOString(),
  };
}

export function isPublicOpportunity(value) {
  if (!value || typeof value !== "object") return false;
  const entry = value;
  return ["id", "provider", "category", "title", "place", "schedule", "duration", "cost", "language", "source", "updated", "agent"].every((field) => typeof entry[field] === "string" && entry[field].length > 0 && entry[field].length <= 220)
    && Array.isArray(entry.criteria)
    && entry.criteria.length <= 12
    && entry.criteria.every((item) => typeof item === "string" && item.length <= 200)
    && Number.isInteger(entry.capacity)
    && entry.capacity >= 0
    && typeof entry.confidence === "string" && entry.confidence.length <= 500;
}
