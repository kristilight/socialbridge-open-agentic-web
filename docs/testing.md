# Testing and evidence

## Automated checks

Run `npm ci` and `npm run build` with local defaults first. Stop the development servers to free their ports. Run browser commands separately. Both browser suites use playwright-core with installed Chrome in isolated contexts.

| Command | Evidence |
|---|---|
| `npm run test:browser` | EN/RU tool parity, axe checks, keyboard focus, 320–1440 px, 200% CSS zoom, saved links, cancellation, recovery, competing tabs and separate adapter calls and acceptances. Local captures go to coverage/after. |
| `npm run test:runtime` | [Scripted model transport](runtime-check.md) exercises the runtime and peer graph. Model inference remains a separate check. |

CSS zoom is a reflow probe. Repeat with native browser zoom, a screen reader and physical touch devices before making accessibility claims. The files-only checker skips mandatory page checks and can exit 1. Scripted checks skip real-model evaluation.


| Command | Scope |
|---|---|
| `npm run test` | Vitest OpenHandoff state-machine, public-peer boundary, and official-source search unit tests. |
| `npm run test:node` | Node built-in tests for OpenHandoff, three separate peer HTTP origins, manifest/network/catalogue fetch, and failure cases. |
| `npm run build` | TypeScript, Vite build and validation of the actual `dist` action protocol, peer bindings and runtime assets. |
| `npm run conformance` | Organizer's vendored full checker in scripted browser mode. It starts Vite and the three peer fixtures in-process; Chrome/Chromium must be available. |
| `npm run conformance:files` | Organizer's published-file checks without Chrome. This does not settle browser-only grounded-action checks. |
| `npm run conformance:dist -- --hosted` | Checks an existing hosted-configured build on loopback port 5197 without rebuilding or rewriting peer links. Requires Chrome/Chromium. |

OpenHandoff tests cover consent gating, duplicate preparation, unknown outcome, inability to retry without evidence, verified receipt, confirmed absence, separate retry approval, proof validation, persistence restoration, and a pre-send failure. Peer tests cover unapproved origins, exact network selection, malformed or unmarked catalogues, HTTP errors, credential omission and the three-site integration path. Opportunity-search tests cover real-source matching, explicit caveats for unconfirmed prices in a “free” query, support discovery, source links and explicit non-simulation labels.

## Reliability measure

The deterministic demo records each operation ID, idempotency key, attempt count, transition event, proof type, provider, timestamp and displayed receipt in the local ledger. Its demo scenarios include one success path; one committed write with a dropped response; one timeout followed by verified absence; one provider without a verifier; one pre-send failure and alternative provider; and a partial peer-network outage.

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

Check the exact public URL again with `node scripts/conformance.mjs https://your-app.example/`. This is a read-only check of the target and leaves local peer configuration unchanged. The page and all four published manifests must correspond to the tested build. In particular, the host manifest needs numeric `actions.version` set to 1 for the bundled action transport. Confirm P1, P3 and P6 separately and record any skipped checks. A local pass cannot establish the status of a deployment.
