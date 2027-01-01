# International search and model evaluation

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
- Recurring collection is opt-in. Pending work includes broader source coverage, OCR, document review, a shared database service and a second model candidate.

## Contest model connection

- Verify the site's normal model settings on a built preview with a real tool round trip. Keep local inference, visitor-funded settings, scripted conformance and the deployed revision separate.
- Only attempt external inference with an explicitly configured free route. Never store provider credentials in project artifacts.
- On the local production preview, the directory example passed through the standard settings UI with Qwen. The first free cloud attempt failed without sufficient diagnostics. A repeat with phase-only diagnostics returned two OpenRouter HTTP 200 responses and passed the linked tool call, receipt, visible source and date checks. This was an isolated test with transport-level authorization. It does not certify direct browser CORS, the deployed revision or official P2.
- The hosted manifest exposed only directory and status at the last inspection. The local candidate also exposed Scout and publication search. Public scripted conformance passed without inference. Publishing and verifying the hosted candidate remain pending.

## Free cloud analysis

- Implemented three editable EN/RU drafts, shared free-only request validation and live publication receipts. Verified the preview with real OpenRouter free calls through the [test transport](../local-model.md#contest-preview). Russian Scout and real-source English publication checks passed. The first comparison failed visible text parity. After requesting plain paragraphs the comparison passed with both UNKNOWN and CONDITION_CONFLICT. The key endpoint then reported USD 0 usage and USD 0 limit.
- Isolated build, 141 Vitest tests, 100 Node tests, browser suite and 23 scripted runtime cases passed. After the comparison wording change the build and focused browser test passed again. Inspected both languages at 390 and 1280 px. Files-only returned 1 for the omitted page check. Both full scripted Stage 1 checks returned 0. No deployment, direct browser credential test or organizer P2 verification.

## 2027-01-01 · Stage two monitoring

[Automatic monitoring](../scout.md#automatic-monitoring) covers Lithuanian education procurement and municipal intake leads. The initial local sample contained 50 tenders, 41 named award results and one known announcement. Further coverage needs pagination and independent provider checks. Public rankings remain unchanged.

Daily monitoring now uses the [Scout workflow](../../.github/workflows/scout.yml). Confirm the first run and check subsequent reports for source errors and cache resets.

## 2027-01-01 · Source availability

The first successful [TED run](https://github.com/kristilight/socialbridge-open-agentic-web/actions/runs/53144039688) stored 50 tenders and 41 named award results. The [dated publication fallback](../publication-search.md#dated-source-fallback) is separate. Two local captures matched on publication links and British Council sentence fingerprints. Refresh the publication snapshot before day seven and check the deployed source statuses again.
