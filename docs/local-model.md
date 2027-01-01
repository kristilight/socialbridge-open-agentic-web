# Real local inference with SocialBridge

The optional Windows x64 development mode uses [Qwen3 1.7B Q8_0](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF) on the CPU through [llama.cpp b13733](https://github.com/ggml-org/llama.cpp/releases/tag/b13733). Inference has no API billing or provider account. You need disk space, RAM and CPU time. The first download requires internet access. This setup was tested on Windows with Node 22, PowerShell 7 and Chrome.

## Contest preview

Run the [browser check](../scripts/model-check.mjs) in an isolated checkout with a fresh `npm run build`. Use a private, ignored output folder. The preview listens on 127.0.0.1:5196. Neither check publishes the site.

- `node scripts/model-check.mjs --contest` starts the installed Qwen server on port 18089, selects it through the ordinary settings UI, reloads the built site and inserts the English directory question. It checks that insertion sends nothing, then sends it and verifies the raw stream, tool call ID, receipt in the following request, visible answer, British Council link and checked date. The development adapter is absent. Evidence goes to coverage/contest-model unless SB_DEMO_DIR overrides it.
- `node scripts/model-check.mjs --free-cloud` is an explicit external test. Set OPENROUTER_API_KEY privately in the process environment. Never put it in a command, URL, VITE variable, repository or screenshot. Missing or invalid configuration exits 2 before opening Chrome. The test only allows [OpenRouter free inference](https://openrouter.ai/docs/guides/routing/model-variants/free) with text and client functions. It rejects overrides, paid fallbacks, plugin requests and redirects. A quota error ends the check. It never switches providers. Use a dedicated test key and disable any account-side paid features.

The cloud test puts an inert marker in the temporary browser profile because the runtime mirrors loopback profiles into a cookie. Playwright forwards up to four validated model POSTs to the fixed OpenRouter endpoint, replacing only the authorization credential and returning the provider response. The provider receives the synthetic question, published instructions, tool definitions and results. The test writes no screenshots or traces. This checks API integration through test transport. Direct browser CORS, the published URL and the organizer's P2 check require separate verification. The three analysis buttons also activate the [request restrictions](../scripts/free-router.mjs) for chat completions until page reload. Regular chat before activation still uses the selected provider. See the [interface guide](interface.md).

## International evaluation

[The offline benchmark](../scripts/model-evaluation.mjs) compares ten synthetic queries and four short fictional notices. Run from the repository root with the server port free after setup.

```sh
node scripts/model-evaluation.mjs --qwen
node scripts/model-evaluation.mjs --qwen --examples
node --test scripts/model-evaluation.test.mjs
```

For comparison, supply one or more already running trusted local Chat Completions servers as `PORT=MODEL`, for example `node scripts/model-evaluation.mjs --examples 8081=model-a 8082=model-b`. Replace the example names with exact served IDs. Each server must return that model ID and a completed JSON answer in message content. Use the same example setting across candidates. The client calls loopback only, rejects redirects and limits each request to 30 seconds. Only the bundled Qwen process started by this command is stopped. No API keys, visitor data, automatic downloads or catalog writes are involved.

Each query requires the exact set of tags without duplicates. Notices require the correct application status, price classification and full verbatim intake sentence. Order of JSON fields is immaterial. A wrong value, extra field, invalid output or transport failure fails that case and returns a nonzero process status after comparison. The local parser baseline covers queries only. The correctFields column lists matching notice fields. Field totals cannot override a failed case.

This is direct inference on fixtures. It does not exercise browser tool use, PDF extraction, publication, legal interpretation or real eligibility. Before enabling automatic analysis, compare at least two candidates on held-out, human-reviewed documents and check quoted evidence, missed conditions, false claims of open enrollment, latency and cost separately.

## Setup

In the project root, install the locked Node dependencies with `npm ci` on a fresh checkout. Run these commands in PowerShell.

```powershell
./scripts/setup-local-model.ps1
npm run dev:local
```

The installer pins the download URLs and SHA-256 digests and keeps the model and runtime under `%USERPROFILE%\AppData\Local\SocialBridge\local-model`. The weights alone take 1,834,426,016 bytes. Setup reuses matching files. The model checksum is checked again on launch. Use only a trusted installation directory.

Open [SocialBridge](http://127.0.0.1:5173), choose **Agent chat**, expand the runtime, and send a question. Use the exact numeric host. Try one of the following in a fresh tab.

- Find British Council English resources in the verified directory for Vilnius. Include the exact official source URL and checkedAt date from the directory in your answer.
- Найди в Scout сведения о карьере по запросу «карьера» в группе act. Ответь по-русски. Укажи точный URL из evidence и дату checkedAt в формате YYYY-MM-DD.

The panel below chat displays up to three sources from the latest directory or Scout lookup. The next review date is a maintenance reminder. The model only sees the previous check date from Scout. Confirm details and eligibility with the original provider. Generated answers can contain errors.

Stop your own local launch with Ctrl+C before starting a model test. The browser test requires Chrome. Run each test separately. Set a new private output path before **each** run, for example `$env:SB_DEMO_DIR = Join-Path $HOME ("SocialBridge-" + [guid]::NewGuid())`. Scout cases reuse filenames.

```powershell
npm run test:model
npm run test:model:scout
node scripts/model-check.mjs --scout-project
node scripts/model-check.mjs --scout-once
npm run test:model:live
```

With access to the four public publication sources, run `npm run test:model:live:real` separately. It leaves the same-origin API request unmodified and checks a real returned publication lead. The model still runs locally and the browser sends only the fixed `english` topic to the backend. The backend maps it to [provider-specific requests](publication-search.md).

## Evidence

The structured `--scout-project` and `--scout-once` checks request a single Scout search and explicitly exclude other tools. Qwen receives the complete tool list and chooses the action. After one successful linked Scout receipt the local transport omits the tools and tool choice for the answer request. The messages, evidence, streamed model text and runtime stay intact. The checks require one model tool call, one matching successful runtime execution, one receipt and a final answer. Use a fresh private output directory per run.

This narrow mode recognizes explicit English and Russian wording such as “Search Scout once for careers. Use no other tools.” It is a language heuristic. Repeated searches, comparisons and ordinary follow-ups should retain tool access. Avoid combining a one-search instruction with other tasks. An empty successful search is still complete. Failed or unlinked receipts remain with the normal runtime. A new user turn starts with the normal tools. No results are cached.

Each test starts its own CPU server on 127.0.0.1:18089 and Vite on 127.0.0.1:5196. Chrome submits the example using the actual chat composer. Playwright observes requests and blocks unrelated network calls. It never supplies model completions or tool choices. The [live test](../scripts/model-check.mjs) supplies four synthetic same-origin API cases without querying public sources. Two change the publication marker, one returns no matches and one simulates unavailability. Only the separate real-source mode passes the request through.

The checks require the original user prompt and registered tool schema in the real outgoing model request, model-generated tool calls, matching tool_call_id in a subsequent request, and the raw terminal model completion used in the visible answer. The source panel is checked independently. Without `SB_DEMO_DIR`, files go to `coverage/model/`. Keep them private. The JSON is authoritative for the full text because a long chat bubble may be clipped in a screenshot. Run IDs and wording can vary.

| Check | Compare with the first matching record or receipt |
|---|---|
| `npm run test:model` | British Council directory source and check date |
| `npm run test:model:scout` | Russian career answer, original evidence URL and check date. Verify additional prose manually. |
| `node scripts/model-check.mjs --scout-project` | First Scout result for Naujininkai. Require exactly `projectId`, `intake`, `checkedAt` and `providerUrl`. |
| `node scripts/model-check.mjs --scout-once` | First Russian career result. Require `title` in place of `projectId` and the other three fields unchanged. |

Read dates from the [directory](../data/verified-opportunities.json) or [Scout index](../data/scout-signals.json) for the revision being tested. A correct URL and check date can accompany invented calendar dates in free-form text. Reject unsupported claims even if the command exits successfully.

The directory and Scout reads use dated evidence. The live A/B test observes whether the model's answer changes with the synthetic publication response while keeping the prompt fixed. Public enrollment, arbitrary-query reliability and hosted inference require separate evidence. The independent scripted runtime suite tests the network failure paths.

## Boundaries

The separate [handoff test](peer-handoff.md) adds two local partner sites, an explicit write review and a read-only receipt check.

- The opt-in Vite development mode passes a loopback router, explicit model and non-secret placeholder to the vendored runtime. Existing provider keys are not needed. Do not enter a key or sensitive information. The local guard rejects other inference destinations and authorization values, strips credentials and refuses redirects.
- Short directory-only queries may use the [Qwen selection adapter](../src/lib/directory-chat.ts) described in [chat regression](qwen-search.md#ordinary-local-chat-regression): the application constrains the search tool and renders catalogue evidence from a model-selected letter. This hybrid path is excluded from genuine agent trace tests, which verify full model requests and raw completions.
- The model server runs offline on loopback with its web UI disabled. Its browser origin is limited to the launcher's port. Local processes on the same machine can still reach it. Use a trusted machine. Do not expose or forward the port.
- The separate publication lookup can contact public indexes using fixed topics. The fictional agent sites still require permission. The two example tests allow no external calls.
- Ordinary `npm run dev` and production builds retain the normal provider setup. A hosted site cannot assume a visitor has this local server. No weights or executables belong in public or dist.
