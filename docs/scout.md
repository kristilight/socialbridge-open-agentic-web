# SocialBridge Scout

The [directory](../data/verified-opportunities.json) describes services. The [Scout index](../data/scout-signals.json) records evidence trails. Some refer to the same service. See the [dated reviews](history/scout.md) for counts and examples.

## Local discovery queue

The optional [review CLI](../tools/scout/review.mjs) collects public leads for an editor. The site, browser actions and application build never read this database. Run these commands from the repository root with Node 22.13+ and npm.

```sh
npm --prefix tools/scout ci --ignore-scripts
npm --prefix tools/scout test
node tools/scout/review.mjs scan
node tools/scout/review.mjs list funding
node tools/scout/review.mjs history
```

`scan` makes outbound requests. Select a subset with space-separated topic names, for example `node tools/scout/review.mjs scan learning career`. The seven [publication topics](publication-search.md) reuse the bounded public search handler. The eighth, `funding`, looks for one Official Journal reference on the [Erasmus+ guide](https://erasmus-plus.ec.europa.eu/erasmus-programme-guide), attempts its English PDF on EUR-Lex and separately monitors one [Commission call](https://ec.europa.eu/info/funding-tenders/opportunities/docs/2021-2027/erasmus/wp-call/2027/call-fiche_erasmus-edu-2027-pol-exp_en.pdf). The second document is a fixed source. This does not enumerate every European grant. No user query, profile, credentials or model input goes to these services.

Use `node tools/scout/review.mjs watch funding` for one immediate scan and another 24 hours after each completion while the process runs. Stop during the waiting period with Ctrl+C. There is no background installation. Exit 0 means the selected sources responded, including empty results. Exit 2 means partial or unavailable sources. Check the last ten scan summaries with `history`. Exit 1 indicates an execution failure. Check history before retrying an interrupted run.

[PGlite and pgvector](../tools/scout/store.mjs) store the latest observation per canonical URL under ignored `coverage/scout-review/db`. Keep that directory private and separate from any cleanup of test coverage. Only one CLI process can access it at a time. After an interrupted process, verify that no reader or writer is running and preserve the directory before clearing a stale `writer.lock`. Do not remove the database to recover a lock. A missing database starts empty and proves nothing about earlier scans.

`list` accepts the same topics and sorts matching URLs by cosine distance across eight explicit topic flags. Labels accumulate over time. There are no learned embeddings. A changed title, publication date or PDF fingerprint increments the revision. The history table keeps scan counts, not full previous versions. `knownUrl` compares the directory and published Scout URLs. A different URL can still describe a known service. Inspect the provider, programme, cohort, place and source date manually.

[PDF extraction](../tools/scout/documents.mjs) reads text in a separate worker with an 8 MiB input cap, 80 pages, one million text characters and a 20-second processing timeout. It selects short page excerpts with budget, participation or deadline terms. No OCR is performed. Inspect the original page for tables, notes, currency, dates and applicable time zone. `document_seen` dates the last readable copy. When EUR-Lex is unavailable, the guide link can still be saved with previous excerpts flagged unavailable. If an entire source fails, earlier rows keep their last observation times. Consult history for outages.

Every lead remains `needs-review` with unknown intake. A source hit or a budget never establishes a place or individual eligibility. No command here updates public records, checked dates or the separate source-review ledger.

## What users can do

Open Scout from the navigation or Discover. Search reviewed evidence in English or Russian, filter by stage, expand the original source trail, and save records locally for manual rechecking. The same read-only search is exposed through `website_search_scout_signals` in the official browser runtime.

| Group | Meaning |
|---|---|
| Act today | An official publisher describes a service and a concrete access route. Individual eligibility and appointment availability still need confirmation. |
| Watch | Funding, procurement, contract or a programme announcement supplies a lead, but participant enrollment remains unconfirmed. |
| Clarify or exclude | The reviewed application route has closed or required conditions/current intake could not be established. |

The evidence index is a researched snapshot. Review dates trigger warnings and require manual follow-up. Saved IDs are stored on the device. Source links open directly without submitting registration forms. No model key is required for Scout search. The separate [live search on Discover](publication-search.md) queries official WordPress public search indexes and the National Library RSS news feed without an API key: select a topic to retrieve current publications. A retrieved publication may describe a past event, a closed grant, a translation or an announcement outside Vilnius. Its source, date (if available) and retrieval timestamp are shown. No lead becomes a verified directory entry automatically.

Search without a place to include both Vilnius and national evidence. Adding Vilnius narrows to local records; adding Lithuania narrows to national records. Adding online or in-person restricts results to the published format. Unconfirmed formats are explicitly labeled.

Search and Scout share query interpretation and the selected city and category. Scout filters out unconfirmed mandatory prices and formats. Compare a linked record when it also appears in the current directory results. The recovery demo uses a separate fictional recipient and never sends the search or the selected provider.

## Matching and records

[App](../src/App.tsx) passes the bundled directory through `discover` → [searchOpportunities](../src/lib/opportunity-search.mjs) → [localizeOffer](../src/lib/localize.ts). The directory action uses the same path. A card's wording, its query match and its enrollment state answer different questions.

1. The parser separates topics, required terms, exclusions and preferences. Filters operate on published facets. The matcher excludes simulated rows and rows without facets. City and category come from the caller. A related-query fallback runs only after an empty direct result and flags reformulated matches for clarification or a weaker grade.
2. Non-closed records precede closed ones. Within each set, rank by `exact`, `clarify`, `partial`, `alternative`, then preference and title scores. The strictest applicable downgrade wins. The internal status CONDITION_CONFLICT marks a conflict between a no-UZT request and a required UZT condition. It cannot determine a person’s legal eligibility. Check `matchReason` when debugging. The legacy `matchesOpportunitySearch` helper admits partial results and cannot be used to count exact matches.
3. Enrollment is separate. A passed registration deadline closes intake. Review due can reduce a non-closed state to UNKNOWN. A match for published facts can have unknown availability. The interface counts exact non-closed records, not available seats.
4. [Scout](../src/lib/scout.ts) projects evidence through `indexSignal`. A `catalogId` references the directory's stable ID. Otherwise keyword rules create searchable facets. A signal can project into several topics. `searchScout` applies group and region constraints and calls the shared matcher with `confirmedOnly` for required free, online and onsite conditions. It orders groups act → watch → clarify, then Vilnius first. Watch, clarify or stale evidence cannot retain an exact match. The returned intake is CLOSED for a closed stage and UNKNOWN otherwise.

**Example.** For “Free in-person English practice in Vilnius”, inspect `adomas-mickevicius-english-club`. With the December data its fee needs clarification. An online course can appear as an alternative. Compare “Бесплатная очная практика английского в Вильнюсе” with the same filters. If results diverge, compare parsed constraints, record freshness and localized copy independently.

### Changing a record

- Keep directory IDs stable across edits. Check `opportunities[]`, source URL, provider, schedule, criteria, checked date and machine-readable facets together. Update Russian copy by ID. Missing translations fall back to the original row. Dataset `updatedAt` cannot replace a record's `checkedAt`.
- For signals, maintain bilingual title, summary, next step and each evidence fact. Preserve the trail order, project identity, executor, region, format, cost, group and stage. An act record requires service stage, provider evidence and a linked non-simulated directory record. Free cost needs provider or announcement evidence. A project ID requires a unique project, executor, ordered dates and funding evidence. Keep stale or missing intake explicit. See [ScoutSignal and validateScout](../src/lib/scout.ts).
- Compare [matcher cases](../src/lib/opportunity-search.vitest.test.ts), [Scout cases](../src/lib/scout.vitest.test.ts), UI cards and [action output](runtime-check.md#action-contracts). Check a restrictive query and an excluded result as well as a positive match. The review clock runs when matching executes. Re-query across a UTC boundary.

## Trace a funded project

1. In the [Lithuanian EU investment registry](https://esinvesticijos.lt/) search agreements for `Vilniaus mieste` and `jaunimo`. Open a project detail page. Run `node scripts/scout-projects.mjs "URL"` with its HTTPS address. Multiple addresses can be passed together. Without arguments the command checks the two agreements in the [December research log](history/scout.md).
2. The read-only adapter extracts project number, implementing organisation, title, agreement dates and status for Vilnius youth projects. It deduplicates URLs and project IDs and flags conflicting records, failed reads, changed executors or dates for review. A new ID yields a lead. Compare similar titles, partners, audiences and cohorts manually before adding anything. Review the project text even for a known ID. The command does not crawl search results, send user queries or write to the directory.
3. Check the named activity on the implementing organisation’s own site. Confirm price, delivery language, format, age, area, registration route, dates and availability separately. Leave missing evidence unknown. Record the date of the actual check. An agreement start date is distinct from a publication date or intake date.

## Maintenance

1. Compare provider, service, location and cohort with the existing directory and evidence index. A new cohort or changed date updates the relevant existing record rather than duplicating a service.
2. Open the primary source and linked registration page without submitting. Verify audience, actual service price, additional costs, language, location, timetable, format, required documents and current intake. Mark unknowns explicitly.
3. Keep funding and supplier procurement separate from participant-facing evidence. Only a published, usable service belongs in the actionable group. If an individual has access needs, confirm those with the provider.
4. Update individual check dates only for records actually reviewed. Compare EN/RU cards and tool results, including the linked directory entry. Run the [project checks](testing.md). Include the offline review tests below.

`npm test` verifies evidence structure, classifications, search language and exclusion of unsafe URLs. `npm run test:browser` checks user search, saved records, accessibility and tool parity. `npm run test:runtime` checks that the actual runtime executes the registered Scout action using a scripted model transport.

## Source review pilot

Run from the repository root through [refresh-scout.mjs](../scripts/refresh-scout.mjs). It loads [source-review.mjs](../scripts/source-review.mjs) for the queue and private history. Running the latter directly does not start the CLI.

Use the same private directory across runs. A new directory starts an empty history. Keep it outside the checkout and restrict access to the reviewer. For an existing pilot, confirm that `review.json` is present before continuing. These PowerShell examples use a new location for a first run.

```powershell
$env:SB_REVIEW_DIR = Join-Path $HOME 'SocialBridge-review'
npm run refresh:scout -- --queue
```

To assign a reviewer, create an optional `reviewers.json` beside the private `review.json`. Copy the exact URL from a queue task. Use a unique key per URL and a non-personal alias of 1–32 lowercase letters, digits, underscores or hyphens starting with a letter. For example

```json
{
  "https://sis.vilnius.lt/": "municipal-review"
}
```

Run the queue again. Check each assignment against the URL and all records grouped under it. A missing file or unmatched URL leaves the reviewer unassigned. A malformed file stops the queue with exit 1. Correct the assignment file and rerun. The other modes ignore it. Assignment neither confirms evidence nor schedules a check.

For a manual observation, keep the same shell and directory. This step contacts the source.

```powershell
npm run refresh:scout -- --observe
npm run refresh:scout -- --replay
npm run refresh:scout -- --preview
npm run refresh:scout -- --queue
```

Only `--observe` (also the default) contacts the [British Council FAQ](https://learnenglish.britishcouncil.org/online-courses). One anonymous GET, no redirects or retries, 10 seconds, up to 1 MB of UTF-8 HTML. There is no scheduler. Record a baseline and repeat on three separate review dates. Track elapsedMs, requests, fields changed and actual reviewer minutes per record separately. Multiple reads on one day count once.

1. Use the offline queue to group directory and Scout evidence by URL. Retain each record's own terms and dates. Priority 1 flags conflicts, urgent dates or repeated failures, 2 includes due reviews and pending evidence, 3 is scheduled. Null owner or reviewer means unassigned. Review other sources manually.
2. Compare the observed facts with the page. Free materials without login, an adult audience and the minimum age for a free account do not establish free tuition, enrollment or eligibility. Replay accepts an optional token and compares stored markers for compatible versions and inputs. It cannot reparse HTML. A page hash change alone does not establish a fact change. Missing evidence, an outage or an unexpected response including HTTP 304 cannot confirm a fact.
3. Use preview for the isolated search result. For a conflict, review the affected entry separately and carry `reviewRequired: true` into the reviewed data until resolved. The app has no access to private observations. For matching facts only, a human reviewer may run `npm run refresh:scout -- --approve TOKEN` within 24 hours using the latest token. This records a private FAQ decision only. No command edits the public data or renews checkedAt. Follow Maintenance above for a full review.

Observation exits 0 for baseline, unchanged or same facts, 2 for cases requiring investigation and 1 for command or storage errors. Check pending tasks even on success. Preserve review.json on failure. The checksum detects corruption, not malicious edits. Writers use an exclusive lock and replace the ledger after checking the inputs. If interrupted, inspect the lock, writer and files before recovery. Restore a verified private backup if necessary. Never treat a missing history as an approval.

The [freshness policy](../src/lib/freshness.mjs) applies independently to each record. A linked directory record due for review can also downgrade the Scout match. The earliest explicit nextCheckAt or reviewBy is due at midnight UTC. Fallback intervals are 60 days for closed records, 7 for upcoming or planned activity including funding and procurement, 14 for retraining, mobility, funded or unspecified offers, and 30 for ongoing services or materials. A timestamp with a time zone brings review forward to 24 hours before the deadline. Ambiguous dates require review. Due records lose exact status. Closed intake stays closed.

For another adapter, bind one official HTTPS URL, owner, record ID and parser version, isolate its history and add fixture tests for contradictory wording, missing evidence, drift and outages before live use. Run `node --test scripts/refresh-scout.test.mjs` offline.

## Automatic monitoring

Run `node tools/scout/radar.mjs` once or add `--watch` for a daily scan while running. Run tests with `node --test tools/scout/radar.test.mjs`. No credentials or user search queries are sent. The [scanner](../tools/scout/radar.mjs) reads the latest 50 standard competition notices and 50 standard results for Lithuanian buyers with education CPV codes from [TED](https://api.ted.europa.eu/v3/notices/search), plus up to 15 [Vilnius news links](https://foreigners.vilnius.lt/en/news/). Mixed contracts may include unrelated lots. Winners apply to the notice as a whole in this report. Verify individual lots before attribution.

Each JSON report separates first observations, known directory or signal URLs and changes. First observation does not establish a new service. Intake leads require registration language on the announcement. Verify dates, form and capacity separately. The scanner never contacts forms or updates public search. The ignored coverage/scout-radar.json history retains past observations, including expired leads. Missing history starts a baseline. A failed source appears in errors and sets exit code 1 for a single scan. Preserve history and inspect any leftover scout-radar.tmp before restarting after interruption.

[Scout daily](../.github/workflows/scout.yml) runs at 05:23 UTC on GitHub Actions, on relevant pushes to main and on manual dispatch from main. Download the JSON report from the run within 14 days. The read-only job saves history in Actions cache after a successful scan and upload. Eviction resets the baseline. A source outage fails the job and leaves the previous successful snapshot in use. Review partial reports separately. Reports may contain public supplier names. No automatic catalog publication occurs.

The hosted workflow uses `--ted-only` because the municipal site returned HTTP 403 on hosted runners. Its report covers procurement and winners. Run the default scan locally for Vilnius intake as well, using a separate local history. Local scheduled checks require the computer and Codex to be running with network access. The scanner retries transient read errors up to twice and does not retry HTTP 403.
