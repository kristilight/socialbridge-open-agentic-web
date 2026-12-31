# SocialBridge

**Find real public learning and support resources, check the stated conditions, and contact the provider directly.**

SocialBridge searches a source-linked directory researched from official public pages. Each card shows the publisher, the date we checked its page, published eligibility information, and a direct link. It does not claim that a place is currently available or decide whether someone qualifies. Current intake and eligibility must be confirmed with the provider.

| Where to look | What you get |
|---|---|
| [Directory](data/verified-opportunities.json) | Dated provider terms and links, searchable locally in English and Russian. |
| [Scout](docs/scout.md) | Funding and procurement trails, including leads with no confirmed intake. Some services also appear in the directory. |
| [Publication search](api/search.js) | A fixed topic sent to official indexes and a library feed. During outages you can still use the local data. |
| [OpenHandoff](packages/openhandoff/README.md) | Fictional providers, simulated requests and recovery after a lost response. No real applications are submitted. |

**New to the codebase?** Start with the [agent and contributor map](docs/README.md) for product decisions, source ownership, failure cases and [task handoffs](docs/plans/README.md).

## Run locally

Requirements: Node.js 22.12 or newer and npm (verified with Node.js 22.16.0 and npm 10.9.2). No model key or paid service is required for catalog search and the deterministic handoff demo.

```bash
npm ci
npm run dev
```

Use a separate working copy if you have custom peer settings. The development and build scripts regenerate peer configuration. See [test setup](docs/testing.md) before running checks.

Open `http://127.0.0.1:5173`. The command also serves three isolated fictional peer-agent sites at ports 4174–4176. The catalog search is available immediately and sends no personal data. Use **Test demo agent sites** to separately exercise consent-based, read-only Open Agentic Web discovery. Use **Run simulated handoff** for OpenHandoff scenarios; these actions never contact a listed real organization.

To try a live language-model turn, expand **Open Agentic Web runtime** and configure your own provider and key in its settings. The selected model provider receives the text you send. Peer requests require consent. Remembered approvals can skip later prompts. Do not enter real personal data in the simulated peer chat.

## Reliability scenarios

Choose a path under **Demo scenario**, then open **Run simulated handoff**:

1. **Normal confirmation:** explicit user confirmation, one simulated write, and a receipt.
2. **Accepted, response lost:** the provider fixture stores the booking, then simulates a dropped response. OpenHandoff marks the result `outcome_unknown`; exact-key verification finds it without retry.
3. **No record after timeout:** the result remains unknown until the fixture verifies absence. Only then can the user approve a same-key retry.
4. **No verification capability:** the result stays unknown and cannot retry.
5. **Provider unreachable before send:** an explicit preflight result proves no request left the browser. The app can offer a different simulated provider after fresh user confirmation.
6. **Peer agent unavailable:** discovery shows partial demo results and the failed source rather than inventing a response.

These are deterministic test fixtures, not production reliability statistics. A real integration may recover only when the provider supports trustworthy status lookup, receipts, or idempotency.

## Documentation

| Task | Guide |
|---|---|
| Understand the app | [Architecture and data boundaries](docs/architecture.md) · [Interface](docs/interface.md) |
| Maintain sources | [Scout and review queue](docs/scout.md#source-review-pilot) |
| Test a change | [Commands and manual checks](docs/testing.md) · [Scripted runtime](docs/runtime-check.md) |
| Use optional local AI | [Windows CPU setup](docs/local-model.md) · [Search regressions](docs/qwen-search.md) · [Partner handoff](docs/peer-handoff.md) |
| Run a usability study | [EN/RU pilot](docs/pilot.md) |
| Prepare a release | [Deployment and demo URLs](docs/deployment.md) · [Challenge requirements](docs/competition-research.md) |
| Prepare a presentation | [Family walkthrough](docs/rehearsal.md) · [Submission draft](docs/submission.md) |
| Review earlier work | [Source reviews](docs/history/scout.md) · [Market snapshot](docs/market.md) · [Earlier replay](docs/history/replay.md) · [Alternative storyboard](docs/history/storyboard.md) |

## Public demo

[Open SocialBridge](https://socialbridge-open-agentic-web.vercel.app/). Verify the [hosted revision](docs/deployment.md) before attributing local features to it. Local Qwen and the two local partner write endpoints require the development setup.

### A quick check for judges

Search for **Free in-person English practice in Vilnius**. Review the price caveat on the library club and compare it with online alternatives. Save a link, switch languages and revisit **My plan**. Search uses deterministic language rules and evidence fields. A match concerns published details only. Eligibility, intake and unknown conditions are shown separately. Use Radar in My plan to compare local snapshots manually. Choose **Search publications** to retrieve current official publication leads. Age and language preferences are reminders, with no automated eligibility decision.

Use a fresh Chrome profile for the simulated handoff. Choose **Provider accepted · response lost**, select **Run simulated handoff**, confirm once and reload. Check the provider record and verify the receipt and single attempt. Compare this with the no-verifier scenario. See [the standalone module](packages/openhandoff/README.md) and [runtime checks](docs/runtime-check.md).
