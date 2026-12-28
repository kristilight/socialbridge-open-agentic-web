# SocialBridge

**Find real public learning and support resources, check the stated conditions, and contact the provider directly.**

SocialBridge searches a source-linked directory researched from official public pages. Each card shows the publisher, the date we checked its page, published eligibility information, and a direct link. It does not claim that a place is currently available or decide whether someone qualifies. Current intake and eligibility must be confirmed with the provider.

The catalog includes free British Council materials and USA Learns English courses, a Vilnius library English conversation club (ask about its next date and price), municipal social-benefit guidance, Lithuanian Red Cross integration services and volunteering, and Vilnius-funded Lithuanian courses (check the current intake call). The source list and research date are in [`data/verified-opportunities.json`](data/verified-opportunities.json).

**SocialBridge Scout** extends the directory with dated funding-to-service evidence. Separately, **Search live official sources** retrieves publications from Vilnius municipality's Foreigners in Vilnius portal, Kursuok, the Lithuanian Red Cross and, for learning topics, the National Library of Lithuania. Only a fixed topic is sent to these public sources. Results are publication leads, not verified open enrollment; the dated directory stays available during outages. See [Scout research and maintenance](docs/scout.md).

> **What is real and what is simulated:** the linked provider pages are real. The live search reads actual public publication indexes and the library feed, without a key. The three Open Agentic Web peer sites, their machine-readable catalogs, and all OpenHandoff booking records are fictional test systems. SocialBridge never submits real applications or bookings. The curated directory and the live publication search have separate evidence and dates.

## Optional local AI

Run Qwen3 1.7B on a Windows CPU with no paid API. The [local model guide](docs/local-model.md) covers setup, English and Russian browser tests, evidence and limitations. The hosted app uses its separate model settings.

Try the [partner consent and receipt recovery demo](docs/peer-handoff.md) to trace a real model call through two fictional agent sites and OpenHandoff.

Run `npm run demo:rehearse` for a fresh local evidence pack and timed offline replay. See the [105-second presenter guide](docs/rehearsal.md) and [five-person EN/RU pilot](docs/pilot.md).

## Run locally

Requirements: Node.js 22 or newer and npm. No model key or paid service is required for catalog search and the deterministic handoff demo.

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. The command also serves three isolated fictional peer-agent sites at ports 4174–4176. The catalog search is available immediately and sends no personal data. Use **Test demo agent sites** to separately exercise consent-based, read-only Open Agentic Web discovery. Use **Run simulated handoff** for OpenHandoff scenarios; these actions never contact a listed real organization.

To try a live language-model turn, expand **Open Agentic Web runtime** and configure your own provider and key in its settings. The selected model provider receives the text you send. Peer requests have their own consent prompts. Do not enter real personal data in the simulated peer chat.

## Reliability scenarios

Choose a path under **Demo scenario**, then open **Run simulated handoff**:

1. **Normal confirmation:** explicit user confirmation, one simulated write, and a receipt.
2. **Accepted, response lost:** the provider fixture stores the booking, then simulates a dropped response. OpenHandoff marks the result `outcome_unknown`; exact-key verification finds it without retry.
3. **No record after timeout:** the result remains unknown until the fixture verifies absence. Only then can the user approve a same-key retry.
4. **No verification capability:** the result stays unknown and cannot retry.
5. **Provider unreachable before send:** an explicit preflight result proves no request left the browser. The app can offer a different simulated provider after fresh user confirmation.
6. **Peer agent unavailable:** discovery shows partial demo results and the failed source rather than inventing a response.

These are deterministic test fixtures, not production reliability statistics. A real integration may recover only when the provider supports trustworthy status lookup, receipts, or idempotency.

## Commands

```bash
npm run test              # Vitest handoff, peer-boundary, and source-search tests
npm run refresh:scout     # Recheck British Council claims and retain the prior record on failure
npm run test:node         # Node integration tests across three local peer origins
npm run build             # TypeScript check and Vite production build
npm run test:browser      # Installed Chrome, local links, ports 5188 and 4174–4176 free
npm run test:runtime      # Browser runtime with scripted transport, no model charges
npm run conformance       # Organizer checker, including scripted browser checks
npm run conformance:files # Public artifact checks only
```

## Project map

- `src/` — React/TypeScript experience, bilingual UI, source search and peer boundary.
- `data/verified-opportunities.json` — curated official-source directory with research date and uncertainty notes.
- `public/agent-manifest.json` and `public/*.network.json` — published SocialBridge agent networks.
- `public/runtime/` — organizer browser runtime and license.
- `sites/` — three independent fictional agent sites, clearly labeled as simulations.
- `packages/openhandoff/` — standalone reliability state machine, TypeScript declarations, and tests.
- `docs/` — architecture, competition research, testing, submission draft, and deployment guide.

## Architecture, safety and deployment

See [Architecture](docs/architecture.md), [Competition research](docs/competition-research.md), [Testing](docs/testing.md), [Submission draft and video script](docs/submission.md), and [Deployment](docs/deployment.md).

The OpenHandoff package records confirmation, idempotency keys, provider evidence and recovery steps in IndexedDB. An exact receipt closes the operation. Only verified absence permits a same-key retry after an unknown outcome, with fresh consent. Missing storage or an unresolved legacy journal blocks demo writes. The simulator demonstrates these states without contacting real providers; it cannot guarantee recovery where an external provider lacks verification or idempotency support.

## Public demo

- App: <https://socialbridge-open-agentic-web.vercel.app/>
- Simulated education peer: <https://socialbridge-open-agentic-web-langu.vercel.app/>
- Simulated community peer: <https://socialbridge-open-agentic-web-commu.vercel.app/>
- Simulated alternate peer: <https://socialbridge-open-agentic-web-alter.vercel.app/>

The app and peers are static free-tier deployments. The real-resource directory is read-only. No API keys, personal data or paid services are required.

### A quick check for judges

Search for **Free in-person English practice in Vilnius**. Review the price caveat on the library club and compare it with online alternatives. Save a link, switch languages and revisit **My plan**. The 30 dated entries link to 29 primary URLs. Search uses deterministic language rules and evidence fields. A match concerns published details only. Eligibility, intake and unknown conditions are shown separately. Use Radar in My plan to compare local snapshots manually. Choose **Search publications** to retrieve current official publication leads. Age and language preferences are reminders, with no automated eligibility decision.

Use a fresh Chrome profile for the simulated handoff. Choose **Provider accepted · response lost**, confirm once and reload. Check the provider record and verify the receipt and single attempt. Compare this with the no-verifier scenario. See [the standalone module](packages/openhandoff/README.md) and [runtime checks](docs/runtime-check.md).
