# Devpost submission draft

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

## Verified public sources

Each [directory record](../data/verified-opportunities.json) carries its own check date. Event times, openings, intake and eligibility may change. Selected sources follow.

- British Council LearnEnglish: https://learnenglish.britishcouncil.org/online-courses
- USA Learns free adult English courses: https://www.usalearns.org/learn-english-online?isTeacher=False
- USA Learns student help and course details: https://www.usalearns.org/need-help-students
- Adomas Mickevičius County Public Library clubs: https://www.amb.lt/lt/veiklos/kvieciame/klubai-bibliotekoje/1375
- Vilnius social-welfare guidance for foreign residents: https://foreigners.vilnius.lt/en/social-welfare/
- Vilnius Social Benefits Division: https://sis.vilnius.lt/
- Lithuanian Red Cross Integration Programme: https://redcross.lt/veiklos/integracijos-programa/
- Lithuanian Red Cross volunteering: https://redcross.lt/veiklos/prieglobscio-ir-migracijos-programa/savanoryste/
- Vilnius free Lithuanian courses for foreign residents: https://foreigners.vilnius.lt/en/lithuanian-language/
- Kursuok career consultations: https://www.kursuok.lt/krypties-kompasas/konsultuokis/
- Vilnius community family services: https://www.spcentras.lt/bendruomeniniai-seimos-namai/

The additional funding, procurement and programme evidence is linked in the [Scout evidence index](../data/scout-signals.json).

## What is and is not real

The organizations and linked information in the source directory are real. The three cross-origin peer sites, their agents/catalogues, and every booking receipt, outage and operation history in OpenHandoff are simulated. No real application is submitted. The optional chat sends the visitor's message to the selected inference provider. Eligibility and present availability are always for the provider to confirm.

## Built with

React, TypeScript, Vite, the organizer's browser runtime, JSON agent networks, IndexedDB, Node.js, and Vitest.

## What we learned and what comes next

Two facts proved easy to confuse. A city can commission training before anyone can enrol. A provider can accept a request before the browser sees a reply. We needed a participant-facing source in the first case and a matching receipt in the second. Our next test is whether newcomers can identify which condition still needs checking. Before real bookings we would also need a provider sandbox and an agreement on how to verify the original request.

## Testing instructions

Open the public app in a current desktop or mobile browser. Search for **free English in Vilnius** and open the British Council source; then search **social support Vilnius** and inspect the municipality and Red Cross details. Open source links in their original pages and notice when the catalog explicitly says a date, price, opening or eligibility rule is unknown.

For the protocol demo, use **Test demo agent sites** and approve the read-only, simulated peer lookup. For OpenHandoff, choose an outcome under **Demo scenario** and select **Run simulated handoff**. Try accepted-but-response-lost, confirmed absence, provider-without-verifier and pre-send outage. None of these actions contacts the real organizations. Judges can review the deterministic flow without a model key; a visitor-selected BYOK key is needed only for a live language-model turn.

For a fresh run, open a separate clean browser profile. After a lost response, verify that the same operation has one attempt and one matching simulated receipt. For the unverifiable case, expect one attempt with retry blocked. Keep the two cases in separate clean profiles if the original operation is still active.

## Video script (target 1 minute 45 seconds)

For the local Qwen demonstration, use the [timed rehearsal and exact evidence sequence](rehearsal.md). The alternative storyboard below covers the broader product.

Use a fresh browser profile with English selected. Record the deployed build after confirming the two simulations can run consecutively. Keep the presenter’s own voice audible throughout.

**0–15 seconds · Start with a question**

Show the search field and enter “free English in Vilnius”.

> If you’ve just arrived in Vilnius, where can you practise English for free? I built SocialBridge to help people check an offer before they spend time applying.

**15–35 seconds · Inspect the evidence**

Show the dated free materials and compare the library club. Open Scout, clear the previous query and find “Job-search training for foreign residents” under **Watch for updates**. Expand the source trail.

