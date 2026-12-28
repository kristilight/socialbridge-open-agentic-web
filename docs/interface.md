# SocialBridge interface guide

The main journey starts with a local directory query, an official source and a saved option. A separate path lets a visitor inspect fictional partner requests and decide whether to approve them. A local model can read the ledger. Only the user can approve a claim.

## Components and states

- App.tsx owns preferences, selection, the query, plan, operation state and dialogs. Navigation keeps the query while the user visits another tab. The search context shows alternate result counts separately from the directory summary. Preferences are local and do not establish eligibility.
- OpportunityCard presents the provider, terms, intake, cost and action. Expand the source and criteria to see the language, caveats and supporting link. Unknown and future intake have a labelled line marker. A published offer can still require confirmation.
- ScoutPanel groups dated leads by what a person can do now. EvidenceTrail lists only the actual source steps in data order. A grant or procurement can appear without an enrollment link. No polling is implied.
- AgentActivity observes the current runtime trace. It renders allowlisted action labels, durations and outcomes. The disclosure omits raw prompts, provider payloads and credentials. Official model settings remain under runtime control.
- The handoff rail separates the simulation label, state, operation ID and recovery control. Unknown results block resubmission. Use the same ID to check a receipt.

## Visual system

Two overlapping arches and the sun connect the mark to the custom river illustration. The landscape sits outside the keyboard path. Display headings use Georgia and body copy uses local Segoe UI or Arial. No external fonts are loaded. The canvas is warm white, the text is deep green and the primary action uses evergreen. Amber marks uncertainty. A blue outline marks keyboard focus. Color always accompanies text.

The shell caps at 1220 CSS pixels. Container queries adapt the header, search and results to available width, including under CSS zoom. Below 950 pixels the status rail follows the results. The shortcuts above results link directly to the chat, demo and publication lookup. The search keeps a single row at narrow widths. Motion is brief and optional. Tokens and breakpoints live in src/design.css. The Scout and runtime styles live in src/scout-design.css and src/agent-design.css.

## Verification

Run npm run test:design with Chrome and port 5261 free. The local browser matrix covers English and Russian at nine viewport sizes and includes a 200% CSS zoom check at 1280. See coverage/design/after/report.json and the individual screenshots. Run npm run test:browser separately for axe and ledger regressions. Use npm run demo:rehearse for real inference. The simulated operation test alone cannot establish that the model invoked a tool.

## Design references

The visible [Idealist](https://www.idealist.org/) search strip and [Perplexity](https://www.perplexity.ai/) prompt informed the single primary input. [InfoFinland](https://www.infofinland.fi/en) keeps language choice near the entry point. The [European Youth Portal](https://europa.eu/youth/solidarity_en) separates programme identity and participation actions. [Linear](https://linear.app/) and [Notion](https://www.notion.com/) use a short headline and one dominant task. [Wise](https://wise.com/) uses strong typography and a prominent action. [Khan Academy](https://www.khanacademy.org/) places search next to navigation. Observations are limited to public entry screens. No third-party artwork is included.
