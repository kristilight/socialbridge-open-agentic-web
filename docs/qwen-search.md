# Real-model directory stress test

Use this procedure to examine a model turn. For matcher regressions, start with [directory checks](testing.md#select-checks-by-change). If the expected card is already absent from the deterministic results, inspect the query, filters and catalog revision before attributing the miss to Qwen.

Use the [local Qwen setup](local-model.md). Run `npm run dev:local` in one terminal. With no other model jobs active, run these commands in order in another terminal.

```sh
node scripts/qwen-search.mjs after
node scripts/qwen-search.mjs recover
node scripts/qwen-search-review.mjs
node scripts/qwen-search-rank.mjs
node scripts/qwen-search-rank.mjs --bounded
node scripts/qwen-search-verify.mjs
```

The first two commands return 1 for any incorrect strict selection. Inspect the records and continue to review for a completed batch. Ranking uses title and provider without match grades, preserving all caveats in the original records. Bounded mode restricts the answer to actual entries or abstention. Empty lists are handled without an additional model call. The last command also requires a complete baseline in coverage/q100/before. To collect one, run node scripts/qwen-search.mjs before on the pre-change version before testing a change. Archive previous coverage/q100 results before rerunning. The scripts write per-case records by phase.

The fixture contains 50 bilingual pairs, including ten typo pairs, five exclusion or constraint pairs and five unrelated pairs. Each positive expects a relevant entry among the first three. Empty results are required for negatives. A match does not establish eligibility, current intake, cost or satisfaction of every preference. In particular, employer involvement in vocational training is unverified. These cases are fixed regressions once used for tuning.

The test client exposes only a read-only query parameter to Qwen. It supplies Vilnius, all categories and the fixture language to the registered Chrome action. The expected ID is withheld. Each first model response, tool call ID, arguments, full result, compact tool receipt, model response ID and token counts are saved locally. This checks tool use under a controlled prompt. It does not exercise unrestricted chat routing, live web search or handoffs.

Before uses an unconstrained final response. After requests one digit and retries a missing call once with required tool choice. Recover reframes only requests for which neither attempt emitted a call. Review uses the same local model for a separate topic relevance decision from each saved shortlist. It does not execute the tool again. The verifier checks the fixture hash, call identities, receipt contents and selected IDs independently of the runner's stored score. It exits 1 if any reviewed or ranked selection is incorrect.

## Ordinary local chat regression

This route exercises constrained selection and application formatting. Use the [model evidence checks](local-model.md#evidence) to evaluate a raw assistant answer.

Start the local app with `npm run dev:local`. Wait for the model checksum check to succeed. Use a separate terminal for the browser checks. The browser test requires Chrome. Use a fresh output name per run to keep evidence from different runs separate.

```sh
node scripts/chat-search-check.mjs batch
node scripts/chat-search-verify.mjs batch
```

For a focused check, append case IDs to the browser command, for example `node scripts/chat-search-check.mjs smoke en14 ru14`. The verifier requires the complete batch. It checks unique completion and tool IDs, the tool arguments and actual result, rank input and output, source metadata, answer text and network boundaries. The logs under `coverage/chat100` contain synthetic cases only. Never run this capture on personal chat history.

The local chat adapter handles short initial directory requests. It leaves conversation history, Scout, external partner workflows and non-local mode to the regular runtime. Qwen requests the registered read action. The action returns dated results. Only the original query and up to three titles with provider names enter the second model prompt. Request metadata carries the original call ID. Qwen may select an available letter or abstain with X. For empty lists the grammar permits only X. The app attaches the selected directory facts and source to the visible choice. The displayed source text is application formatting, not free-form model output.

The browser test fills the normal chat input and clicks Send in an isolated context per case. A pass-through observer records the registered action's actual invocation and return value. The test does not call the action directly, substitute model answers or provide expected IDs to the app. A successful lookup is distinct from a correct choice. The fixed set measures regression behavior on new conversations, not general accuracy, multilingual follow-up quality, live vacancies or eligibility.