> I can study for free online. For the library club, I still need to ask about cost and dates. Scout also found a city tender for job-search training. The supplier deadline has passed. I can save the lead while I wait for a participant announcement.

**35–60 seconds · Show the network and lose a reply**

Show the public manifest's action names. If a genuine model turn is available, show the directory call and source in the answer. Otherwise keep the shot on the declarations. Choose **Test demo agent sites**, approve the read-only request and show the actual statuses.

Select **Provider accepted · response lost**. Choose **Run simulated handoff** and confirm. Pause on **Result unknown**.

> The browser agent has tools for directory search, live publications, Scout and request status. Here are the three fictional sites I’m allowing it to check. Next I’ll confirm a separate simulated booking. The provider accepts it, but the reply never reaches my browser. What should the agent do?

**60–80 seconds · Recover a lost response**

Click **Check provider record**. Point to the verified receipt and the attempt count.

> A second booking could create a duplicate. OpenHandoff keeps the original request key and blocks another attempt. I’ll ask the simulated provider to look up that exact request. Here’s the matching receipt. The attempt count is still one.

**80–95 seconds · Show the limit**

Choose **Timeout · provider cannot verify**, confirm the simulation and check the record. Leave the unresolved status visible.

> This provider can’t check the record. The result stays unknown and there’s no retry button. I need to check directly with the provider before acting again.

**95–105 seconds · Close**

Show the standalone package and return to the app.

> Other teams can reuse OpenHandoff whenever a lost response leaves someone wondering whether their request went through.

## Claims and capture list

| Claim | Reproduce on the release build | Screenshot |
| --- | --- | --- |
| Source and conditions | Compare [catalog](../data/verified-opportunities.json) and expanded result for English practice. Verify the library price and date are marked unknown. | Search, visible source and limits |
| Future opportunity | Expand the [job-search tender](../data/scout-signals.json) in Scout. Verify the supplier date and missing intake evidence. | Watch, original source, manual recheck |
| Public site actions | Inspect the [manifest](../public/agent-manifest.json) and open chat. Only claim model use if a genuine tool trace and model answer agree. | Action trace if available, with keys hidden |
| Separate demo sites | Decline once, then approve discovery and compare hosts with [links](../public/links.json). | Consent and resulting site statuses |
| Recovery | Compare accepted-but-lost with no verifier in [OpenHandoff](../packages/openhandoff/). Keep the original operation ID in view. | Unknown status, then matching receipt with one attempt |
| Reuse | Review the package imports and [tests](../packages/openhandoff/index.test.mjs). | Optional short code excerpt from your own files |

Use synthetic data and a clean browser profile. Exclude third-party marks, music and protected material unless authorized. Show the app's own source labels instead of filming an outside page without permission. Rehearse on the exact build to be submitted and remove any claim that cannot be reproduced.

## Submission checklist

- [Public app](https://socialbridge-open-agentic-web.vercel.app/) and [source code](https://github.com/kristilight/socialbridge-open-agentic-web)
- Follow the [Stage One evidence guide](competition-research.md) on the final release. Check eligibility, registration, third-party rights, changes since opening and all Devpost fields. Verify all three production peer origins.
- Attach at least one current screenshot. Record your own explanation in the browser and upload a public YouTube video under two minutes.
- Paste the public video URL into Devpost. Verify the links in a signed-out browser before submitting. Include English instructions and translations of any Russian footage. Keep free unrestricted access through the end of judging on 18 January 2027 at 17:00 PST.
- If using Mozilla Otari, follow the [overview](https://cognizant-agenticweb.devpost.com/) for the account email and one or two sentences on a problem encountered and a suggested improvement. Keep account information out of public copy and recordings.
- Still required for this draft are a verified release URL matching the recording, a selected release screenshot, the participant's public YouTube URL and a final check of rights, eligibility and form fields. Submit by 11 January 2027 at 08:00 PST (16:00 UTC).
