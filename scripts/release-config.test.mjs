import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { verifyReleaseArtifacts } from "./release-artifacts.mjs";

const origins = {
  SOCIALBRIDGE_LANGUAGE_ORIGIN: "https://language.example",
  SOCIALBRIDGE_SUPPORT_ORIGIN: "https://support.example",
  SOCIALBRIDGE_BACKUP_ORIGIN: "https://backup.example",
};
const fixtureNames = ["agent-manifest.json", "links.json", "social_helper.network.json"];

async function configure(t, overrides = {}, changeManifest) {
  const parent = path.resolve(tmpdir());
  const root = await mkdtemp(path.join(parent, "socialbridge-release-test-"));
  t.after(async () => {
    assert.equal(path.dirname(root), parent);
    assert.ok(path.basename(root).startsWith("socialbridge-release-test-"));
    await rm(root, { recursive: true, force: true });
  });
  await mkdir(path.join(root, "scripts"));
  await mkdir(path.join(root, "conformance"));
  await mkdir(path.join(root, "public"));
  for (const name of ["configure-peers.mjs", "release-artifacts.mjs"]) {
    await writeFile(path.join(root, "scripts", name), await readFile(new URL("./" + name, import.meta.url)));
  }
  await writeFile(path.join(root, "conformance/address_rules.mjs"),
    await readFile(new URL("../conformance/address_rules.mjs", import.meta.url)));
  for (const name of fixtureNames) {
    const data = JSON.parse(await readFile(new URL("../public/" + name, import.meta.url), "utf8"));
    if (name === "agent-manifest.json" && changeManifest) changeManifest(data);
    await writeFile(path.join(root, "public", name), JSON.stringify(data));
  }
  const env = { ...process.env };
  for (const name of ["VERCEL", "VERCEL_ENV", "NODE_ENV", ...Object.keys(origins)]) delete env[name];
  const result = spawnSync(process.execPath, ["scripts/configure-peers.mjs"], {
    cwd: root, env: { ...env, ...overrides }, encoding: "utf8",
  });
  assert.ifError(result.error);
  const manifest = JSON.parse(await readFile(path.join(root, "public/agent-manifest.json"), "utf8"));
  const links = JSON.parse(await readFile(path.join(root, "public/links.json"), "utf8"));
  return { ...result, manifest, links, directory: path.join(root, "public") };
}

test("configured Social Helper distinguishes absence from a blocked preflight retry", async t => {
  const result = await configure(t, origins);
  assert.equal(result.status, 0);
  const graph = JSON.parse(await readFile(path.join(result.directory, "social_helper.network.json"), "utf8"));
  const { instructions, tools } = graph.tools.find(tool => tool.name === "social_helper");
  assert(tools.includes("website_get_handoff_status"));
  for (const [proof, disposition, condition] of [
    ["absence", "requires_confirmation", "retryCondition"],
    ["not_sent", "blocked", "alternativeCondition"],
  ]) {
    const rule = instructions.split(". ").filter(sentence => sentence.includes("proofKind=" + proof));
    assert.equal(rule.length, 1, "Missing or ambiguous rule for " + proof);
    assert(rule[0].includes("retryDisposition=" + disposition));
    assert(rule[0].includes(condition));
  }
  assert.doesNotMatch(instructions, /requires_confirmation means verified absence or non-send/i);
});

test("hosted preview requires all peer origins", async t => {
  const result = await configure(t, { VERCEL: "1", VERCEL_ENV: "preview" });
  assert.notEqual(result.status, 0, "missing origins must fail before deployment");
});

test("hosted production rejects explicit loopback peers", async t => {
  for (const url of ["http://127.0.0.1:4174", "https://127.0.0.1:4174",
    "https://localhost:4174", "https://[::1]:4174", "https://192.168.1.1"]) {
    const result = await configure(t, {
      VERCEL: "1", VERCEL_ENV: "production", ...origins,
      SOCIALBRIDGE_LANGUAGE_ORIGIN: url,
    });
    assert.notEqual(result.status, 0, url);
    assert.match(result.stderr, /public HTTPS origin/);
  }
});

test("configured peers must have distinct origins", async t => {
  const result = await configure(t, {
    ...origins, SOCIALBRIDGE_SUPPORT_ORIGIN: origins.SOCIALBRIDGE_LANGUAGE_ORIGIN,
  });
  assert.notEqual(result.status, 0);
});

test("peer origins must not contain credentials", async t => {
  const result = await configure(t, {
    ...origins, SOCIALBRIDGE_LANGUAGE_ORIGIN: "https://fixture:fixture@language.example",
  });
  assert.notEqual(result.status, 0);
});

test("a missing or invalid actions protocol prevents an unusable release", async t => {
  for (const version of [undefined, "1", 2]) {
    const result = await configure(t, { ...origins }, manifest => {
      manifest.actions.version = version;
    });
    assert.notEqual(result.status, 0, "unsupported protocol must fail before build");
    assert.match(result.stderr, /numeric actions.version=1/);
  }
});

test("local build preserves three independent loopback peers", async t => {
  const result = await configure(t, { NODE_ENV: "production" });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.manifest.allowed_peers, [
    "http://127.0.0.1:4174", "http://127.0.0.1:4175", "http://127.0.0.1:4176",
  ]);
});

