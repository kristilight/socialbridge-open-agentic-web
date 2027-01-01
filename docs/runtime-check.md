# Browser graph integration

Choose the evidence you need. [Action contracts](#action-contracts) describe inputs and outputs. [Scripted checks](#scripted-browser-checks) exercise the wiring. A [real model run](local-model.md#evidence) also needs the call, returned evidence and final answer in one session. For an interrupted write, start with the [receipt](#reading-a-recovery-receipt).

## Action contracts

The [publisher manifest](../public/agent-manifest.json) lists unprefixed names under `actions.agentTools` with numeric `actions.version` 1. [Social Helper](../public/social_helper.network.json) refers to the corresponding `website_*` names. [OpenHandoff demo](../public/openhandoff_demo.network.json) exposes status to its risk reviewer. The internal eligibility assessor can discuss published criteria. It has no authority to decide entitlement.

Opening chat triggers [App](../src/App.tsx) to install the [guard](../src/lib/runtime-guard.ts), import the [runtime entry](../public/runtime/index.js), boot the session, protect the engine and call `registerAgentActions`. All four registrations specify read and local-only. This describes browser execution. The publication action still reaches the server.

| Registered name | Accepted input | Result and boundary |
| --- | --- | --- |
| `search_verified_opportunities` | Required city and interest, optional query and language | [Directory](scout.md#matching-and-records) summary and selected fields including match, enrollment, source URL and checked date. Cyrillic in the query selects RU when language is omitted. |
| `search_scout_signals` | Optional query, city, interest, language and group (all, act, watch, clarify) | [Scout action](../src/lib/scout.ts) defaults to Vilnius, all interests and groups, EN. Returns localized evidence and an optional last provider URL. In local AI mode App removes keywords and reviewBy from model results and reports sources separately. |
| `search_live_opportunities` | One required [topic](publication-search.md) | The same publication API as the UI. Check per-source status. |
| `get_handoff_status` | Empty object | Fresh local operation summaries and retry conditions. No key, provider lookup, approval or write. Errors do not establish an empty ledger. |

Directory and Scout accept queries up to 300 characters, nonblank cities up to 80, languages en/ru and interests all/learning/support/volunteering. The registered schemas disallow extra fields. When changing a signature, compare the manifest, graph name and toolbox, browser registration, handler validation and receipt as seen by the next model request. Inspect [build checks](../scripts/release-artifacts.mjs) and test both allowed and rejected input.

### Reading a recovery receipt

Use the returned fields from `readHandoffStatus` in [App](../src/App.tsx). Never derive permission from the state name alone.

| State and evidence | retryDisposition | UI decision |
| --- | --- | --- |
| retryable with current absence proof | requires_confirmation | Revalidate the absence, obtain new approval and keep the original key. |
| retryable with not_sent proof | blocked | Inspect alternativeCondition. Only a separate, newly confirmed operation with a different recipient and key is offered by the browser scenario. |
| outcome_unknown or verifying | blocked | Do not resend or switch recipients. Check the original operation when verification is available. |
| awaiting_confirmation, in_progress, succeeded or failed | blocked | No retry. An initial human confirmation is distinct from a retry. |
| Missing record, storage error or lost retry evidence | No reliable permission | Preserve the original evidence and investigate. Do not infer absence. |

[Social Helper](../public/social_helper.network.json) must preserve the condition attached to each operation. Only `proofKind=absence` on a retryable operation permits `requires_confirmation` and `retryCondition`. A preflight failure returns `proofKind=not_sent`, `blocked` and `alternativeCondition`. The latter describes a new intent. Never transfer consent or a key to another provider. Ignore generic explanatory text when extracting operation-specific conditions.

[Configuration tests](../scripts/release-config.test.mjs) check both mappings after peer generation. [Browser checks](../scripts/browser-check.mjs) exercise the real action, cancel and confirm the alternative, and remove evidence after a valid absence. The [local model checks](peer-handoff.md#reproduce-the-evidence) compare the actual tool receipt and visible answer. Only the UI can collect fresh consent.

## Three different peer paths

1. Manual discovery uses `startLookup`, `readDestinations` and `checkPeers` in App. It previews approved destinations before consent, then reads static manifest, network and catalog through [fetchPeerArtifacts](../src/lib/peer-network.mjs). No peer graph runs in this path.
2. Runtime composition follows [links](../public/links.json) and checks [policy](../src/lib/peer-policy.ts). The browser fetches manifest, network and links for an approved peer and runs its graph locally. The configured model can receive tool results. The peer artifact host receives anonymous reads. Remembered consent does not override revocation.
3. [Local partner claims](peer-handoff.md) require a separate human review and a dedicated transport. No graph entry grants write access.

The local defaults bind language_partner to language_programs on 4174, support_partner to community_support on 4175 and backup_partner to backup_courses on 4176. Inspect actual generated origins before testing. For real model evidence compare [trace assertions](../scripts/genuine-trace.mjs) with the [local model protocol](local-model.md#evidence).

## Scripted browser checks

From the repository root, install the locked dependencies with `npm ci`. With Chrome installed and local port 5194 free, run

```bash
node scripts/runtime-check.mjs
```

The script opens the React app in isolated Chrome contexts, expands the chat and calls the vendored runtime's `engine.runTurn` API. Playwright supplies **scripted model transport**. It intercepts chat completions in the browser, labels the event stream as mock and blocks other external HTTP requests. It uses synthetic markers for credentials and private context. No model account is required.

Vite serves the app. A second loopback HTTP server serves the fictional Northstar site's checked-in graph, manifest and links. The browser test replaces its origin in the main site's JSON responses to use this server's random port. Fault cases override individual responses in memory. Neither the published artifact files nor the runtime source are rewritten.

| Case | Assertion |
| --- | --- |
| local | All site actions are registered. Social Helper receives the search tool schema. The next request contains a successful search receipt with the exact British Council URL. The internal assessor runs and its scripted result returns to the parent. |
| scout | The dated Scout action returns a successful receipt containing `career-compass` in the actionable group. Neither a live search nor peer contact occurs. |
| live | The registered action sends only the fixed topic to the same-origin API fixture. The next scripted model request receives a publication lead. Use the separate real-source model check for actual official-source requests. |
| redirect / offlist / mcp / mcp-alias | A redirected manifest, foreign HOCON URL, MCP object or URL-shaped agent alias is rejected before contacting the unapproved destination. |
| decline | The consent card displays the proposed request and origin. Declining produces zero peer requests. |
| approve | Before consent there is no peer contact. After clicking Allow, three anonymous GETs load the partner files. The browser runs `language_advisor` and passes its scripted output back to the caller. |
| policy / deny-list / invalid-policy | An origin excluded by the allowlist, explicitly denied, or governed by an invalid allowlist never produces a consent card or peer request. |
| revoked / rebound | Removing permission or changing the published network binding while the consent card is open blocks all peer requests, even after Allow. |
| revoked-after-manifest | Revoking the permission after the manifest GET blocks the subsequent network and links requests. |
| revoked-after-network | Revoking permission after the network GET blocks the links request and prevents the compiled peer session from running even if the SDK treats links as optional. |
| remembered | After Always allow, revoking the publisher's permission blocks the next turn before cached-session reuse, with no new consent card or peer request. Restoring permission requires a fresh decision; declining makes no new contact. |
| nested-policy | An approved first peer's policy denies a second destination. No second consent card or request is produced. |
| wrong-name | A manifest advertising another network produces a tool error. No alternative graph runs. |
| outage | HTTP 503 produces a tool error in the next request to the scripted transport. |
| budget | A second call to the same network within a single turn is skipped. Only one remote invocation completes. |
| cycle | A partner link back to the caller is skipped. The peer's altered model router is never contacted. |
| step-limit | A scripted loop calling the ledger action stops with an explicit error after ten requests. |

The harness checks peer request headers, trace events and the model request bodies separately. Each scenario also attempts an unsolicited artifact GET before and after the runtime turn and requires rejection without peer contact. A failure sets a nonzero exit code. The run exercises the actual website action and graph dispatch. It cannot demonstrate how a live model chooses tools, interprets results, resists hostile instructions, or responds to people. The consent UI is exercised directly. The text composer, live authentication and hosted origins require separate checks. Run the organizer's checker independently.

For real inference through the visible composer, run the separate [local model checks](local-model.md). They use Qwen3 on CPU and verify the source and date returned by the browser action.
