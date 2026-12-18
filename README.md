# SocialBridge

**Social support discovery across independent agents, with a safer handoff when a person chooses to act.**

Source code: [github.com/kristilight/socialbridge-open-agentic-web](https://github.com/kristilight/socialbridge-open-agentic-web).

SocialBridge is an Open Agentic Web Challenge project. The Social Helper connects to three separate, public demo-agent sites; compares their published sample offers with a small local preference profile; and shows the source, update date, stated eligibility, and simulation status. OpenHandoff is a dependency-free browser module for recording confirmation, idempotency, provider evidence, and safe recovery.

> **Demo limitation:** every organization, offer, requirement, source, capacity count, provider record, and booking in this repository is invented for software testing. The demo does not contact a real service or create a real registration. It is not a real eligibility decision or assistance directory.

## Run locally

Requirements: Node.js 22 or newer and npm. No server API key or paid service is needed to explore the deterministic demo.

```bash
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. The command also serves three partner sites at ports 4174–4176. Each peer publishes its own `agent-manifest.json`, resolved agent-network JSON, and simulated catalogue, with anonymous CORS-enabled GETs.

To try a live language-model turn, expand **Open Agentic Web runtime** and configure your own provider and key in its settings. The selected model provider receives the text you send. Cross-site agent requests have their own consent cards. Keys and private preferences are not sent to peer sites. Do not enter real personal data in this simulated demo.

## Reliability scenarios

Choose a path under **Demo scenario** before opening a booking card:

1. **Normal confirmation:** explicit user confirmation, one simulated write, and a receipt.
2. **Accepted, response lost:** the provider fixture stores the booking, then simulates a dropped response. OpenHandoff marks the result `outcome_unknown`; read-after-write verification finds the exact idempotency key and resolves to success without a retry.
3. **No record after timeout:** the result remains unknown until the provider fixture verifies absence. Only then can the user approve a same-key retry.
4. **No verification capability:** the result stays unknown. Retry remains unavailable.
5. **Provider unreachable before send:** an explicit preflight result proves no request left the browser. The app can offer a different simulated provider, after a new user confirmation.
6. **Peer agent unavailable:** discovery shows partial results and the failed source rather than inventing a response.

These are deterministic test fixtures, not a guarantee of recovery against real providers. A real integration may recover only when that provider supports a trustworthy status lookup, receipt, or idempotency contract.

## Commands

```bash
npm run test            # Vitest reliability and peer-boundary tests
npm run test:node       # Node integration tests across three local peer origins
npm run build           # TypeScript check and Vite production build
npm run conformance     # Full organizer checker, including scripted browser check
npm run conformance:files # Public artifact checks only; does not certify browser behavior
npm run conformance -- https://your-deployed-domain.example/
```

`npm run conformance` starts Vite and all three peer fixtures in one Node process, then runs the organizer's checker with its scripted page mode. It needs a working Chrome/Chromium installation. `npm run conformance:files` checks public artifacts without a browser; its result cannot certify grounded page actions or runtime behavior. The organizer's checker and its reference runtime dependencies are vendored in `conformance/` and `skills/agentify-website/runtime/` and identified in `docs/competition-research.md`.

## Project map

- `src/` — React/TypeScript experience, public peer-fetch boundary, bilingual UI.
- `public/agent-manifest.json` and `public/*.network.json` — published SocialBridge agent networks.
- `public/runtime/` — organizer reference browser runtime and its license.
- `sites/` — three independent, fictional agent websites used by the demo.
- `packages/openhandoff/` — standalone reliability state machine, TypeScript declarations, and tests.
- `data/` — bundled synthetic fixtures for the no-key UI.
- `conformance/` — organizer's Stage 1 conformance checker and supporting modules.
- `docs/` — competition research, architecture, testing, submission text, and deployment guide.

## Architecture and privacy

See [Architecture](docs/architecture.md), [Competition research](docs/competition-research.md), [Testing](docs/testing.md), [Submission draft and video script](docs/submission.md), and [Deployment](docs/deployment.md).

The OpenHandoff package stores an operation ledger in IndexedDB (with a local browser-storage fallback). It exposes `awaiting_confirmation`, `in_progress`, `outcome_unknown`, `verifying`, `retryable`, `succeeded`, and `failed` states. It deliberately refuses to retry an unknown write until there is timestamped provider evidence that the exact operation exists or does not exist. Source: [`packages/openhandoff/`](packages/openhandoff/).

## Status

The local MVP and organizer conformance harness are in the workspace. A public deployment, real partner integrations, live-source social listings, and the YouTube submission video still require hosting/account access and must be completed before submission. The demo remains explicitly simulated until any real organization has authorized a data or action integration.