test("hosted preview configures three HTTPS peers consistently", async t => {
  const result = await configure(t, { VERCEL: "1", VERCEL_ENV: "preview", ...origins });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.manifest.allowed_peers, Object.values(origins));
  assert.deepEqual(Object.values(result.links.networks.social_helper).map(url => new URL(url).origin),
    Object.values(origins));
});

async function staticFixture(t, local = false) {
  const result = await configure(t, local ? {} : { ...origins, VERCEL_ENV: "production" });
  assert.equal(result.status, 0, result.stderr);
  const directory = result.directory;
  await mkdir(path.join(directory, "runtime"));
  for (const [source, destination] of [
    ["../index.html", "index.html"],
    ["../public/openhandoff_demo.network.json", "openhandoff_demo.network.json"],
    ["../public/runtime/index.js", "runtime/index.js"],
    ["../public/runtime/action-transport.js", "runtime/action-transport.js"],
  ]) {
    await writeFile(path.join(directory, destination), await readFile(new URL(source, import.meta.url)));
  }
  return directory;
}

async function editJson(directory, name, edit) {
  const file = path.join(directory, name);
  const content = JSON.parse(await readFile(file, "utf8"));
  edit(content);
  await writeFile(file, JSON.stringify(content));
}

test("release artifact check accepts the consistent static hosted contract", async t => {
  const directory = await staticFixture(t);
  assert.deepEqual((await verifyReleaseArtifacts(directory, { hosted: true })).origins,
    Object.values(origins));
});

test("release artifact check rejects the old two-action contract", async t => {
  const directory = await staticFixture(t);
  await editJson(directory, "agent-manifest.json", manifest => {
    manifest.actions.agentTools = ["search_verified_opportunities", "get_handoff_status"];
  });
  await editJson(directory, "social_helper.network.json", graph => {
    const removed = ["website_search_scout_signals", "website_search_live_opportunities"];
    graph.tools = graph.tools.filter(tool => !removed.includes(tool.name));
    for (const tool of graph.tools) if (tool.tools) tool.tools = tool.tools.filter(name => !removed.includes(name));
  });
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /missing the SocialBridge site actions/);
});

test("release artifact check rejects stale protocol and a missing runtime asset", async t => {
  const directory = await staticFixture(t);
  await editJson(directory, "agent-manifest.json", manifest => { delete manifest.actions.version; });
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /numeric actions.version=1/);
  await editJson(directory, "agent-manifest.json", manifest => { manifest.actions.version = 1; });
  await writeFile(path.join(directory, "runtime", "action-transport.js"), "");
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /empty built asset/);
});

test("release artifact check detects conflicting allowlists, graph URLs and tools", async t => {
  const directory = await staticFixture(t);
  await editJson(directory, "agent-manifest.json", manifest => { manifest.allowed_peers.pop(); });
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /allowlist/);
  await editJson(directory, "agent-manifest.json", manifest => { manifest.allowed_peers = Object.values(origins); });
  await editJson(directory, "social_helper.network.json", graph => {
    graph.tools.find(tool => tool.name === "social_helper").tools.push("https://unexpected.example/network");
  });
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /graph does not match/);
  await editJson(directory, "social_helper.network.json", graph => {
    graph.tools.find(tool => tool.name === "social_helper").tools.pop();
    graph.tools.find(tool => tool.name === "website_search_verified_opportunities").toolbox = "website_unapproved";
  });
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /Undeclared site action/);
});

test("an existing local artifact cannot be treated as a hosted release", async t => {
  const directory = await staticFixture(t, true);
  await verifyReleaseArtifacts(directory);
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /public HTTPS origin/);
});

test("release artifact check requires closed peer policy and compatible deny rules", async t => {
  const directory = await staticFixture(t);
  await editJson(directory, "agent-manifest.json", manifest => { manifest.peer_policy.mode = "open"; });
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /closed peer policy/);
  await editJson(directory, "agent-manifest.json", manifest => {
    manifest.peer_policy.mode = "closed";
    manifest.peer_policy.deny_origins = [origins.SOCIALBRIDGE_LANGUAGE_ORIGIN];
  });
  await assert.rejects(verifyReleaseArtifacts(directory, { hosted: true }), /deny rules/);
});

test("declared but unreachable site actions do not qualify as a release", async t => {
  const socialDirectory = await staticFixture(t);
  await editJson(socialDirectory, "social_helper.network.json", graph => {
    const front = graph.tools.find(tool => tool.name === "social_helper");
    front.tools = front.tools.filter(ref => !ref.startsWith("website_"));
  });
  await assert.rejects(verifyReleaseArtifacts(socialDirectory, { hosted: true }), /reachable.*site actions/);
  const handoffDirectory = await staticFixture(t);
  await editJson(handoffDirectory, "openhandoff_demo.network.json", graph => {
    graph.tools.find(tool => tool.name === "openhandoff_guide").tools = [];
  });
  await assert.rejects(verifyReleaseArtifacts(handoffDirectory, { hosted: true }), /reachable.*site actions/);
});
