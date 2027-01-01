# International search and model evaluation

Status — active · 2027-01-01. Earlier counts describe individual runs. Resume from [the holdout](#2027-01-01--funding-references-and-follow-up-sample) and [monitoring](#2027-01-01--stage-two-monitoring). Collect independent relevance labels before tuning and verify individual lots before assigning a provider. See [focused checks](../testing.md#select-checks-by-change).

Baseline on 2026-12-31: the English, Russian and Lithuanian free English course queries returned the same five IDs. DE, PL, FR, ES and IT returned none. Berlin produced a Vilnius-only explanation for international mobility.

- Local equivalence, unknown constraints and geographic explanations passed [directory tests](../../src/lib/opportunity-search.vitest.test.ts).
- [Direct model evaluation](../local-model.md#international-evaluation) ran on Qwen3 1.7B Q8_0. Zero examples gave 1/10 queries and 0/4 notices. One example gave 9/10 queries and 0/4 notices. The local parser scored 10/10 queries. Only one model was available. A stronger candidate and independent document review remain pending.
- The one-example run matched 4/4 intake labels, 1/4 prices and 1/4 evidence sentences. No notice passed all fields. Keep human review.
- The isolated build passed 138 Vitest cases, 114 browser search comparisons and five UX regressions. The initial Vite path containing a hash could not load modules. The successful run used a separate path without a hash.
- The final local checks passed 95 Node tests, 29 browser cases, 23 scripted runtime cases and one genuine Qwen browser directory turn. The local dist Stage 1 scripted checker passed on retry outside the sandbox after a Chrome startup error. No deployed URL was evaluated.
- Pending expansion: source-backed country coverage, reviewed translations, document ingestion and scheduled monitoring. Do not select a production model on synthetic scores alone.

## Scout ingestion

- [Local review queue](../scout.md#local-discovery-queue) added for the existing publication topics and two EU funding paths. PGlite holds private observations. The eight pgvector dimensions are topic flags.
- On 2026-12-31, the live collection and separate funding pass persisted 34 distinct URLs including one existing source URL. The Commission PDF provided page-level funding and deadline excerpts. The EUR-Lex PDF remained unavailable. A repeat funding run reported two unchanged links, no additions and exit 2. No intake or public record was confirmed.
- Recurring collection is opt-in. Pending work includes broader source coverage, OCR, document review, a shared database service.

## Contest model connection

- Verify the site's normal model settings on a built preview with a real tool round trip. Keep local inference, visitor-funded settings, scripted conformance and the deployed revision separate.
- Only attempt external inference with an explicitly configured free route. Never store provider credentials in project artifacts.
- On the local production preview, the directory example passed through the standard settings UI with Qwen. The first free cloud attempt failed without sufficient diagnostics. A repeat with phase-only diagnostics returned two OpenRouter HTTP 200 responses and passed the linked tool call, receipt, visible source and date checks. This was an isolated test with transport-level authorization. It does not certify direct browser CORS, the deployed revision or official P2.
- The hosted manifest exposed only directory and status at the last inspection. The local candidate also exposed Scout and publication search. Public scripted conformance passed without inference. Publishing and verifying the hosted candidate remain pending.

## Free cloud analysis

- Implemented three editable EN/RU drafts, shared free-only request validation and live publication receipts. Verified the preview with real OpenRouter free calls through the [test transport](../local-model.md#contest-preview). Russian Scout and real-source English publication checks passed. The first comparison failed visible text parity. After requesting plain paragraphs the comparison passed with both UNKNOWN and CONDITION_CONFLICT. The key endpoint then reported USD 0 usage and USD 0 limit.
- Isolated build, 141 Vitest tests, 100 Node tests, browser suite and 23 scripted runtime cases passed. After the comparison wording change the build and focused browser test passed again. Inspected both languages at 390 and 1280 px. Files-only returned 1 for the omitted page check. Both full scripted Stage 1 checks returned 0. No deployment, direct browser credential test or organizer P2 verification.

## Local opportunity history

Implemented [versioned trails](../scout.md#opportunity-history) in the private queue. Verified the six stages, migration replay, rejected writes, source changes, locale fallback and unchanged queue results with npm --prefix tools/scout test. A synthetic CLI append and read persisted across separate processes. The public search remains independent. Automated linking, verification and promotion remain out of scope.

## Directory and model integration

[Shared connection settings](../local-model.md#existing-local-server) support an existing loopback model. [Directory links](../scout.md#directory-links) use stable IDs and shared geography. Offline tests cover duplicate URLs, rollback, restoration, unknown locations and failed discovery. Broader source coverage remains pending.

## Foundation completed locally

See [second candidate results](../local-model.md#second-local-candidate) and [timeline checks](../scout.md#opportunity-timeline-and-link-checks). Verified 142 Vitest, 104 Node, 7 Scout, 34 browser and 23 scripted runtime cases. Build passed with a main bundle warning above 500 kB. Public deployment and model-led publication remain outside this phase.

## Stage two local discovery

[Scout commands](../scout.md#multilingual-discovery-and-source-replay) cover local E5 retrieval, PDF excerpts and fresh quote replay. The first eight queries informed title weighting. Eight additional cases were evaluated after fixing the weights. Across the 31-card snapshot the target ranked first 12/16 times and in the top three 16/16 times. Mixed-store checks prompted separate ranking of cards, observations and quotations. This is a small diagnostic sample.

The funding scan recovered from an initial HTML response on EUR-Lex. Both official PDFs were readable on retry. A deadline question returned a matching Commission passage on page 15. Automated checks passed 11 Scout tests, 100 search cases and 114 browser comparisons. The isolated build retained a chunk size warning. [Model results](../local-model.md#stage-two-model-comparison) support continued review. At this checkpoint the public UI, OCR and free-form verification were still open.

## Stage two browser integration and OCR

[Public search](../interface.md#semantic-search-and-answer-checks) now offers browser inference on demand. Check using node scripts/semantic-browser.mjs --live after building in an isolated checkout. The English UI retrieved primary legal consultation first for a Russian query. With model requests blocked, the Russian UI retained the original cards. The first implementation pushed the primary source below the mobile viewport. Moving semantic search before the results scroll target restored the keyboard and visibility check.

[OCR and model extraction](../scout.md#scans-and-model-answers) cover image-only pages and selected date and currency claims. Russian-only recognition confused the Latin currency code. Combined language recognition passed raster tests in English, Russian and Lithuanian. OCR always requires human review. Live Qwen returned a date qualified with the city in parentheses. After preserving that qualifier, the full passage matched the re-downloaded Commission PDF on page 15. A different city is rejected.

Real local chat checks on British Council in both languages completed two model calls per turn and retrieved the provider page. Directory paraphrases remained unmatched. At that checkpoint only exact wording was checked. No deployment was performed.

## Stage two meaning checks and search latency

The [answer checker](../interface.md#comparing-answers-with-the-original-page) combines exact matches, structured fact comparisons and opt-in multilingual inference. Two small XNLI exports failed a same-sentence control on CPU. The pinned mDeBERTa model passed that control. Chrome completed a Russian Qwen directory turn and checked the English British Council page. The displayed evidence did not establish the free-materials claim. A first-use Vite reload was fixed by prebundling the worker dependency in development.

Run node scripts/meaning-evaluation.mjs for the [CPU diagnostic](../../scripts/meaning-evaluation.mjs). Two of four correct free-form pairs were identified as likely paraphrases after adding reverse inference. Two remained related. None of six changed or unsupported claims received a positive verdict. This is a development sample used to refine the checks, not an independent accuracy estimate. Review uncertain translations and missing context manually.

In an isolated Chrome run on 31 directory cards the three legal advice searches in RU, EN and RU took 39.0, 8.5 and 9.1 seconds initially. The English query initially had no suggestion. With 62 precomputed vectors and one retained worker, the three requests took 22.4, 0.28 and 0.09 seconds. The legal advice card ranked first each time. The second and third requests required no new model downloads. Network timing varies. These are single-run measurements, not guaranteed latency.

The [OCR regression](../../tools/scout/review.test.mjs) compares six synthetic budget scans with uneven backgrounds and line angles from -8 to +7 degrees. Exact line recovery improved from one to six. This does not measure real-world character accuracy. OCR passages still require manual review.

## 2027-01-01 · Public search and evidence

Run `node scripts/multilingual-500.mjs` for 100 stress cases with expected grades, 100 natural EN/RU prompts and 300 localized searches across ten languages. The public directory ranker must return each expected ID in the top three or no result for a negative. The development set went from 208 failures to zero after lexical normalization. This measures the directory, not 500 neural inferences or independent field performance. Unknown constraints still require review.

The CPU diagnostic reached 4/4 correct pairs and 0/6 false supports with additional bilingual role checks. Compare with the earlier 2/4 baseline above. See [live publication constraints](../publication-search.md) for the new institutions and the scope of automatic project reconstruction. The next evaluation needs unseen queries, broader funding records and confirmed provider-level application data.

## 2027-01-01 · Funding references and follow-up sample

[Scout](../scout.md#funding-references-in-scout) resolves nine reviewed activities under five funding codes. The municipal PMIF project returns five separate records, including two tenders. Synthetic conflict tests verify that different funding URLs cannot transfer evidence.

Run `node scripts/scout-holdout.mjs` for the [additional sample](../../scripts/scout-holdout.mjs). No query exactly repeated the 500-case set. The initial result was 13/16 on the same catalog in Vilnius with all interests. The repeated-letter correction recovered Europasss CV, giving 14/16 on replay. Three negative cases returned no results. The script intentionally exits 1 on the two outstanding target misses. Polish and French requests for free online English courses returned USA Learns and two OpenLearn courses instead of the specified British Council resource in the first three. Preserve the original targets and collect multiple independent relevance labels before using this sample to change ranking. This is a small internal diagnostic.
The two remaining targets are partial matches in fourth position because British Council offers materials. Three exact courses retain priority. Procurement keys on supplier notices and award evidence are now searchable by field and value.

## 2027-01-01 · Stage two monitoring

[Automatic monitoring](../scout.md#automatic-monitoring) covers Lithuanian education procurement and municipal intake leads. The initial local sample contained 50 tenders, 41 named award results and one known announcement. Further coverage needs pagination and independent provider checks. Public rankings remain unchanged.

Daily monitoring now uses the [Scout workflow](../../.github/workflows/scout.yml). Confirm the first run and check subsequent reports for source errors and cache resets.

## 2027-01-01 · Source availability

The first successful [TED run](https://github.com/kristilight/socialbridge-open-agentic-web/actions/runs/53144039688) stored 50 tenders and 41 named award results. The [dated publication fallback](../publication-search.md#dated-source-fallback) is separate. Two local captures matched on publication links and British Council sentence fingerprints. Refresh the publication snapshot before day seven and check the deployed source statuses again.
