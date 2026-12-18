# Devpost submission draft

## Project title

**SocialBridge: Real local resources, safer agent handoffs**

## One-line pitch

SocialBridge searches a source-linked directory of real public learning and social-support resources, then demonstrates how an open agent handoff can recover safely from uncertain outcomes.

## Description

Finding free language learning, social assistance, or a volunteer role can mean searching several organizations and decoding different eligibility rules. SocialBridge gives a person in Vilnius one bilingual place to search a curated directory of public opportunities, see the provider-published conditions and research date, and open the original source. The directory includes free British Council materials and USA Learns English courses, a Vilnius library English conversation club, municipal social-benefit guidance, Lithuanian Red Cross integration and volunteering services, and municipality-funded Lithuanian courses.

The app does not infer legal eligibility or promise a place. It distinguishes confirmed facts from missing information, warns when the source does not list a current schedule or intake, and sends the user to the provider to confirm. Search runs over the local, source-linked index; it is not represented as a live crawl or an availability feed.

Open Agentic Web gives the project a second, technically distinct role. The app publishes machine-readable agent networks and includes three separately hosted, fictional peers so judges can inspect consent-based cross-origin discovery and failure handling. The sites and their offer catalogs are labeled as simulations; they do not represent the real organizations in the opportunity directory. This makes the peer protocol reproducible without pretending that an NGO authorized an integration.

OpenHandoff is reusable independently of the Social Helper interface. It records user confirmation, a stable idempotency key and provider evidence. When a simulated write times out, the result stays unknown until an exact provider lookup resolves it. A retry is blocked unless the fixture confirms no matching operation; a provider with no verifier remains unresolved for human review. The handoff scenarios are test fixtures and never submit real applications or bookings.

## What is new here

- A useful civic-service directory grounded in official provider pages, with source, checked date, published criteria and explicit uncertainty on every card.
- A separation between real public information and simulated agent transactions, so judges and users can see which claims come from each.
- A bilingual experience that points people back to source organizations instead of making a chatbot the authority for legal eligibility or service availability.
- An open, inspectable multi-origin agent protocol walkthrough using independent test sites and per-origin consent.
- OpenHandoff, a small reusable state machine for unknown outcomes, idempotency, exact verification and safe recovery, independent of the app UI.

## Verified public sources

Checked 18 December 2026. Links are the authority; event times, openings, intake and eligibility may change.

- British Council LearnEnglish: https://learnenglish.britishcouncil.org/online-courses
- USA Learns free adult English courses: https://www.usalearns.org/learn-english-online?isTeacher=False
- USA Learns student help and course details: https://www.usalearns.org/need-help-students
- Adomas Mickevičius County Public Library clubs: https://www.amb.lt/lt/veiklos/kvieciame/klubai-bibliotekoje/1375
- Vilnius social-welfare guidance for foreign residents: https://foreigners.vilnius.lt/en/social-welfare/
- Vilnius Social Benefits Division: https://sis.vilnius.lt/
- Lithuanian Red Cross Integration Programme: https://redcross.lt/veiklos/integracijos-programa/
- Lithuanian Red Cross volunteering: https://redcross.lt/veiklos/prieglobscio-ir-migracijos-programa/savanoryste/
- Vilnius free Lithuanian courses for foreign residents: https://foreigners.vilnius.lt/lietuviu-kalba/

## What is and is not real

The organizations and linked information in the source directory are real. The three cross-origin peer sites, their agents/catalogues, and every booking receipt, outage and operation history in OpenHandoff are simulated. The app does not transmit personal data to providers or submit real applications. Eligibility and present availability are always for the provider to confirm.

## Built with

React, TypeScript, Vite, the organizer's browser runtime, JSON agent networks, IndexedDB with browser-storage fallback, Node.js, and Vitest.

## Testing instructions

Open the public app in a current desktop or mobile browser. Search for **free English in Vilnius** and open the British Council source; then search **social support Vilnius** and inspect the municipality and Red Cross details. Open source links in their original pages and notice when the catalog explicitly says a date, price, opening or eligibility rule is unknown.

For the protocol demo, use **Test demo agent sites** and approve the read-only, simulated peer lookup. For OpenHandoff, choose an outcome under **Demo scenario** and select **Run simulated handoff**. Try accepted-but-response-lost, confirmed absence, provider-without-verifier and pre-send outage. None of these actions contacts the real organizations. Judges can review the deterministic flow without a model key; a visitor-selected BYOK key is needed only for a live language-model turn.

## Video script (target: 1:45)

**0:00–0:10 — Need and trust boundary**  
“SocialBridge helps a person in Vilnius search real public learning and support resources. It links to each provider and shows when we checked the page. The agent peers and transaction demo are clearly marked simulations.”

**0:10–0:32 — Real-source search**  
Search for free English in Vilnius. Show the British Council free learning materials, open the official source, and explain that they are self-study rather than a local class. Search for English practice and show the library club, noting that the next meeting and price must be confirmed. Search for social support and show the municipal eligibility guidance and the Red Cross programme criteria.

**0:32–0:48 — Open Agentic Web boundary**  
Show the simulated peer-network panel and its explicit label. Approve a read-only lookup and show the three independent origins. Explain that these fictional sites demonstrate cross-origin manifest and network discovery; they are not the real organizations linked in the directory.

**0:48–1:15 — OpenHandoff**  
Choose “Provider accepted · response lost” and run the simulated handoff. Show `outcome_unknown`. Verify using the same idempotency key; show the matching provider fixture record without creating a duplicate. Then show “Provider cannot verify” remains unknown and cannot retry.

**1:15–1:32 — Reusable module**  
Open `packages/openhandoff/`. Point to the standalone API and tests. Explain that real recovery depends on the external provider exposing trustworthy verification or idempotency support.

**1:32–1:45 — Close**  
“SocialBridge makes trustworthy public information easier to find and makes the agent handoff rules visible. Real sources stay linked to their publishers; simulated agent writes stay in the demo.”

Record the final screen capture only after retesting every shot against the deployed URL. Keep the final video below two minutes, upload to YouTube as public, and use only media you have permission to publish.
