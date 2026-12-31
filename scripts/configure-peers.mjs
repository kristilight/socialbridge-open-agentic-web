import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isHostedBuild, parsePeerOrigin, validateActionProtocol, validateDistinctPeerOrigins } from "./release-artifacts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const hosted = isHostedBuild();
const defaults = hosted ? null : {
  language: "http://127.0.0.1:4174",
  support: "http://127.0.0.1:4175",
  backup: "http://127.0.0.1:4176",
};
function origin(name, fallback) {
  const raw = process.env[name] || fallback;
  if (!raw) throw new Error(`${name} is required for a hosted build. Set the public HTTPS peer origin.`);
  return parsePeerOrigin(raw, name, hosted);
}
const peers = {
  language: origin("SOCIALBRIDGE_LANGUAGE_ORIGIN", defaults?.language),
  support: origin("SOCIALBRIDGE_SUPPORT_ORIGIN", defaults?.support),
  backup: origin("SOCIALBRIDGE_BACKUP_ORIGIN", defaults?.backup),
};
validateDistinctPeerOrigins(Object.values(peers));
const linksPath = path.join(root, "public/links.json");
const manifestPath = path.join(root, "public/agent-manifest.json");
const networkPath = path.join(root, "public/social_helper.network.json");
const links = JSON.parse(await readFile(linksPath, "utf8"));
links.networks.social_helper = {
  language_partner: `${peers.language}/language_programs`,
  support_partner: `${peers.support}/community_support`,
  backup_partner: `${peers.backup}/backup_courses`,
};
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
validateActionProtocol(manifest);
manifest.allowed_peers = Object.values(peers);
const network = JSON.parse(await readFile(networkPath, "utf8"));
const partnerUrls = {
  language_partner: `${peers.language}/language_programs`,
  support_partner: `${peers.support}/community_support`,
  backup_partner: `${peers.backup}/backup_courses`,
};
network.link_labels = {
  [partnerUrls.language_partner]: "Northstar Language Cooperative (simulated agent site)",
  [partnerUrls.support_partner]: "Welcome Desk Vilnius (simulated agent site)",
  [partnerUrls.backup_partner]: "Open Routes Learning Circle (simulated agent site)",
};
network.tools.find((agent) => agent.name === "social_helper").tools = [
  "website_search_verified_opportunities",
  "website_search_live_opportunities",
  "website_search_scout_signals",
  "website_get_handoff_status",
  "eligibility_assessor",
  ...Object.values(partnerUrls),
];
await Promise.all([
  writeFile(linksPath, `${JSON.stringify(links, null, 2)}\n`),
  writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`),
  writeFile(networkPath, `${JSON.stringify(network, null, 2)}\n`),
]);
console.log(`SocialBridge peer links configured (${hosted ? "hosted" : "local"}).`);
