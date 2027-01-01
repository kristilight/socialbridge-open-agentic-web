# Devpost submission draft

Working copy for the entrant. Resolve the [checklist](#submission-checklist) before submitting.

For each claim, identify the [candidate revision](deployment.md#check-the-candidate), environment and supporting scene. Remove claims that rely on a different build. Keep [pilot goals](pilot.md) separate from measured outcomes and [scripted checks](runtime-check.md#scripted-browser-checks) separate from model evidence.

## Project title

**SocialBridge: Real local resources, safer agent handoffs**

## One-line pitch

SocialBridge helps newcomers in Vilnius find overlooked opportunities, check the evidence and see how agents can recover a lost booking response safely.

## Description

Finding free language learning, social assistance, or a volunteer role can mean searching several organizations and decoding different eligibility rules. SocialBridge gives a person in Vilnius one bilingual place to search a curated directory of public opportunities, see the provider-published conditions and research date, and open the original source. The directory includes free British Council materials and USA Learns English courses, a Vilnius library English conversation club, municipal social-benefit guidance, Lithuanian Red Cross integration and volunteering services, and municipality-funded Lithuanian courses.

The app does not infer legal eligibility or promise a place. It distinguishes confirmed facts from missing information, warns when the source does not list a current schedule or intake, and sends the user to the provider to confirm. A separate live publication search reads official public indexes and the National Library feed using fixed topics without a key. The results may describe past events and closed programmes and remain leads until the original provider confirms the conditions.

SocialBridge Scout follows the evidence from public funding and procurement to provider announcements and usable services. The same browser-based search supports both the bilingual interface and Social Helper's registered Scout action. It distinguishes published access routes, leads to watch, and unclear or closed intake. For example, a funded job-search training tender does not imply a free course is accepting participants. People can save leads for a manual recheck and follow the original sources.

The app publishes machine-readable agent networks. Three fictional partner sites on separate origins let visitors approve a read-only check and inspect the results. The real organisations in our directory receive no booking requests.

OpenHandoff is reusable independently of the Social Helper interface. It records user confirmation, a stable idempotency key and provider evidence. When a simulated write times out, the result stays unknown until an exact provider lookup resolves it. A retry is blocked unless the fixture confirms no matching operation; a provider with no verifier remains unresolved for human review. The handoff scenarios are test fixtures and never submit real applications or bookings.

## What is new here

- A useful civic-service directory grounded in official provider pages, with source, checked date, published criteria and explicit uncertainty on every card.
- A separation between real public information and simulated agent transactions, so judges and users can see which claims come from each.
- A bilingual experience that points people back to source organizations instead of making a chatbot the authority for legal eligibility or service availability.
- An open, inspectable multi-origin agent protocol walkthrough using independent test sites and explicit consent for a read-only check of the listed origins.
- OpenHandoff, a small reusable state machine for unknown outcomes, idempotency, exact verification and safe recovery, independent of the app UI.

## Evidence

Follow each source and check date in the [directory](../data/verified-opportunities.json) and the [Scout index](../data/scout-signals.json). The [research log](history/scout.md) explains how funding records were matched to providers.

## What is and is not real

The organizations and linked information in the source directory are real. The three cross-origin peer sites, their agents/catalogues, and every booking receipt, outage and operation history in OpenHandoff are simulated. No real application is submitted. The optional chat sends the visitor's message to the selected inference provider. Eligibility and present availability are always for the provider to confirm.

## Built with

React, TypeScript, Vite, the organizer's browser runtime, JSON agent networks, IndexedDB, Node.js, and Vitest.

## What we learned and what comes next

Two facts proved easy to confuse. A city can commission training before anyone can enrol. A provider can accept a request before the browser sees a reply. We needed a participant-facing source in the first case and a matching receipt in the second. Our next test is whether newcomers can identify which condition still needs checking. Before real bookings we would also need a provider sandbox and an agreement on how to verify the original request.

## Testing and recording

### Short demo for the entrant

Use your own narration. Record the browser with synthetic queries in a clean profile. Label the environment on each cut. Keep the public site's build and the local model run separate.

| Time | Show | Suggested narration |
| --- | --- | --- |
| 0–20 s | Public directory, type **free English** and expand **Source and eligibility** on the British Council card | I just moved to Vilnius. I want to learn English without paying. SocialBridge shows me which materials I can use without an account and which features require me to be eighteen. |
| 20–40 s | Highlight the checked date and **Open source page** | I can start studying online today. If I need a teacher, I still need to find a class. This page tells me exactly what the provider published and when it was checked. |
| 40–65 s | Local Chrome, Qwen3 directory example and tool receipt | The browser agent asks the directory for evidence. I compare the answer with the provider link and review date. The model runs on this computer. The same directory also works with AI turned off. |
| 65–90 s | Clear the search, open Scout and expand the Career Compass timeline | A public project can point me towards career advice. I can trace the project to the provider, but intake is unknown. My next step is to check the provider's page before making plans. |
| 90–105 s | Show the Scout provider link and the open question | I now have two useful next steps. I can use a learning resource immediately and ask a specific provider whether consultations are open. |

For the local scene follow the [contest preview](local-model.md#contest-preview). Omit it if you cannot reproduce the call. Keep all footage in English or supply translations. Do not display keys, personal details or third-party pages without permission.

Follow the [judge walkthrough](../README.md#a-quick-check-for-judges) on the verified candidate. Repeat with **social support Vilnius** and inspect the municipality and Red Cross details. Use a clean profile per unresolved operation.

The [family walkthrough](rehearsal.md) includes local Qwen and simulated partner writes. Label these separately and include only claims supported by the release being shown.

## Claims and capture list

| Claim | Reproduce on the release build | Screenshot |
| --- | --- | --- |
| Source and conditions | Compare [catalog](../data/verified-opportunities.json) and expanded result for English practice. Verify the library price and date are marked unknown. | Search, visible source and limits |
| Future opportunity | Expand the [job-search tender](../data/scout-signals.json) in Scout. Verify the supplier date and missing intake evidence. | Watch, original source, manual recheck |
| Public site actions | Inspect the [manifest](../public/agent-manifest.json) and open chat. Only claim model use if a genuine tool trace and model answer agree. | Action trace if available, with keys hidden |
| Separate demo sites | Decline once, then approve discovery and compare hosts with the deployed `/links.json` ([source template](../public/links.json)). | Consent and resulting site statuses |
| Recovery | Compare accepted-but-lost with no verifier in [OpenHandoff](../packages/openhandoff/). Keep the original operation ID in view. | Unknown status, then matching receipt with one attempt |
| Reuse | Review the package imports and [tests](../packages/openhandoff/index.test.mjs). | Optional short code excerpt from your own files |

Use synthetic data and a clean browser profile. Exclude third-party marks, music and protected material unless authorized. Show the app's own source labels instead of filming an outside page without permission. Rehearse on the exact build to be submitted and remove any claim that cannot be reproduced.

## Submission checklist

- [Public app](https://socialbridge-open-agentic-web.vercel.app/) and [source code](https://github.com/kristilight/socialbridge-open-agentic-web)
- Follow the [Stage One evidence guide](competition-research.md) on the final release. Check eligibility, registration, third-party rights, changes since opening and all Devpost fields. Verify all three production peer origins.
- Attach at least one current screenshot. Record your own explanation in the browser and upload a public YouTube video under two minutes.
- Paste the public video URL into Devpost. Verify the links in a signed-out browser before submitting. Include English instructions and translations of any Russian footage. Keep access free through the judging period in the [rules guide](competition-research.md).
- If using Mozilla Otari, follow the [overview](https://cognizant-agenticweb.devpost.com/) for the account email and one or two sentences on a problem encountered and a suggested improvement. Keep account information out of public copy and recordings.
- Still required for this draft are a verified release URL matching the recording, a selected release screenshot, the participant's public YouTube URL and a final check of rights, eligibility and form fields.
