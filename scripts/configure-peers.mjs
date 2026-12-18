import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const production = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
const defaults = production && process.env.VERCEL === "1" ? null : {
  language: "http://127.0.0.1:4174",
  support: "http://127.0.0.1:4175",
  backup: "http://127.0.0.1:4176",
};
function origin(name, fallback) {
  const raw = process.env[name] || fallback;
  if (!raw) throw new Error(`${name} is required for a production build; deploy that peer site first, then set its HTTPS origin.`);
  const parsed = new URL(raw);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && parsed.hostname === "127.0.0.1")) throw new Error(`${name} must be an HTTPS origin (loopback HTTP is allowed for local development).`);
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) throw new Error(`${name} must contain only an origin, without a path, query or fragment.`);
  return parsed.origin;
}
const peers = {
  language: origin("SOCIALBRIDGE_LANGUAGE_ORIGIN", defaults?.language),
  support: origin("SOCIALBRIDGE_SUPPORT_ORIGIN", defaults?.support),
  backup: origin("SOCIALBRIDGE_BACKUP_ORIGIN", defaults?.backup),
};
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
manifest.allowed_peers = [...new Set(Object.values(peers))];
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
  "website_get_handoff_status",
  "eligibility_assessor",
  ...Object.values(partnerUrls),
];
await Promise.all([
  writeFile(linksPath, `${JSON.stringify(links, null, 2)}\n`),
  writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`),
  writeFile(networkPath, `${JSON.stringify(network, null, 2)}\n`),
]);
console.log(`SocialBridge peer links configured (${production ? "production" : "local"}).`);
