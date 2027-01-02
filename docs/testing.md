# Testing and evidence

[Select checks by change](#select-checks-by-change) · [Full sequence](#automated-checks) · [Release checks](#release-checks)

## Free cloud actions

Only for an explicitly scoped external model check. After an isolated build, follow the [cloud test setup](local-model.md#contest-preview). Run one case at a time with a dedicated zero-spend key. Each case opens a fresh browser, inserts a real UI draft, checks that insertion caused no inference, then verifies tool registration, raw call, returned evidence and visible answer.

- `node scripts/model-check.mjs --free-cloud --scout` checks Russian career evidence, the source date and a separate maintenance deadline.
- `node scripts/model-check.mjs --free-cloud --live --real-source` requires an actual publication title and URL from an accessible source and a topic-only GET. Empty results cannot pass.
- `node scripts/model-check.mjs --free-cloud --retraining` checks both directory records and the distinction between UNKNOWN and CONDITION_CONFLICT.

These are external checks with variable model and source availability. A failure leaves that run unverified. Keep raw cloud messages and authorization headers out of artifacts. The normal browser suite verifies draft preservation, blocked routes and no automatic submission without a key.

## Select checks by change

The browser stress run also compares seven international queries against the same five English-course results in both interface languages (114 checks total). EN9 and RU9 must rank the IMP funding route first with an explicit instruction to confirm the programme and intake. See [international model evaluation](local-model.md#international-evaluation) for separate inference checks.

Choose checks by risk. For a small fix, reproduce the failure and check the nearest unaffected case. For a feature, add type checking, the main path and a failure path. For shared architecture or dependencies, build and test affected integrations. Always cover the full affected consent, privacy and recovery contracts. Run the [full sequence](#automated-checks) for release candidates or an explicit full application check.

Combine overlapping checks after related edits. Reuse evidence only when inputs, revision, environment, scenario and data freshness still match. Record the test names, expected result, failure case, actual count, skips and command exit code. An empty selection or an import error cannot validate behavior.

| Changed area | Focused check | What to compare |
| --- | --- | --- |
| Directory language or ranking | `node scripts/search-benchmark.mjs` prints examples. `node scripts/search-stress.mjs` checks [100 cases](../scripts/search-stress.json) and writes coverage/stress/run.json. | Compare expected IDs, grades, exclusions and zero-result queries. Read the match reasons alongside pass counts. |
| Format exclusions | `node --test scripts/search-independent.test.mjs` | Check hard negative phrases across six languages and semantic candidate filtering. The cases are developer-authored regression examples. |
| Multilingual ranking | `node scripts/multilingual-500.mjs` and separately `node scripts/scout-holdout.mjs` | Compare expected IDs with the first three results in the holdout. Keep [known misses](plans/2026-12-31-international-search.md#2027-01-01--funding-references-and-follow-up-sample) visible. |
| Source comparison | `node --test scripts/evidence.test.mjs` | Check ID validation and failure handling against the [API contract](publication-search.md#source-excerpts). |
| Browser models | After a build, `node scripts/semantic-browser.mjs` for fallback. See [browser model checks](interface.md#semantic-search-and-answer-checks) for optional downloads. | Check cancellation and whether ordinary results survive failure. Separate live inference from fallback. |
| Search UI and tool parity | After a fresh build, `node scripts/search-stress.mjs --browser` on 5360 and `node scripts/ux-regression.mjs` on 5356 use Vite preview and Chrome. | Compare visible cards and action outputs. Keep coverage/stress and coverage/ux5/regression private. These use dist, unlike the source browser suites. |
| Scout and maintenance | `npm test` and `node --test scripts/refresh-scout.test.mjs scripts/scout-projects.test.mjs`. For the separate [Scout CLI](scout.md#local-discovery-queue), install its locked dependencies and run `npm --prefix tools/scout test` for review and monitoring. | Distinguish the published index from the [private observation queue](scout.md#source-review-pilot). A queue run does not approve data. |
| Publication handler | `node --test scripts/search-api.test.mjs` plus client Vitest cases | Validate fixed topics, malformed inputs, unavailable providers, oversized replies and RSS dates with fixtures. A live probe is separate. |
| [OpenHandoff package](../packages/openhandoff/README.md) | `npm run check:openhandoff` | Workspace tests, archive allowlist, offline external install, example and strict TypeScript under NodeNext and Bundler. The [package workflow](../.github/workflows/openhandoff.yml) runs separately from the release build. |
| Recovery | `node --test packages/openhandoff/index.test.mjs scripts/demo-receipts.test.mjs` then browser scenarios | Compare the first claim with concurrent and stale attempts, lost responses and verification failures. |
| Agent protocol and model evidence | `node --test scripts/genuine-trace.test.mjs`, `npm run test:runtime`, then the applicable [model checks](local-model.md) | A trace validator unit test, scripted turn, bounded selection and genuine completion provide different evidence. |
| Local style | Inspect the changed selector and affected states in context. | Check contrast, focus and adjacent elements. Expand coverage for shared styles. |
| Shared visual and interaction changes | `npm run test:design`, `npm run test:browser`, [manual review](#manual-browser-review) | Compare EN/RU at 390 and 1280 px, keyboard, announcements, focus return, contrast and native zoom. Include 320, 768 and 1440 px for broader review. |
| Release bindings | `node --test scripts/release-config.test.mjs`, build and [release checks](#release-checks) | Compare source defaults, generated JSON, dist and deployed responses separately. |

For a Markdown-only change, reread affected sections, resolve relative paths and anchors, check commands against [package scripts](../package.json), review new files separately and run `git diff --check`. A build is unnecessary for that scope.

## Automated checks

The browser suite uses synthetic evidence to check 403 responses for direct, raw and filesystem requests. Its plan test exercises blocked writes, bilingual prompts and keyboard expansion. The root Vitest command excludes isolated copies under coverage. The Node suite does not install or run the separate Scout package. For browser selection, `BROWSER_CASE` matches a case-sensitive substring. An unmatched filter fails the run. Clear it for the complete suite. Run browser, runtime and conformance commands sequentially because they can share peer ports.

Use an isolated copy of the exact inputs, including any local additions. Record the revision, local differences and environment. Run `npm ci`, `npm test`, `npm run test:node`, then `npm run build` with local defaults. Run browser commands separately on free ports. Stop only your own servers.

**Generated files.** The dev and dev:local launchers, build, model handoff and demo:rehearse scripts run [configure-peers.mjs](../scripts/configure-peers.mjs). Local `conformance` and `conformance:files` also run it when given neither a URL nor `--dist`. Compare `public/agent-manifest.json`, `public/social_helper.network.json` and `public/links.json` before and after. Keep browser captures and traces private. Use a fresh output location or preserve earlier runs first.

Both browser suites use playwright-core with installed Chrome in isolated contexts.

| Command | Evidence |
|---|---|
| `npm run test:browser` | Ports 5188 and 4174–4176. EN/RU tool parity, axe checks, keyboard focus, 320–1440 px, 200% CSS zoom, saved links, cancellation, recovery, competing tabs and separate adapter calls and acceptances. Local captures go to coverage/after. |
| `npm run test:runtime` | [Scripted model transport](runtime-check.md) exercises the runtime and peer graph. Model inference remains a separate check. |

CSS zoom is a reflow probe. Repeat with native browser zoom, a screen reader and physical touch devices before making accessibility claims. The files-only checker skips mandatory page checks and can exit 1. Scripted checks skip real-model evaluation.


| Command | Scope |
|---|---|
| `npm run test` | Vitest files named with .vitest.test.ts, including OpenHandoff, search, Scout, local chat, live API client, peer policy and runtime guard. |
| `npm run test:node` | Node built-in .test.mjs suites under packages, src, scripts and tests, including ledger, peer HTTP fixtures, release configuration, trace validation and source tooling. |
| `npm run build` | TypeScript, Vite build and validation of the actual `dist` action protocol, peer bindings and runtime assets. |
| `npm run conformance` | Organizer's vendored full checker in scripted browser mode. It starts Vite and the three peer fixtures in-process; Chrome/Chromium must be available. |
| `npm run conformance:files` | Organizer's published-file checks without Chrome. This does not settle browser-only grounded-action checks. |
| `npm run conformance:dist` | Tests the existing local build on port 5197 and starts local peers if configured. Record any skipped checks separately. |
| `npm run conformance:dist -- --hosted` | Checks an existing hosted-configured build on loopback port 5197 without rebuilding or rewriting peer links. Requires Chrome/Chromium. |

OpenHandoff tests cover consent gating, duplicate preparation, unknown outcome, inability to retry without evidence, verified receipt, confirmed absence, separate retry approval, proof validation, persistence restoration, and a pre-send failure. Peer tests cover unapproved origins, exact network selection, malformed or unmarked catalogues, HTTP errors, credential omission and the three-site integration path. Opportunity-search tests cover real-source matching, explicit caveats for unconfirmed prices in a “free” query, support discovery, source links and explicit non-simulation labels.

See [design checks](interface.md#verification), [real inference](local-model.md), [peer recovery](peer-handoff.md) and [source review](scout.md#source-review-pilot) for scenario-specific checks.

## Handoff regression checks

The browser cases “revoked non-send blocks an open alternative” and “corrupt success cannot reach UI or handoff status” exercise rejection before dispatch and rejection during restoration. Pair them with “upgrade not sent and consent for alternative” to verify that the authorized flow still works. The package test “replacement claim rechecks original inside the transaction” changes the source after the new consent.

Run the [configured graph test](../scripts/release-config.test.mjs) and [answer comparisons](../scripts/genuine-trace.test.mjs) with `node --test scripts/release-config.test.mjs scripts/genuine-trace.test.mjs`. For conformance, include the [reference runtime](../skills/agentify-website/runtime/) in the isolated copy as well as [browser assets](../public/runtime/).

In `npm run test:browser`, look for “upgrade not sent and consent for alternative”, both “Handoff status” cases, H1 (lost response and double click), H2 and H3. Confirm that dismissing the alternative preserves the original operation, a confirmed replacement uses a new ID and key, and losing absence evidence blocks retry. In `npm run test:model:handoff`, compare both [local cases](peer-handoff.md#reproduce-the-evidence) with the peer cases. Check that the model reports the tool decision for each receipt without converting a general notice into a condition. Scripted conformance does not exercise that model judgment.

## Reliability measure

For each [simulation](../README.md#reliability-scenarios), compare the original operation, key, attempt count, transition events, proof, provider and receipt. Count successful claims, adapter entries, requests sent and accepted records independently. A ledger row alone cannot establish those counts.

Report actual command output and counts after each run; do not describe these fixtures as production reliability statistics. The test count is determined by the current suite output. A test harness cannot prove the behavior of an unintegrated external provider.

## Manual browser review

After `npm run dev`:

1. Open at desktop width and on a narrow/mobile viewport. Switch EN/RU; check focus visibility, labels, contrast, keyboard use and reduced-motion behavior.
2. Search the official-source directory for “free English in Vilnius” and “social support Vilnius.” Confirm that results show provider links, checked dates and any unknown intake/schedule details; open each original source.
3. Use **Test demo agent sites** separately. Decline once and verify no peer lookup occurs; approve once and confirm separate, explicitly simulated peer origins and partial-results behavior.
4. Inspect the network manifest, network JSON and each fictional peer manifest/catalog in browser tabs.
5. Run each handoff scenario from **Run simulated handoff**. For a committed-but-lost response, confirm the fixture record is found before any retry is available. For provider-without-verifier, leave it `outcome_unknown`.
6. Open the official runtime settings and check BYOK instructions. A model key is optional for the local search and simulated flows.
7. Run organizer browser-level conformance when Chrome is available. On hosts that cannot launch Chrome, record that limitation separately; a files-only result is not a full pass.

The source directory is a dated snapshot of public information. No live seat availability, individual eligibility, real registration or service outcome is tested by this repository.

## Release checks

Check the existing production-configured `dist` with `npm run conformance:dist -- --hosted` before deployment. An explicit `--hosted` check rejects loopback and other explicit non-public peer origins. The post-build and preview checks complement the organizer checker; they do not prove that a hostname resolves publicly or that the deployed site runs a genuine model.

Check the exact public URL again with `node scripts/conformance.mjs https://your-app.example/`. This is a read-only check of the target and leaves local peer configuration unchanged. The page and all four published manifests must correspond to the tested build. In particular, the host manifest needs numeric `actions.version` set to 1 for the bundled action transport. Confirm P1, P3, P5 and P6 separately and record any skipped checks. The wrapper uses scripted transport even with a public URL. Complete the [separate organizer check](competition-research.md) and inspect real model evidence before reporting release readiness.
