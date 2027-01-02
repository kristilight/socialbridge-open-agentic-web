# Publication search contract

A visitor chooses a topic in [LiveSearchPanel](../src/LiveSearchPanel.tsx). Editing a directory query changes the suggested topic locally. Only an explicit publication lookup or a runtime action starts the request. The [client](../src/lib/live-search.ts) and [server](../api/search.js) each define the topic set.

## Request and response

On HTTP failure the action reports an unavailable search. Whether publications exist and whether enrollment is open both remain unknown. The live model regression checks that an outage does not become an empty search result.

`GET /api/search?topic=english` is a real external lookup on a cache miss. Supported values are `english`, `learning`, `support`, `volunteering`, `russian`, `career` and `family`. Send exactly one topic and no body. The browser omits credentials and rejects redirects. The function maps that topic to preset search strings by provider. No free-text query, chat, user profile or model key goes to the indexes.

| Observation | Meaning and handling |
| --- | --- |
| 405, `method_not_allowed` | Use GET. |
| 400, `invalid_topic` | Check topic spelling, duplicate or extra parameters, body headers and route. The Vite middleware passes other paths to Vite. |
| 200 | Inspect `liveWebSearch: true`, `simulated: false`, `topic`, `searchedAt`, `sources` and `results`. A successful API response can contain only unavailable sources. |
| HTTP failure, invalid response or transport error | Show the error and keep the local directory usable. [Vite](../vite.config.ts) maps an unhandled search exception to 503. A static dist alone supplies no Node handler. |

Each source reports its name, `ok` or `unavailable`, and count. Zero matches from available sources, a partial outage and total unavailability are separate UI states. Results carry title, URL, source, status `lead` and optional publication date or source language. `searchedAt` describes retrieval. Neither timestamp determines intake or the event date. A language edition can duplicate another result.

## Server constraints

The handler queries Vilnius, Kursuok and Lithuanian Red Cross WordPress indexes concurrently. English and learning also include the National Library RSS feed. These feeds have a 6.5 second timeout and a 128 KiB body limit. Redirects, invalid media and unreadable responses fail per source. Normalization checks the source origin, removes fragments, filters titles and returns at most four distinct URLs per source. Treat every title as untrusted text.

[Institutional adapters](../src/lib/public-sources.mjs) also read the Vilnius municipal and Lithuanian social ministry news indexes. Career, learning and support include the Lithuanian employment service and EURES. HTML requests use a 512 KiB limit and the same timeout. Only fixed publisher paths are read. A title match is a lead.

Volunteering checks four Lithuanian European Youth Portal records (49168, 53270, 47429, 46503). Each optional pathway binds one project code, one named organisation, travel coverage and application evidence from the same detail card. A future deadline and Apply control support a published window. Closure overrides Apply. Uncertain time zones, missing fields and duplicates cannot establish a current window. Funding means explicit participant reimbursement only. No award amount, contracting relationship, available seat or eligibility is inferred. [Regression tests](../scripts/public-sources.test.mjs) cover ambiguous projects and invalid dates.

Pending calls for a topic share a promise in one process. Completed results, including outages, can be reused for 60 seconds despite HTTP `no-store`. Another process may observe different data. Cancelling the browser request prevents its stale response from updating the panel. It cannot guarantee cancellation of upstream work.

## Source excerpts

Use this route to check a **specific directory card** after a chat turn. The topic API above discovers publications. It cannot verify a claim against a chosen page.

Send `GET /api/evidence?id=<catalog-id>` with the exact ID from the [directory](../data/verified-opportunities.json). The [handler](../api/evidence.js) selects the URL from the record. Keep the answer, profile, URL and credentials out of the request.

