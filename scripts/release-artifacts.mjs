import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AddressRules } from "../conformance/address_rules.mjs";

export function isHostedBuild(env = process.env) {
  return ["production", "preview"].includes(env.VERCEL_ENV)
    || (env.VERCEL === "1" && env.VERCEL_ENV !== "development");
}

export function parsePeerOrigin(raw, label, hosted) {
  let url;
  try { url = new URL(raw); }
  catch { throw new Error(`${label} must be a valid origin.`); }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const nonPublic = AddressRules.isLoopbackName(host) || host.toLowerCase().endsWith(".localhost")
    || (AddressRules.ipVersion(host) !== 0 && AddressRules.classify(host).kind !== "public");
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`${label} must be an origin without credentials, path, query or fragment.`);
  }
  if (hosted ? url.protocol !== "https:" || nonPublic
    : url.protocol !== "https:" && !(url.protocol === "http:" && host === "127.0.0.1")) {
    throw new Error(`${label} must be a public HTTPS origin for hosted builds (local development allows loopback HTTP).`);
  }
  return url.origin;
}

const requiredSocialActions = ["search_verified_opportunities", "get_handoff_status", "search_scout_signals", "search_live_opportunities"];

export function validateActionProtocol(manifest) {
  if (manifest?.actions?.version !== 1) {
    throw new Error("SocialBridge runtime requires numeric actions.version=1 in agent-manifest.json.");
  }
  const tools = manifest.actions.agentTools;
  if (!Array.isArray(tools) || !tools.every(name => typeof name === "string" && name.length > 0)
    || new Set(tools).size !== tools.length || !requiredSocialActions.every(action => tools.includes(action))) {
    throw new Error("Manifest is missing the SocialBridge site actions.");
  }
}

export function validateDistinctPeerOrigins(origins) {
  if (origins.length !== 3 || new Set(origins).size !== 3) {
    throw new Error("SocialBridge requires three distinct peer origins.");
  }
}

const peerNetworkNames = {
  language_partner: "language_programs",
  support_partner: "community_support",
  backup_partner: "backup_courses",
};

function reachableSiteActions(graph, frontName) {
  const tools = new Map((graph.tools ?? []).map(tool => [tool.name, tool]));
  if (tools.size !== graph.tools?.length || !tools.get(frontName)?.instructions) {
    throw new Error("Built network has no valid front agent or contains duplicate tool names.");
  }
  const visited = new Set();
  const pending = [frontName];
  const actions = new Set();
  while (pending.length) {
    const name = pending.pop();
    if (visited.has(name)) continue;
    visited.add(name);
    const tool = tools.get(name);
    if (!tool) continue;
    if (typeof tool.toolbox === "string" && tool.toolbox.startsWith("website_")) actions.add(tool.toolbox);
    if (Array.isArray(tool.tools)) pending.push(...tool.tools);
  }
  return actions;
}

// Check the files that will actually be served, independently of Vite source
// transformation. Browser conformance still has to exercise the runtime.
export async function verifyReleaseArtifacts(directory, { hosted = false } = {}) {
  const readJson = async name => JSON.parse(await readFile(path.join(directory, name), "utf8"));
  const manifest = await readJson("agent-manifest.json");
  validateActionProtocol(manifest);
  if (manifest.peer_policy?.mode !== "closed") {
    throw new Error("SocialBridge requires a closed peer policy.");
  }
  const links = await readJson("links.json");
  const binding = links.networks?.social_helper;
  if (links.version !== 1 || !binding || Object.keys(binding).length !== 3) {
    throw new Error("Built links.json must contain three Social Helper partner bindings.");
  }
  const origins = [];
  const urls = [];
  for (const [partner, networkName] of Object.entries(peerNetworkNames)) {
    const url = new URL(binding[partner]);
    if (url.username || url.password || url.pathname !== "/" + networkName || url.search || url.hash) {
      throw new Error(`Invalid built peer binding: ${partner}.`);
    }
    origins.push(parsePeerOrigin(url.origin, partner, hosted));
    urls.push(url.href);
  }
  validateDistinctPeerOrigins(origins);
  if (!Array.isArray(manifest.allowed_peers) || manifest.allowed_peers.length !== origins.length
    || !origins.every(origin => manifest.allowed_peers.includes(origin))) {
    throw new Error("Built manifest peer allowlist does not match links.json.");
  }
  const denied = manifest.peer_policy.deny_origins ?? manifest.peer_policy.denied_origins ?? [];
  const invalidDenyRule = value => {
    try { return typeof value !== "string" || origins.includes(new URL(value).origin); }
    catch { return true; }
  };
  if (!Array.isArray(denied) || denied.some(invalidDenyRule)) {
    throw new Error("Built peer policy has inconsistent deny rules.");
  }
  const socialNetwork = await readJson("social_helper.network.json");
  const helper = socialNetwork.tools?.find(tool => tool.name === "social_helper");
  const graphPeers = helper?.tools?.filter(ref => typeof ref === "string" && /^https?:\/\//i.test(ref));
  if (!graphPeers || graphPeers.length !== urls.length
    || !urls.every(url => graphPeers.includes(url) && typeof socialNetwork.link_labels?.[url] === "string")
    || Object.keys(socialNetwork.link_labels ?? {}).length !== urls.length) {
    throw new Error("Built Social Helper graph does not match links.json.");
  }
  const actionNames = manifest.actions.agentTools.map(name => "website_" + name);
  const referencedActions = new Set();
  for (const name of ["social_helper", "openhandoff_demo"]) {
    const descriptor = manifest.networks?.find(network => network.name === name);
    if (descriptor?.hocon !== "./" + name + ".network.json") {
      throw new Error(`Built manifest does not point to the ${name} network.`);
    }
    const graph = name === "social_helper" ? socialNetwork : await readJson(name + ".network.json");
    for (const tool of graph.tools ?? []) {
      if (typeof tool.toolbox === "string" && tool.toolbox.startsWith("website_")) {
        if (!actionNames.includes(tool.toolbox)) throw new Error(`Undeclared site action: ${tool.toolbox}.`);
      }
    }
    const reachable = reachableSiteActions(graph, descriptor.front_man);
    const required = name === "social_helper"
      ? requiredSocialActions.map(action => `website_${action}`)
      : ["website_get_handoff_status"];
    if (!required.every(action => reachable.has(action))) {
      throw new Error(`The ${name} front agent has no reachable required site actions.`);
    }
    for (const action of reachable) referencedActions.add(action);
  }
  if (!actionNames.every(name => referencedActions.has(name))) {
    throw new Error("Built manifest and network site actions differ.");
  }
  for (const file of ["index.html", "runtime/index.js", "runtime/action-transport.js"]) {
    if (!(await readFile(path.join(directory, file))).length) {
      throw new Error(`Missing or empty built asset: ${file}.`);
    }
  }
  return { origins };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  await verifyReleaseArtifacts(path.join(root, "dist"), {
    hosted: isHostedBuild() || process.argv.includes("--hosted"),
  });
  console.log("SocialBridge built artifacts passed the local release checks.");
}
