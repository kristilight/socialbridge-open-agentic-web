# SocialBridge interface guide

## Free cloud analysis

Configure OpenRouter as described below before choosing one of the three actions. Use a dedicated zero-spend key. Each button enables the free-only chat guard until reload, preserves any existing draft and waits for Send. Clear the input to insert another question. Review what you share. The cloud provider receives chat context and returned evidence. The Windows test key is never bundled into the site.

- **Check Scout** asks for dated evidence and intake status for the current search or a career example. Funding does not guarantee a place.
- **Find recent publications** uses a fixed topic inferred from the search or English by default. The search endpoint receives only the topic. The receipt gives retrieval time and flags unavailable sources. Contact the provider to verify intake.
- **Compare options** runs a new directory lookup for the current query or a retraining example and asks about the first two results, costs and restrictions. It cannot determine eligibility.

The source panel shows up to three entries from the last lookup. Check the original links before relying on model summaries. Standard chat outside these actions can use a paid profile.

In the standard agent chat, configure the provider first. For an OpenRouter key, check the provider URL is `https://openrouter.ai/api/v1` and choose `openrouter/free` in Advanced settings before saving. Saving reloads the page. Reopen the chat, select **Insert sample question**, review the text and send. Existing drafts are preserved. The runtime keeps the setup in this browser. Use a private session on shared devices.

