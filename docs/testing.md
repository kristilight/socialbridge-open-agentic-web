# Testing and evidence

## Automated checks

| Command | Scope |
|---|---|
| `npm run test` | Vitest state-machine and public-peer boundary unit tests. |
| `npm run test:node` | Node built-in tests for OpenHandoff, three separate peer HTTP origins, manifest/network/catalogue fetch, and failure cases. |
| `npm run build` | Strict TypeScript project check followed by Vite production build. |
| `npm run conformance` | Organizer's vendored full checker in scripted browser mode. It starts Vite and the three peer fixtures in-process; Chrome/Chromium must be available. |
| `npm run conformance:files` | Organizer's published-file checks without Chrome. This does not settle browser-only grounded-action checks. |

OpenHandoff tests cover consent gating, duplicate preparation, unknown outcome, inability to retry without evidence, verified receipt, confirmed absence, separate retry approval, proof validation, persistence restoration, and a pre-send failure. Peer tests cover unapproved origins, exact network selection, malformed or unmarked catalogues, HTTP errors, credential omission and the three-site integration path.

## Reliability measure

The deterministic demo records each operation ID, idempotency key, attempt count, transition event, proof type, provider, timestamp and displayed receipt in the local ledger. Its demo scenarios include one success path; one committed write with a dropped response; one timeout followed by verified absence; one provider without a verifier; one pre-send failure and alternative provider; and a partial peer-network outage.

Report actual command output and counts after each run; do not describe these fixtures as production reliability statistics. The test count is determined by the current suite output. A test harness cannot prove the behavior of an unintegrated external provider.

## Manual browser review

After `npm run dev`:

1. Open at desktop width and on a narrow/mobile viewport. Switch EN/RU; check focus visibility, labels, contrast, keyboard use and reduced-motion behavior.
2. Open the public-provider consent dialog; decline once and verify no peer lookup occurs. Approve once and confirm separate partner origins and partial-results behavior.
3. Inspect the network manifest, network JSON and each partner manifest/catalog in browser tabs.
4. Run each handoff scenario. For a committed-but-lost response, confirm the record is found before any retry button appears. For provider-without-verifier, leave it `outcome_unknown`.
5. Open the official runtime settings, check BYOK instructions, then use a disposable low-limit key only if you choose to exercise a live model. No real key is required to run the deterministic flow.
6. Run organizer browser-level conformance when Chrome is available. On hosts that cannot launch Chrome, record that limitation separately; a files-only result is not a full pass.

No live availability, real eligibility, real registration or service outcome is tested by this repository.

## Current verification run

On 18 Dec 2026, `npm run test` passed 5/5 Vitest tests, `npm run test:node` passed 12/12 Node tests, and `npm run build` completed the TypeScript check and Vite production build. The organizer's latest published-file checks passed S1, M1–M5, L1, N1–N12, F1 and R1, including both networks, three peer URLs, grounded site actions, CORS and runtime loading. Its full command exited 1 because the scripted page checker could not start Chrome (Windows Crashpad: “crash server failed to launch”, exit code 4294930433); the checker therefore settled nothing about browser execution. Treat this as a blocked browser check, not a full conformance pass. Retry on a host where the organizer's Chrome/Chromium runner starts successfully before submission.
