# Devpost submission draft

## Project title

**SocialBridge: Local support, openly connected. Safe to hand off.**

## One-line pitch

SocialBridge helps a person find relevant learning and support across independent local agents, then uses OpenHandoff to handle uncertain outcomes without blindly duplicating a booking.

## Description

Free language classes and local support are often listed by different organizations on different websites, with eligibility details scattered across each site. A central chatbot can summarize information, but it does not make those organizations independently discoverable or let people inspect who their agent contacted.

SocialBridge is a bilingual English and Russian social-service navigator built for the Open Agentic Web. Its Social Helper publishes a portable agent network in JSON and uses the organizer's browser runtime. After explicit origin consent, it can connect to separate agent sites, compare their published criteria with a visitor's minimal preferences, and return a source-linked next-step plan. The user confirms any consequential action.

OpenHandoff is the reusable reliability layer. It records the user-approved operation, reuses one idempotency key, and distinguishes a definite receipt from an interrupted request with an unknown outcome. It checks the provider before retrying and only makes retry available after an exact matching receipt or confirmed absence. If a provider cannot verify, the operation stays unknown for human resolution. OpenHandoff is framework-independent and available as a small ESM package with TypeScript declarations and tests.

Every organization, opportunity, eligibility rule, source, update and booking record shown in this challenge build is synthetic. The demo does not contact real assistance providers or submit real applications. No identifying data is needed or shared with peer sites.

## What is new here

- A civic-service workflow whose providers are separate, publicly published agent sites.
- A human-readable source and criteria trail, with simulation and update status displayed on each offer.
- A reusable, browser-side state machine for unknown outcomes, idempotency, provider verification and safe alternatives.
- A deterministic demo that shows the difference between “request not sent,” “provider may have accepted,” “receipt verified,” and “absence verified” without needing a paid model API.

## Built with

React, TypeScript, Vite, the organizer's browser runtime, JSON agent networks, IndexedDB with browser-storage fallback, Node.js, Vitest.

## Testing instructions

Open the public app in a current desktop or mobile browser. Use the Demo scenario menu to select a normal confirmation, accepted-but-response-lost, confirmed-absence, no-verification, pre-send provider outage, or unavailable peer. The simulated provider and all offers are clearly labeled. For the live agent runtime, configure a provider key in the browser settings; judges can review the deterministic flow with no key.

# Video script (target: 1:45)

**0:00–0:08 — Problem and label**  
“Social support is spread across separate organizations. SocialBridge helps people compare local learning and support while showing exactly which agents provided each answer. This build uses simulated organizations and data.”

**0:08–0:26 — Discovery**  
Show the application in a browser. Search in Russian or English for free English lessons and local support in Vilnius. Show the three separate provider nodes. Open the consent card and name the public artifacts the browser will fetch. Approve; show the partner sites responding from different origins.

**0:26–0:42 — Eligibility and evidence**  
Open two opportunity details. Point to age and residence requirements, the fictional source, the update date and the synthetic-data label. Explain that matching stated criteria is not a real eligibility decision.

**0:42–0:55 — Human confirmation**  
Select a course and show the approval dialog. Point out that only the offer, session and idempotency key are part of the simulated request; no name or email is requested. Confirm.

**0:55–1:22 — OpenHandoff**  
Select “Provider accepted · response lost” and run it. Show `outcome_unknown`. Explain that a timeout does not prove a failure. Verify with the original idempotency key; show the provider receipt and success, with no duplicate. Briefly switch to “Timeout · provider confirms absence” to show verification must precede an explicitly approved same-key retry.

**1:22–1:35 — Limit and reusable component**  
Select “Provider cannot verify”; show that it remains unknown and cannot retry. Open the OpenHandoff package in the repository and point to its independent API/tests. Explain that external-provider guarantees depend on their verification support.

**1:35–1:45 — Open web and close**  
Show the public manifest/network JSON and say: “The visitor's browser runs the open agent network, connects to independent sites only with consent, and keeps personal details local. SocialBridge makes that open connection useful for finding support—and makes the handoff safer when people act.”

Record final screen capture only after the actual public URL is deployed and retest every shot against that deployed version. Keep the final video below two minutes, upload to YouTube as public, and use only audio/media you have permission to publish.
