# Earlier technical replay · 105 seconds

This separate route reproduces the older English resources and two-school comparison. Its seven cues are independent of the [current family walkthrough](../rehearsal.md). The default rehearsal command does not produce the new Scout walkthrough.

## Run from the project root

Use Windows x64, PowerShell 7, Node 22 and Chrome. On a fresh checkout with all working files included, run npm ci and ./scripts/setup-local-model.ps1 first. Use the same reviewed working tree for every take. Stop your own dev:local session before rehearsal. Keep 5196, 18089 and 4174–4176 available. Let other services finish. Avoid editing the app or opening older HTML captures in the project while Vite is active.

Run **npm run demo:rehearse**. Allow several minutes for CPU inference. This starts local services, uses fresh Chrome contexts, checks a real directory lookup and three partner paths, then closes the services. The test drives consent buttons on fictional requests. It never uses a cloud model. The partner sites expose distinct graphs on separate origins and share a Node process and one local model.

Only use the folder printed on the final PASS line. Each attempt creates a new `coverage/rehearsal/<timestamp>` folder. Check run.json for four zero exit codes, runtime versions, working tree and elapsed times. Compare the model digest across the four JSON traces. A failed step stops the command. Keep the failed log and inspect the assertion. If the British Council response omits the URL, try the following narrower request in a separate chat. A successful alternative does not establish that the default command passed.

> Find British Council English resources in the verified directory for Vilnius. Use one lookup. Return only the British Council result as a JSON object with two fields copied verbatim from the tool result: sourceUrl and checkedAt. No list or commentary.

Check the number of tool calls in the trace. Do not mix takes or clear an unresolved ledger.

Open index.html locally in Chrome. Play advances seven captured scenes over 105 seconds. Next and Previous pause the timer. Expand the evidence below the controls to compare tool calls, raw replies and the operation ID. The player runs offline. Its clock represents edited presentation time. It does not measure AI latency. The browser test advances a virtual clock for the timing check.

## Legacy presenter cues in English

| Seconds | Show in the browser | Suggested narration |
|---|---|---|
| 0–18 | Directory card, official link and check date | I want to learn English without paying. SocialBridge found British Council materials and showed when the source was checked. I can use these resources, but that tells me nothing about a free place in a taught class. |
| 18–32 | Open Routes consent and declined tool result | Now I am switching to fictional partners. I decline this request. The model receives my decision and the site receives zero requests. |
| 32–45 | Northstar permission, then schedule | I allow one lookup at a different site. Qwen uses its agent graph and brings back an evening session. I still decide whether to book. |
| 45–60 | Review, Escape, reopen and confirm | Here are the recipient and the session. I can cancel before anything is written. When I confirm this demo request, Northstar accepts it and cuts the connection. |
| 60–80 | Reload and failed verification | Did I get a place? The assistant reads an unknown result. Even the first check fails. Sending the booking again could create a duplicate, so OpenHandoff keeps the original operation and blocks a second submission. |
| 80–95 | Successful check and matching receipt | I approve another read. The receipt matches the original request. The model reads the confirmed state. One claim reached the provider and one record was accepted. |
| 95–105 | Direct Open Routes receipt | Here is a separate approved request with an immediate reply. Both routes leave a receipt I can check. |

For a live take, run npm run dev:local separately. Copy the exact directory prompt from evidence.json. Follow the partner walkthrough in fresh profiles. The interrupted verification is automated only. Show that capture as a labelled replay. Use the browser footage and your own narration for the submission. Disclose cuts and keep simulation labels visible. Do not present local results as hosted evidence. The player is a rehearsal aid. No video, deployment or submission is created.