| Response | Interpretation | Next action |
| --- | --- | --- |
| 200 JSON | Inspect the snapshot flag. Evidence may come from a dated backup when the source is unavailable. | [Compare phrases in the browser](interface.md#comparing-answers-with-the-original-page) and read the original context. |
| 400 with `{}` | Invalid method, unknown ID, extra parameters or a declared body. | Check the exact request and whether client and server use the same directory revision. |
| 503 with diagnostics | The source could not be retrieved or processed within the handler's constraints. | Leave the claim unresolved. Check the original link manually. |

The client checks the returned ID and URL, bounds the hash and text lists, and verifies both excerpts and context against the supplied fingerprints. These checks detect inconsistent payloads. The same server supplies the hashes and text, so the original page remains the source of authority.

The handler sets `Cache-Control: no-store`. A successful lookup does not refresh the directory's review date.

## Change checklist

Update the server topic mapping and provider order together, the client topic list, inference rules and origin set, EN/RU panel labels and the [action contract](runtime-check.md#action-contracts). Check [server fixtures](../scripts/search-api.test.mjs) and [client validation](../src/lib/live-search.vitest.test.ts) before any live probe. Include an unexpected origin, a duplicate topic and an unavailable source. A new lead enters the curated data only through [manual review](scout.md#maintenance).
When the server cannot reach an institution, the panel can display a fixed publisher link for manual inspection. An unavailable source has no result count. The client never marks a manual link as live evidence.

Unavailable sources and evidence HTTP 503 responses include a bounded reason code. For example, http_403 indicates a refusal from the publisher, while timeout indicates the local time limit. No raw error messages or upstream bodies are returned.

## Dated source fallback

On a cache miss the search handler requests the live source first. HTTP 502, 503 or 504 allows one extra GET after 250 ms within the original timeout. A Retry-After header, a redirect or a changed URL suppresses the retry. Access denials and rate limits receive no automatic retry. Concurrent requests for the same topic share a lookup. A rejected lookup is evicted.

HTTP 403, 429, 502, 503 or 504, a timeout, a closed connection, DNS failure or a failed connection can add a separate `snapshot` object with the affected names, saved result links for that exact topic and the time of collection. Empty saved results only describe that earlier index. Live counts, unavailable flags and directory rankings do not include saved links. The browser checks the publisher and date before offering them. Publication snapshots expire after seven days. TLS errors, redirects and malformed responses cannot trigger this publication fallback.

For the British Council directory entry, a failed live check can return HTTP 200 with `snapshot: true`, the original checkedAt, one sentence and fingerprints for exact comparisons. It is bound to the same entry and URL, expires after 30 days and is labelled in English and Russian. Beyond that limit the endpoint returns 503 when the live page cannot be read. Redirects are never followed.

## Scheduled fallback refresh

The [daily job](../.github/workflows/publications.yml) runs at 04:37 UTC, on relevant main pushes and by manual dispatch on main. Its read-only collector requests seven preset topics from four publishers and checks the British Council passage. Run `node scripts/capture-publications.mjs` and then `node scripts/publish-publications.mjs` locally for a dry run. Inspect `coverage/publication-candidate.json`. A partial capture, changed quotation, missing proof hash, unexpected host or oversized feed blocks publication. Scout monitoring is independent.

Only the separate publisher job receives a write token. It validates the data again and updates one machine-readable GitHub prerelease under `public-source-cache-v1`. Its body contains base64 public data. No visitor data, personal credentials, automatic commits or application deployments are involved. Keep this tag reserved. A failed job leaves the last validated data in place. Check the first failing publisher and HTTP status, then rerun the workflow after access recovers.

When a live lookup fails, production functions read the [feed](../src/lib/publication-feed.mjs) with a 2.5 second limit. They reject redirects, invalid content and future dates. Warm instances share one read and recheck after an hour, or after five minutes on failure. The [bundled snapshot](../data/publication-snapshot.json) remains available on cold starts. The newer valid timestamp wins for each of publications and evidence. The same seven-day and thirty-day limits apply. Check the response timestamps, including for empty saved lists. A successful refresh never changes the publisher's live status or confirms enrollment.
