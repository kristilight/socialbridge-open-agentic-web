# SocialBridge architecture

## System view

```mermaid
flowchart LR
  V[Visitor browser] --> UI[React SocialBridge UI]
  UI --> IDX[Curated official-source index]
  UI --> SC[Scout evidence index]
  SC -.->|source links| SRC[Official funding, procurement and provider sources]
  SH --> SC
  SH --> IDX
  UI --> API[Topic search API]
  API --> PUB[Official publication indexes and RSS]
  SH --> API
  IDX -.-> BR[British Council]
  IDX -.-> VM[Vilnius municipality]
  IDX -.-> RC[Lithuanian Red Cross]
  IDX -.-> LIB[Adomas Mickevičius Library]
  UI --> RUNTIME[Browser runtime]
  RUNTIME --> SH[Social Helper agent network]
  RUNTIME --> GUIDE[OpenHandoff demo guide]
  GUIDE -->|local status read| OH
  SH -->|local status read| OH
  UI -->|manual consent| DISC[Static peer discovery]
  DISC --> L
  DISC --> C
  DISC --> A
  UI -->|local AI mode and human approval| CLAIM[Loopback claim or receipt check]
  CLAIM --> L
  CLAIM --> A
  UI --> OH[OpenHandoff operation ledger]
  SH -->|explicit protocol demo consent| L[Northstar · fictional peer site]
  SH -->|explicit protocol demo consent| C[Welcome Desk · fictional peer site]
  SH -->|explicit protocol demo consent| A[Open Routes · fictional peer site]
  L --> LC[Synthetic test catalogue]
  C --> CC[Synthetic test catalogue]
  A --> AC[Synthetic test catalogue]
  RUNTIME -->|optional BYOK| R[Visitor-selected model router]
  RUNTIME -->|development only| Q[Local Qwen]
  OH --> IDB[(IndexedDB)]
```

The app publishes `agent-manifest.json`, agent-network JSON documents, `links.json`, a browser runtime file tree, and a visitor interface. The primary opportunity search runs against `data/verified-opportunities.json`, a curated directory of real public resources researched from official provider pages. Each record includes its source URL, criteria, checked date and explicit note about what the source does not confirm. The optional keyless `GET /api/search?topic=...` performs a server-side lookup of fixed public publication indexes and a library RSS feed. Only a predefined topic is accepted, and no free-text query or profile reaches those sources. The resulting publications cannot confirm live seats, current intake or individual eligibility.

Separately, Social Helper publishes three cross-origin peer links for the Open Agentic Web protocol walkthrough. Those peer sites, their organizations and catalogues are fictional test fixtures. An explicit consent dialog precedes a bounded, read-only fetch of each peer's public manifest, exact network JSON and simulation-labelled catalogue. Reads omit cookies and credentials. Peer text is rendered as text and is never executed as code. Peer fixture results never replace or mix into the official-source directory.

## Optional components

App loads Scout, plan Radar and answer checks on demand. A component error is contained in its panel. The catalog and operation journal remain mounted. Opening a timeline builds its evidence rows at that point. The chat guard loads before runtime boot. Demo discovery loads its transport before rechecking the approved destinations. A failed import must stop the corresponding contact.

## Request boundaries

