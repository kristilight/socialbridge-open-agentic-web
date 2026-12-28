# Real local inference with SocialBridge

The optional Windows x64 development mode uses [Qwen3 1.7B Q8_0](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF) on the CPU through [llama.cpp b13733](https://github.com/ggml-org/llama.cpp/releases/tag/b13733). Inference has no API billing or provider account. You need disk space, RAM and CPU time. The first download requires internet access. This setup was tested on Windows with Node 22, PowerShell 7 and Chrome.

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

Stop the local launch with Ctrl+C before starting a model test. The browser test requires Chrome. Run each test separately.

```powershell
npm run test:model
npm run test:model:scout
```

## Evidence

Each test starts its own CPU server on 127.0.0.1:18089 and Vite on 127.0.0.1:5196. Chrome submits the public example using the actual chat composer. Playwright observes requests and blocks unrelated network calls. It does not supply completions, tool choices or tool results.

The checks require the tool schema, non-mock model spans, the assistant's tool call, a successful matching tool_call_id in a subsequent request to the model, a real directory record, and a visible answer containing the source and date. The source panel is checked independently. The untracked files `coverage/model/evidence.json` and `coverage/model/scout.json` contain the fixed example prompts, selected arguments, result summaries, model flags, links and final visible text. The JSON is authoritative for the full text because a long chat bubble may be clipped in a screenshot. Run IDs and wording can vary.

| Example | Runtime tool | Expected record | Check date |
|---|---|---|---|
| English directory | website_search_verified_opportunities | british-council-free-english | 2026-12-27 |
| Russian Scout | website_search_scout_signals | career-compass | 2026-12-23 |

These two reads use dated evidence. They demonstrate local inference and actual browser actions. They do not establish live enrollment, model reliability on arbitrary inputs, hosted inference, a real partner handoff or a booking. The independent scripted runtime suite still tests the network failure paths.

## Boundaries

The separate [handoff test](peer-handoff.md) adds two local partner sites, an explicit write review and a read-only receipt check.

- The opt-in Vite development mode passes a loopback router, explicit model and non-secret placeholder to the vendored runtime. Existing provider keys are not needed. Do not enter a key or sensitive information. The local guard rejects other inference destinations and authorization values, strips credentials and refuses redirects.
- The model server runs offline on loopback with its web UI disabled. Its browser origin is limited to the launcher's port. Local processes on the same machine can still reach it. Use a trusted machine. Do not expose or forward the port.
- The separate publication lookup can contact public indexes using fixed topics. The fictional agent sites still require permission. The two example tests allow no external calls.
- Ordinary `npm run dev` and production builds retain the normal provider setup. A hosted site cannot assume a visitor has this local server. No weights or executables belong in public or dist.
