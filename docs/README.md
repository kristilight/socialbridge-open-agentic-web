# SocialBridge documentation map

Start with the [product overview](../README.md). A visitor can find a service, inspect its source and save an option. A funding signal can guide research. It cannot confirm enrollment. Partner requests use fictional sites and require user approval.

## Choose a starting point

- **Visitor** · [Try a search](../README.md#try-a-search), then [interpret missing conditions](product.md#what-counts-as-a-useful-result).
- **Contributor** · [Choose a process](development.md#choose-a-process), trace the owner below and [select checks](testing.md#select-checks-by-change).
- **Source reviewer** · [Review a record](scout.md#changing-a-record) or [inspect monitoring results](scout.md#automatic-monitoring). Keep observations separate from published records.
- **Presenter** · [Rehearse](rehearsal.md), [check the candidate](deployment.md) and review the [draft claims](submission.md#claims-and-capture-list).

## First session

**Working tree note · 2027-01-01.** The [documentation review](plans/2027-01-01-documentation.md) covers local additions. If links to browser models, source evidence or Scout tools fail in a checkout, compare the [candidate files](deployment.md#check-the-candidate) before following those procedures.

1. Read the [product brief](product.md) and check [task plans](plans/README.md). Separate acceptance criteria from implementation and historical results. My plan in the UI is a visitor bookmark list.
2. Run `git rev-parse --show-toplevel HEAD`, `git worktree list`, `git --no-optional-locks status -sb`, `git diff --stat` and `git diff --cached --stat`. Inspect new files too. A checkout of HEAD alone can omit imports, tests and docs present in the working tree.
3. Pick one route below. Read its implementation and closest test before editing. [Development setup](development.md) explains what writes files and how to isolate runs. Local instructions and private journals may be absent from another clone.
4. Trace a small example. Search for free in-person English practice in Vilnius. Follow the [directory rules](scout.md#matching-and-records) from query to price caveat. Compare the [tool projection](runtime-check.md#action-contracts) and try the same intent in RU. If a date or answer changes, inspect the record and review clock before changing expectations.

## Find the owner

| Question | Read first | Follow into the project |
| --- | --- | --- |
| How do I run or verify a change? | [Development](development.md) and [test selection](testing.md#select-checks-by-change) | [Build configuration](../vite.config.ts) and [scripts](../package.json) |
| Who is the pilot for and what assumptions need testing? | [Pilot guide](pilot.md) and [dated market research](market.md) | [Competition research](competition-research.md) for historical context |
| Where does a user action go? | [Architecture](architecture.md) | [React state](../src/App.tsx) and [directory matcher](../src/lib/opportunity-search.mjs) |
| How should the interface behave in EN and RU? | [Interface](interface.md) | [Styles](../src/design.css) and [localization](../src/lib/localize.ts) |
| Is this a service, a signal or a live publication? | [Scout](scout.md) | [Directory](../data/verified-opportunities.json), [signals](../data/scout-signals.json), [live search](../api/search.js) |
| What survives reload or storage loss? | [State and recovery](architecture.md#state-ownership) | [Browser fixture](../src/lib/provider.ts) and [local partner transport](../src/lib/peer-handoff.ts) |
| Why do related suggestions differ from the main cards? | [Semantic search](interface.md#semantic-search-and-answer-checks) | [Ranking and fallback checks](testing.md#select-checks-by-change) |
| How can I check a chat claim? | [Source comparison](interface.md#comparing-answers-with-the-original-page) | [Evidence API](publication-search.md#source-excerpts) and [request boundaries](architecture.md#request-boundaries) |
| What can leave the browser? | [Publication API](publication-search.md) and [runtime actions](runtime-check.md#action-contracts) | [Transport guard](../src/lib/runtime-guard.ts) and [hybrid chat](../src/lib/directory-chat.ts) |
| What happens after a partner stops responding? | [Peer handoff](peer-handoff.md) and [recovery decisions](runtime-check.md#reading-a-recovery-receipt) | [OpenHandoff contract](../packages/openhandoff/README.md) and [tests](testing.md). An unknown outcome blocks a retry. |
| How can I verify model and runtime behavior? | [Local model](local-model.md) and [runtime checks](runtime-check.md) | [Directory stress test](qwen-search.md) and [available scripts](../package.json) |
| How do I prepare a demo or release? | [Rehearsal](rehearsal.md) and [deployment](deployment.md) | [Submission material](submission.md). Verify the target deployment separately. |

## Maintaining this map

Keep current behavior in the guide closest to the implementation. Link new guides here. Record unfinished work and verification in [task plans](plans/README.md). Preserve [research snapshots](history/scout.md), [earlier replay](history/replay.md) and [alternative storyboard](history/storyboard.md) as dated context. Keep drafts, model traces, test evidence and live deployment claims separate.