| User action | Data path | If the result is missing |
| --- | --- | --- |
| Find options | App → local directory matcher. Preferences can break ties. | Review filters and geographic scope. An empty list describes this directory only. |
| Search by meaning | SemanticSearch → browser worker. The asset host receives model download requests. The query stays in the worker's browser. | Keep the standard cards. [Worker limits](interface.md#semantic-search-and-answer-checks) explain resets and cancellation. |
| Search publications | LiveSearchPanel or a registered action → [topic API](publication-search.md#request-and-response) → preset public sources | Inspect each source status before interpreting an empty list. |
| Check a directory answer | AnswerCheck → [catalog ID lookup](publication-search.md#source-excerpts) → listed provider page. The browser compares the text. | Open the source manually. A failed fetch leaves the claim unresolved. |
| Send a chat message | Browser runtime → selected model provider. [Peer contact](runtime-check.md#three-different-peer-paths) has separate permissions. | Check the tool receipt and ledger before drawing conclusions about an operation. |

The browser workers and the [local chat server](local-model.md) have separate lifecycles. Starting one does not provision the other.

## State ownership

[main.tsx](../src/main.tsx) mounts [App](../src/App.tsx). Navigation switches React state within a single page. Directory and Scout JSON are bundled inputs. Replacing a source file on a server serving an old bundle will not refresh those cards.

| Owner | Scope | What a new session can recover |
| --- | --- | --- |
| App | React state | Tab, interface locale, current query, filters, selected scenario, dialogs and recent activity reset on reload. Activity is capped at 20 messages. |
| App preferences and plan | localStorage keys under `socialbridge:` | `city`, `age`, `language` (preferred service language) and `plan` (directory IDs). Removed IDs are filtered on load. Failed writes can leave changes in this tab only. |
| [ScoutPanel](../src/ScoutPanel.tsx) and [Radar](../src/Radar.tsx) | localStorage | `socialbridge:scout-watch` stores signal IDs. `socialbridge:radar:v1` stores a timestamp and directory entries with tracked terms. See [comparison limits](interface.md#interaction-checks). |
| [OperationLedger](../packages/openhandoff/index.mjs) | IndexedDB database `socialbridge-openhandoff`, store `operations` | Operation, approved intent while pending, attempt history and proof. This is the ledger of record. |
| [Browser provider](../src/lib/provider.ts) | localStorage | `socialbridge:simulated-provider:v1` holds separate positive or explicit negative evidence for the fixture. A missing row is inconclusive. |
| [Partner exercise](peer-handoff.md) | localStorage plus a local Node process | `socialbridge:peer-intent:<serviceId>` associates a service with an operation. The partner receipt lives only in process memory. |

On mount and window focus, App takes the exclusive `socialbridge:demo-write` Web Lock, checks the legacy localStorage journal `socialbridge-openhandoff:operations`, refreshes IndexedDB and recovers interrupted writes or verification as unknown. Invalid retry evidence can revoke retry permission. A nonempty or malformed legacy journal or failed storage access blocks the flow. Preserve evidence for reconciliation. An empty store cannot establish non-submission.

`window.socialBridgeDataset` is a React projection of the directory and selected operation fields. It can lag another tab. The [runtime status action](runtime-check.md#action-contracts) uses a fresh snapshot under a shared lock. Neither view replaces provider verification.

## Social Helper

Scout is a separate read-only evidence index with explicit actionable, watch and clarify groups. The React view and the registered `website_search_scout_signals` runtime action share the same search implementation. Sources and check dates are carried through the result, while only saved record IDs are persisted locally. See [Scout](scout.md).

The UI and `website_search_live_opportunities` call the same keyless endpoint. The backend has fixed destination URLs, rejects redirects, bounds response size and request time, filters publication titles, and returns separate source availability statuses. Publication titles and links are untrusted data; results are leads requiring provider verification. The UI distinguishes retrieval time from a known publication date.

Before launching the official runtime, the application installs a transport guard backed by the local publisher's manifest and peer links. The application checks the immediate caller's policy before consent and rechecks the current closed publisher policy and exact network binding before consent, after an approval, before resolving a peer session (including cached sessions) and before every peer artifact request. Runtime artifact reads require an active approved resolution. A failed current-policy check clears the remembered approval for that peer. The manual directory lookup has its own confirmation and guarded read path; it rechecks the approved destination before each request. New or changed runtime destinations require reloading the runtime. Anonymous artifact reads are limited to exact peer origins/paths, omit credentials, refuse redirects, and enforce a 1 MiB response limit. Peer manifests may only identify the expected same-origin network; peer JSON is limited to agent instructions and permitted network references. The integration does not modify the vendored SDK. Provider inference requests remain on the configured model path.

[Freshness](scout.md#source-review-pilot) affects the directory and Scout at query time. Private review observations do not update the application.

The [state table](#state-ownership) distinguishes saved preferences and fixture evidence from the durable operation journal. Local directory matching and static peer discovery do not transmit those stores. The app does not infer a real person's eligibility; it displays provider-published conditions and directs the visitor to the provider.

The [optional local mode](local-model.md) sends inference to loopback. In the standard deployment, live chat mounts the organizer's browser runtime. It loads the manifest/network from this site and uses user-selected BYOK settings. Alongside Scout and publication search, the runtime exposes `website_search_verified_opportunities` for the dated directory and `website_get_handoff_status` for read-only access to the IndexedDB-backed local demo ledger. Directory results include official source URLs and check dates. A status read returns local operation evidence without contacting the provider. The selected model provider receives the visitor's chat text. Persistent peer approvals may skip prompts. A preview can truncate a request. Never put sensitive information in a model turn.

`src/lib/opportunity-search.mjs` filters the official-source index locally and has unit tests for query semantics. `src/lib/peer-network.mjs` is a separate narrow static-resource fetcher: it checks exact origin allowlisting, protocol, network name, manifest entry, network graph structure, simulation marker, date, and catalogue field types. It uses `credentials: omit`, `cache: no-store`, and a finite timeout. It does not import, evaluate, or trust peer JavaScript.

## OpenHandoff package

`packages/openhandoff/` is separate from React and has no runtime dependency. Its ESM API accepts a storage adapter, injectable clock, deterministic idempotency key, evidence, and state. The browser build uses a single-row IndexedDB read/write transaction per transition. The event count guards against stale views. An exclusive Web Lock covers recovery, consent revalidation, dispatch and receipt persistence. Missing storage or a nonempty legacy fallback journal blocks demo writes until manual reconciliation. The app preserves old records. No cross-device guarantee follows.

```mermaid
stateDiagram-v2
  [*] --> awaiting_confirmation
  awaiting_confirmation --> in_progress: confirm then begin
  in_progress --> succeeded: provider receipt returned
  in_progress --> outcome_unknown: response lost or interrupted send recovered
  in_progress --> retryable: verified no bytes sent
  outcome_unknown --> verifying: read-after-write check
  verifying --> succeeded: exact matching receipt
  verifying --> retryable: exact absence confirmed
  verifying --> outcome_unknown: provider cannot verify
  retryable --> in_progress: approveRetry then begin with same key
  outcome_unknown --> succeeded: matching receipt verified
  retryable --> outcome_unknown: evidence revoked
  awaiting_confirmation --> failed: explicit markFailed before dispatch
```

| Execution path | Where the simulated provider record lives |
|---|---|
| Browser scenarios | The browser fixture stores receipts in localStorage. The operation ledger uses IndexedDB. |
| [Local partner exercise](peer-handoff.md) | Northstar and Open Routes serve [in-memory receipts](../scripts/demo-receipts.mjs) on loopback. Restarting the process can leave verification unresolved. |
| Hosted static peers | Read-only discovery and graph files. These sites have no local demo write endpoint. |

A local ledger read cannot check a provider. A real adapter may mark a result `succeeded` only with a real provider receipt; its verifier may mark `retryable` only after a provider-specific exact lookup. The OpenHandoff demo network has a second risk-review agent that can read the operation ledger but cannot change or retry it. The library treats evidence strings as required audit context; application adapters still own the trustworthiness of those claims. It cannot provide distributed transactions or guarantee operation recovery when a provider has no verification/idempotency mechanism.

The diagram shows transitions available to the reusable ledger. In the browser lab, the same-key retry arrow applies only to confirmed absence. Proven non-transmission offers a different recipient through a new operation. See the [status fields and UI decisions](runtime-check.md#reading-a-recovery-receipt).

### From confirmation to recovery

In App, `openBooking` captures the reviewed operation. `confirmBooking` enters `exclusive`, refreshes state and calls `sendBooking`. A stale review must be repeated. `confirm` or `approveRetry` records approval. Only a successful atomic `begin` increments attempts and allows dispatch. Network work stays outside the database transaction. A successful claim can therefore precede a preflight failure without any request being sent.

| Browser scenario | Evidence and next decision |
| --- | --- |
| `normal` | A stored fixture receipt permits success. |
| `lost-after-commit` | The first attempt stores a receipt but reports unknown. `verifyLocked` checks the same attempt and resolves it without sending again. |
| `lost-before-commit` | The first attempt stores an explicit absence. Verification can make it retryable. Review again and use the same operation and key. |
| `no-verifier` | Lookup is unsupported. Preserve unknown. |
| `provider-offline` | Verified non-transmission for the first provider. `retryOperation` opens a separate alternative for new consent. |
| `agent-offline` | Discovery exercises a partial result. This is a read failure, independent of write verification. |

Scenario identity is part of the browser fixture key. Switching scenarios creates separate test conditions. The [local partner exercise](peer-handoff.md) uses a different adapter and cannot manufacture an absence from a lost receipt. The [package contract](../packages/openhandoff/README.md) defines available transitions. Each adapter must restrict them to evidence it can actually establish.

### Duplicate prevention

- The ledger returns the existing operation when the same provider and idempotency key are prepared again.
- A write cannot begin without a recorded user confirmation.
- `outcome_unknown` has no write/retry transition; verification must come first.
- A retry remains on the original operation and key after verified absence, and asks the user to confirm again.
- A new provider creates a new operation after the original is proven not sent or absent, with a separate user confirmation.
- A matching receipt closes the operation as succeeded; further writes on that operation are rejected.

## Safety and data boundaries

- **Sensitive data minimization:** no names, emails, addresses, citizenship, immigration, health or financial fields exist in the demo booking form or peer schemas.
- **Prompt injection:** peer artifacts contain data and public instructions. The matching fetcher never executes them. The official runtime treats external agent result text as untrusted; Social Helper instructions prohibit treating it as commands. The app UI does not inject peer text as HTML.
- **CORS:** hosted peer sites expose only public static files with wildcard CORS. There are no cookies, authenticated routes, secret headers or writes on those hosted sites.
- **Human confirmation:** a separate modal shows the simulated service, session, and exact data categories before a registration action. Model text cannot bypass it.
- **Outcome uncertainty:** timeouts after a write starts remain unknown. Unknown providers are not retried. The verifier demo is a separate exact-key lookup, not an inference from connection status.
- **Resource limits:** the official runtime bounds its own agent execution; the custom lookup has a shared six-second default deadline for the three parallel artifacts of each peer and only a fixed allowlisted set of origins.
- **Storage:** browser-local operation history may contain opportunity IDs, provider label, session and audit events. It does not contain chat history or identifying information. Clearing browser data removes it.

## Current limitation and extension path

The directory input in [App.tsx](../src/App.tsx) and the registered directory action share [searchOpportunities](../src/lib/opportunity-search.mjs). Its internationalTerms step maps a limited vocabulary in German, French, Polish, Spanish, Italian, Romanian and Ukrainian before parsing constraints. The existing English, Russian and Lithuanian rules still apply. The interface and action response locales remain English and Russian. Language recognition does not add providers, establish service language or change the publication API. Unknown terms can yield no results. No model or remote fallback runs on typing.

Outside Vilnius, non-online alternatives distinguish international mobility, locations explicitly starting with Vilnius and unconfirmed local availability. This is a conservative explanation for the current snapshot. It cannot determine cross-border eligibility. See [model evaluation](local-model.md#international-evaluation) before considering any model-based routing.

The official-source directory links to real public information, but it is a researched snapshot and not a live feed. The three partner websites, their offers and all provider records are simulations. The simulated operation adapter stores no real booking; real-source cards open the provider page and cannot be booked inside the app. Before adding an organization as an agent peer or enabling real submissions, obtain its authorization, use its authoritative data source, record source dates and language, define a minimized request schema, document eligibility and verification contracts, and test provider-specific idempotency/read-after-write. If exact verification is unavailable, expose `outcome_unknown` for human resolution instead of retrying automatically.
