# Testing and evidence

## Automated checks

| Command | Scope |
|---|---|
| `npm run test` | Vitest OpenHandoff state-machine, public-peer boundary, and official-source search unit tests. |
| `npm run test:node` | Node built-in tests for OpenHandoff, three separate peer HTTP origins, manifest/network/catalogue fetch, and failure cases. |
| `npm run build` | Strict TypeScript project check followed by Vite production build. |
| `npm run conformance` | Organizer's vendored full checker in scripted browser mode. It starts Vite and the three peer fixtures in-process; Chrome/Chromium must be available. |
| `npm run conformance:files` | Organizer's published-file checks without Chrome. This does not settle browser-only grounded-action checks. |

OpenHandoff tests cover consent gating, duplicate preparation, unknown outcome, inability to retry without evidence, verified receipt, confirmed absence, separate retry approval, proof validation, persistence restoration, and a pre-send failure. Peer tests cover unapproved origins, exact network selection, malformed or unmarked catalogues, HTTP errors, credential omission and the three-site integration path. Opportunity-search tests cover real-source matching, exclusion of events with unconfirmed prices from a “free” query, support discovery, source links and explicit non-simulation labels.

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

## Current verification run

On 18 Dec 2026, `npm run test` passed 8/8 Vitest tests, `npm run test:node` passed 12/12 Node tests, and the production-configured `npm run build` completed. The organizer files-only check passed S1, M1–M5, L1, N1–N12, F1 and R1; it exits 1 because `--files-only` intentionally does not run the required page check, and S2 warns for the local HTTP test URL. A local Chrome attempt could not reach the development server from the browser environment. The deployed public page still needs a browser check before submission.
