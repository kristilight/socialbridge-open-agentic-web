# SocialBridge architecture

## System view

```mermaid
flowchart LR
  V[Visitor browser] --> UI[React SocialBridge UI]
  UI --> IDX[Curated official-source index]
  UI --> SC[Scout evidence index]
  SC --> SRC[Official funding, procurement and provider sources]
  SH --> SC
  IDX --> BR[British Council]
  IDX --> VM[Vilnius municipality]
  IDX --> RC[Lithuanian Red Cross]
  IDX --> LIB[Adomas Mickevičius Library]
  UI --> SH[Social Helper agent network]
  UI --> OH[OpenHandoff operation ledger]
  SH -->|explicit protocol demo consent| L[Northstar · fictional peer site]
  SH -->|explicit protocol demo consent| C[Welcome Desk · fictional peer site]
  SH -->|explicit protocol demo consent| A[Open Routes · fictional peer site]
  L --> LC[Synthetic test catalogue]
  C --> CC[Synthetic test catalogue]
  A --> AC[Synthetic test catalogue]
  UI -->|optional BYOK| R[Visitor-selected model router]
  OH --> IDB[(IndexedDB)]
```

The app publishes `agent-manifest.json`, agent-network JSON documents, `links.json`, a browser runtime file tree, and a visitor interface. The primary opportunity search runs against `data/verified-opportunities.json`, a curated directory of real public resources researched from official provider pages. Each record includes its source URL, criteria, checked date and explicit note about what the source does not confirm. The optional keyless `GET /api/search?topic=...` performs a server-side lookup of fixed public publication indexes and a library RSS feed. Only a predefined topic is accepted, and no free-text query or profile reaches those sources. The resulting publications cannot confirm live seats, current intake or individual eligibility.

Separately, Social Helper publishes three cross-origin peer links for the Open Agentic Web protocol walkthrough. Those peer sites, their organizations and catalogues are fictional test fixtures. An explicit consent dialog precedes a bounded, read-only fetch of each peer's public manifest, exact network JSON and simulation-labelled catalogue. Reads omit cookies and credentials. Peer text is rendered as text and is never executed as code. Peer fixture results never replace or mix into the official-source directory.

## Social Helper

Scout is a separate read-only evidence index with explicit actionable, watch and clarify groups. The React view and the registered `website_search_scout_signals` runtime action share the same search implementation. Sources and check dates are carried through the result, while only saved record IDs are persisted locally. See [Scout](scout.md).

The UI and `website_search_live_opportunities` call the same keyless endpoint. The backend has fixed destination URLs, rejects redirects, bounds response size and request time, filters publication titles, and returns separate source availability statuses. Publication titles and links are untrusted data; results are leads requiring provider verification. The UI distinguishes retrieval time from a known publication date.

Before launching the official runtime, the application installs a transport guard backed by the local publisher's manifest and peer links. Anonymous artifact reads are limited to exact peer origins/paths, omit credentials, refuse redirects, and enforce a bounded response. Peer manifests may only identify the expected same-origin network; peer JSON is limited to agent instructions and permitted network references. The integration does not modify the vendored SDK. Provider inference requests remain on the configured model path.

The React UI stores saved public listing IDs, simulated receipt data and optional profile fields (`city`, `age range`, `preferred language`) in browser localStorage. They are not sent during source-index search or public file discovery. The app does not infer a real person's eligibility; it displays provider-published conditions and directs the visitor to the provider.

The optional live chat mounts the organizer's browser runtime. It loads the manifest/network from this site and uses user-selected BYOK settings. The website registers a read-only `search_verified_opportunities` action against the dated public-source index and a `get_handoff_status` action against the IndexedDB-backed local demo ledger. The tool states that it is not live web crawling and returns official source URLs and update dates. The selected model provider receives the visitor's chat text. Persistent peer approvals may skip prompts. A preview can truncate a request. Never put sensitive information in a model turn.

`src/lib/opportunity-search.mjs` filters the official-source index locally and has unit tests for query semantics. `src/lib/peer-network.mjs` is a separate narrow static-resource fetcher: it checks exact origin allowlisting, protocol, network name, manifest entry, network graph structure, simulation marker, date, and catalogue field types. It uses `credentials: omit`, `cache: no-store`, and a finite timeout. It does not import, evaluate, or trust peer JavaScript.

## OpenHandoff package

`packages/openhandoff/` is separate from React and has no runtime dependency. Its ESM API accepts a storage adapter, injectable clock, deterministic idempotency key, evidence, and state. The browser build uses a single-row IndexedDB read/write transaction per transition. The event count guards against stale views. An exclusive Web Lock covers recovery, consent revalidation, dispatch and receipt persistence. Missing storage or a nonempty legacy fallback journal blocks demo writes until manual reconciliation. The app preserves old records. No cross-device guarantee follows.

```mermaid
stateDiagram-v2
  [*] --> awaiting_confirmation
  awaiting_confirmation --> in_progress: user approves
  in_progress --> succeeded: provider receipt returned
  in_progress --> outcome_unknown: transport lost after write begins
  in_progress --> retryable: verified no bytes sent
  outcome_unknown --> verifying: read-after-write check
  verifying --> succeeded: exact matching receipt
  verifying --> retryable: exact absence confirmed
  verifying --> outcome_unknown: provider cannot verify
  retryable --> in_progress: separate retry approval / same key
  awaiting_confirmation --> failed: refused or cancelled
```

The demo provider stores receipts in localStorage. A real adapter may mark a result `succeeded` only with a real provider receipt; its verifier may mark `retryable` only after a provider-specific exact lookup. The OpenHandoff demo network has a second risk-review agent that can read the operation ledger but cannot change or retry it. The library treats evidence strings as required audit context; application adapters still own the trustworthiness of those claims. It cannot provide distributed transactions or guarantee operation recovery when a provider has no verification/idempotency mechanism.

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
- **CORS:** all peer sites expose only public static files with wildcard CORS. There are no cookies, authenticated routes, secret headers or writes on peer sites.
- **Human confirmation:** a separate modal shows the simulated service, session, and exact data categories before a registration action. Model text cannot bypass it.
- **Outcome uncertainty:** timeouts after a write starts remain unknown. Unknown providers are not retried. The verifier demo is a separate exact-key lookup, not an inference from connection status.
- **Resource limits:** the official runtime bounds its own agent execution; the custom lookup has a six-second per-resource timeout and only a fixed allowlisted set of origins.
- **Storage:** browser-local operation history may contain opportunity IDs, provider label, session and audit events. It does not contain chat history or identifying information. Clearing browser data removes it.

## Current limitation and extension path

The official-source directory links to real public information, but it is a researched snapshot and not a live feed. The three partner websites, their offers and all provider records are simulations. The simulated operation adapter stores no real booking; real-source cards open the provider page and cannot be booked inside the app. Before adding an organization as an agent peer or enabling real submissions, obtain its authorization, use its authoritative data source, record source dates and language, define a minimized request schema, document eligibility and verification contracts, and test provider-specific idempotency/read-after-write. If exact verification is unavailable, expose `outcome_unknown` for human resolution instead of retrying automatically.