The latest directory or Scout lookup displays up to three source links with their verification dates in both standard and local modes. These come from the tool, independently of the generated answer. Starting a new turn or using New chat clears the previous source list. A failed model call does not confirm intake. See [contest checks](local-model.md#contest-preview).

The main journey starts with a local directory query, an official source and a saved option. A separate path lets a visitor inspect fictional partner requests and decide whether to approve them. A local model can read the ledger. Only the user can approve a claim.

## Components and states

The local directory uses age and confirmed service language only to break ties after explicit query preferences. Age hints come from adult or minor wording in the title and criteria. No record is removed and no eligibility decision follows. New profiles start with unspecified age and language. The agent tool receives only its explicit arguments. Scout and directory edits share one query, including clearing it.

Radar also compares intake, the computed review boundary and review status. An older snapshot without intake shows a comparison with missing historical data. Save a new snapshot to establish a complete baseline.

- App.tsx owns preferences, selection, the query, plan, operation state and dialogs. Navigation keeps the query while the user visits another tab. The search context shows alternate result counts separately from the directory summary. Preferences are local and do not establish eligibility.
- OpportunityCard presents the provider, terms, intake, cost and action. Format and service language appear alongside price. An English information page alone leaves service language unconfirmed. Expand the source and criteria for notes, caveats and the supporting link. Unknown and future intake have a labelled line marker. A published offer can still require confirmation.
- ScoutPanel groups dated leads by what a person can do now. EvidenceTrail lists only the actual source steps in data order. A grant or procurement can appear without an enrollment link. A due review can downgrade a match without changing its evidence group. See [source review](scout.md#source-review-pilot).
- AgentActivity observes the current runtime trace. It renders allowlisted action labels, durations and outcomes. The disclosure omits raw prompts, provider payloads and credentials. Official model settings remain under runtime control.
- The handoff rail separates the simulation label, state, operation ID and recovery control. Unknown results block resubmission. Use the same ID to check a receipt.

## Interaction checks

| Surface | Owner and behavior | Failure or return path |
| --- | --- | --- |
| Discover | [App](../src/App.tsx) derives results on render. `runCatalogSearch` marks submission and focuses the results heading. Upcoming and closed groups have separate shortcuts. | Check an empty result, conflicting requirements and a price caveat. Preserve the query and category when following a suggestion unless the user resets them. |
| Scout | [ScoutPanel](../src/ScoutPanel.tsx) shares the query, city and category. Group and saved-only filters belong to this mounted panel. | Reopening remounts the panel. Reset clears query, category, group and saved-only mode. Removing a saved item while filtered returns focus to the saved filter. |
| Publications | [LiveSearchPanel](../src/LiveSearchPanel.tsx) owns topic, result, request controller and loading state. | Test cancellation, partial availability, total outage and no matches. Editing a query suggests a topic without starting a request. Check the returned topic before interpreting older results. |
| My plan | Saved directory IDs resolve against current offers. [Radar](../src/Radar.tsx) compares the entire directory by ID, including unsaved entries. | Added and removed IDs appear separately. A storage error shows an alert. The snapshot is manual. Check the return target after removing a bookmark. |
| Activity and chat | App activity, [runtime trace](../src/AgentActivity.tsx) and [persistent operations](architecture.md#state-ownership) have different lifetimes. | A runtime boot error leaves the directory available. An empty trace cannot establish that an operation was never sent. |
| Dialogs | `Modal` handles keyboard containment and Escape. App captures the previous focus target. | Test Tab, Shift+Tab, Escape, cancellation and return focus. Verify no peer request on decline and no write on dismissing confirmation. |

Radar compares the combined cost, schedule, availability, criteria, language and place strings. A title, URL or checked-date change alone will not trigger a terms change. Snapshot text comes from the original directory rows even in RU. A removed entry only means it disappeared from the local directory.

For translations, check App messages, component-local labels, matcher reasons and [Russian card copy](../src/lib/localize.ts). The interface switch updates the document language. Preferred service language is stored separately. Compare the same IDs and caveats across locales.

## Visual system

Two overlapping arches and the sun connect the mark to the custom river illustration. The landscape sits outside the keyboard path. Display headings use Georgia and body copy uses local Segoe UI or Arial. No external fonts are loaded. The canvas is warm white, the text is deep green and the primary action uses evergreen. Amber marks uncertainty. A blue outline marks keyboard focus. Color always accompanies text.

The shell caps at 1220 CSS pixels. Container queries adapt the header, search and results to available width, including under CSS zoom. On Discover the simulation follows the directory at all sizes. From 960 pixels, filters and links to the first result of each match group sit beside the cards. The cards retain tool order. Returning from a saved item restores the plan button when it still exists. The shortcuts above results link directly to the chat, demo and publication lookup. The search keeps a single row at narrow widths. Motion is brief and optional. [main.tsx](../src/main.tsx) imports [base styles](../src/styles.css) and the [design layer](../src/design.css). Check the cascade and container width before adjusting a breakpoint. Scout and runtime components import [Scout styles](../src/scout-design.css) and [agent styles](../src/agent-design.css).

## Verification

Run npm run test:design with Chrome and port 5261 free. The local browser matrix covers English and Russian at nine viewport sizes and includes a 200% CSS zoom check at 1280. See coverage/design/after/report.json and the individual screenshots. Run npm run test:browser separately for axe and ledger regressions. For real inference use the [local model checks](local-model.md). Repeat with native 200% zoom and a screen reader as described in [testing](testing.md). The simulated operation test alone cannot establish that the model invoked a tool.

## Design references

The visible [Idealist](https://www.idealist.org/) search strip and [Perplexity](https://www.perplexity.ai/) prompt informed the single primary input. [InfoFinland](https://www.infofinland.fi/en) keeps language choice near the entry point. The [European Youth Portal](https://europa.eu/youth/solidarity_en) separates programme identity and participation actions. [Linear](https://linear.app/) and [Notion](https://www.notion.com/) use a short headline and one dominant task. [Wise](https://wise.com/) uses strong typography and a prominent action. [Khan Academy](https://www.khanacademy.org/) places search next to navigation. Observations are limited to public entry screens. No third-party artwork is included.

## Questions and storage

Expand Source and eligibility or open My plan to see provider questions in EN/RU. The prompts distinguish public materials, account verification, appointments, other support routes and intake. A second question covers what is included or how much the service costs. If a plan update fails to persist, the plan warns that changes are tab-only. A later successful save writes the current list.

## Semantic search and answer checks

Enter a query and choose Search by meaning above the results. The [optional worker](../src/semantic.worker.ts) downloads a pinned multilingual MiniLM model and tokenizer from Hugging Face (about 135 MB) and runs ONNX locally using WebAssembly. The provider can see the asset request and IP. Query text and profile data stay on the device. Standard search never waits for the worker. Cancel stops the worker. Changing the query, category, city or language resets suggestions. The browser may cache assets.

The [panel](../src/SemanticSearch.tsx) scores titles (55%) and descriptions (45%) separately. It reuses category and city search, checks explicit format exclusions, published free access, delivery language and evening conditions before scoring, skips closed offers and alternatives and shows at most three related topics above a cosine threshold of 0.32. A similar topic cannot establish eligibility, price or intake. The standard cards and registered search action retain the original rankings.

[The index generator](../scripts/semantic-index.mjs) builds 384-dimensional quantized vectors for public titles and descriptions. Run `node scripts/semantic-index.mjs` after changing the directory or embedding model. This explicitly downloads the pinned model into coverage if missing. Review src/catalog-vectors.json with catalog changes. A revision or text fingerprint mismatch triggers on-device encoding. No user vectors are persisted. [The client](../src/lib/semantic-client.ts) keeps each model in a separate worker for up to three idle minutes, with cancellation and timeout. After building, run `node scripts/semantic-browser.mjs` for offline fallback checks. Add `--live` for real EN/RU queries and a check that a second search reuses the worker without new external requests.

### Comparing answers with the original page

After a directory chat turn choose Check answer against this page in the source receipt. The [endpoint](../api/evidence.js) accepts one catalog ID and fetches the corresponding HTTPS page without redirects, cookies or chat data. It requires HTML within 1 MiB and eight seconds. [The browser](../src/AnswerCheck.tsx) compares normalized phrases with SHA-256 fingerprints of extracted text. It examines up to 20 distinct phrases of 6–600 characters from the first 12,000 characters. Up to 24 passages from the page are available for additional checks, prioritizing recognized statements and directory terms. Content rendered only by JavaScript may be missing.

[Fact comparison](../src/lib/meaning.mjs) recognizes a restricted set of English and Russian expressions for price, dates, registration, format and free learning resources. Values and statuses are compared independently of model scores. Disagreements, mixed evidence and missing support are distinct outcomes. Check the programme, scope and surrounding text on the original page.

Choose Compare by meaning for remaining phrases. This separately downloads [multilingual mDeBERTa](https://huggingface.co/onnx-community/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7-ONNX) and its tokenizer from Hugging Face (about 355 MB). Only model assets are requested. The browser checks up to six unmatched phrases against up to twelve original passages, using the source as premise and the answer as hypothesis. The model runs independently of search. Run `node scripts/meaning-browser.mjs` after building for a live browser check with the pinned model. Cancellation, timeout or failure leaves the initial checks visible.

When the sampled page contains both a matching statement and a recognized conflicting value, the conflict takes precedence over an exact wording badge. The model can suggest support or contradiction at a score of 0.90 or higher. For a borderline match, the browser checks the reverse direction as well. A likely paraphrase requires a forward score of at least 0.75 and a reverse score of at least 0.65. These cutoffs are heuristic. They are not calibrated probabilities. Numerical claims require a structured match. Mismatched negation and condition markers prevent a positive model verdict. A related phrase is a lead for human review. Review translations, exceptions and any conflict manually. No check confirms eligibility, registration or the entire answer.

## Following a funding reference

The EN/RU publication panel displays project code, expense coverage, organisation, application status and deadline when the [publication API](publication-search.md) supplies a pathway. The linked title opens the primary record.

Scout accepts a complete funding code in the existing search field. Expand the opportunity timeline to see the primary funding link and titles of other activities under that reference. Related titles never populate the current activity's contractor or registration stage.

The timeline lists copyable procurement keys. Paste a key such as `documentId=9969473` into Scout to locate its activity.
