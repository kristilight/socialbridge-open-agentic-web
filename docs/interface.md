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
