import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";

const root = resolve(import.meta.dirname, "..");
const source = join(root, "packages/openhandoff");
// npm 10 truncates local tarball paths at a URL fragment in some Windows sandboxes.
const temp = process.platform === "win32" && tmpdir().includes("#")
  ? join(homedir(), "AppData", "Local", "Temp") : tmpdir();
const cwd = mkdtempSync(join(temp, "openhandoff-consumer-"));
assert(!realpathSync(cwd).startsWith(realpathSync(root)));
const run = (...args) => execFileSync(process.execPath, args, {
  cwd, encoding: "utf8", env: { ...process.env, NODE_PATH: "" },
});
const npm = (...args) => run(process.env.npm_execpath, ...args,
  "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--workspaces=false");
const name = "@socialbridge/openhandoff";
const installed = join(cwd, "node_modules", name);
const files = ["LICENSE", "README.md", "example.mjs", "index.d.mts", "index.d.ts", "index.mjs", "package.json"];
writeFileSync(join(cwd, "package.json"), JSON.stringify({ private: true, type: "module" }));
const [pack] = JSON.parse(npm("pack", source, "--json"));
assert.deepEqual(pack.files.map(file => file.path).sort(), files);
npm("install", "./" + pack.filename);
assert.equal(realpathSync(installed), join(realpathSync(cwd), "node_modules", name));
for (const file of files) {
  assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(source, file)), file);
}
const lock = JSON.parse(readFileSync(join(cwd, "package-lock.json"), "utf8"));
assert.deepEqual(Object.keys(lock.packages).sort(), ["", "node_modules/" + name]);
assert.deepEqual(JSON.parse(run("--input-type=module", "-e",
  'import * as api from "@socialbridge/openhandoff"; console.log(JSON.stringify(Object.keys(api)))')),
  ["HandoffError", "OperationLedger", "createIndexedDbStorage"]);
copyFileSync(join(installed, "example.mjs"), join(cwd, "example.mjs"));
console.log(pack.filename, files.length, "files. External example:", run("example.mjs").trim());

// The same suite resolves the package self-reference in the workspace and
// the installed public entry point here. No source entry point is copied.
copyFileSync(join(source, "index.test.mjs"), join(cwd, "index.test.mjs"));
const report = run("--test", "--test-reporter=tap", "index.test.mjs");
assert.match(report, /^# pass [1-9]\d*$/m);
assert.match(report, /^# skipped 0$/m);
console.log("Installed ledger:", report.match(/^# pass \d+/m)[0]);

writeFileSync(join(cwd, "consumer.mts"), `
import { OperationLedger, HandoffError, createIndexedDbStorage,
  type AtomicStorage, type CreateOperation, type Operation, type OperationState, type Proof
} from "@socialbridge/openhandoff";
const storage: AtomicStorage = createIndexedDbStorage("demo");
const input: CreateOperation = { provider: "demo", serviceId: "test", request: {} };
const ledger = new OperationLedger(storage);
const op: Operation = await ledger.create(input);
const state: OperationState = op.state;
const proof: Proof | undefined = op.proof;
new HandoffError("TEST", state);
// @ts-expect-error a service identifier is required
ledger.create({ provider: "demo", request: {} });
`);
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
for (const mode of ["NodeNext", "Bundler"]) {
  run(tsc, "--strict", "--noEmit", "--target", "ES2022", "--module",
    mode === "Bundler" ? "ESNext" : "NodeNext", "--moduleResolution", mode, "consumer.mts");
  console.log("Public declarations passed:", mode);
}
