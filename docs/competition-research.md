# Open Agentic Web Challenge • SocialBridge evidence guide

Devpost rules checked 30 December 2026 for timing, submission materials and judging. Overview and technical baseline reviewed 27 December 2026. This guide describes the evidence to collect on the intended release. A local test cannot certify a deployment.

## What governs the entry

The [Devpost rules](https://cognizant-agenticweb.devpost.com/rules) (§§1, 3–6) and [challenge overview](https://cognizant-agenticweb.devpost.com/) give a deadline of **11 January 2027, 16:00 UTC**. Maintain free unrestricted judging access through **19 January 2027, 01:00 UTC** (18 January, 17:00 PST). The [schedule](https://cognizant-agenticweb.devpost.com/details/dates) lists the opening 15 minutes later than the rules. Use the rules' 11 November 2026, 20:00 PST opening for the technical baseline.

Section 4 refers to the specification at opening. The last upstream main commit returned by GitHub through 04:00 UTC on 12 November is [e4a8727, 03:57:53 UTC](https://github.com/cognizant-ai-labs/agentic-web/blob/e4a8727d5c6807233b8976f28494bbdac7bc1c6e/docs/worldwide_agentic_web_mvp_spec.md). Treat this as a reproducible snapshot. Also review the [current specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md), [reference implementation](https://github.com/cognizant-ai-labs/agentic-web) and [checker guide](https://github.com/cognizant-ai-labs/agentic-web/blob/main/conformance/README.md) before recording.

Devpost describes model settings and cross-site calls as optional. The specification's §6 interoperability demonstration goes further. Demonstrate both when claiming interoperability. The optional Otari account is separate from project access.

## Stage One • pass/fail

| Gate | Implementation | Evidence to collect |
| --- | --- | --- |
| Eligible entrant, authorized representative if applicable, original work and rights | Entrant records | Check majority, residency exclusions and conflicts under §3. Confirm third-party permissions and describe significant work since opening if pre-existing. |
| Public site in a current browser | [App](https://socialbridge-open-agentic-web.vercel.app/), Vite build | Open signed out over HTTPS. Repeat the recorded flow without special access. Match deployed revision to recording. |
| Public network and metadata | [Manifest](../public/agent-manifest.json), [Social Helper](../public/social_helper.network.json), [OpenHandoff](../public/openhandoff_demo.network.json) | Fetch each JSON with CORS. Check exact names, resolved Neuro SAN graph, router, peer policy and action references. |
| Browser runtime, UI and grounded action | [Runtime](../public/runtime/), [UI](../src/App.tsx) | Open chat. Independently record registration, invocation, returned source and model use. Show an internal agent call and a site tool. Exercise both default and visitor-selected paths. |
| Composition under §6 | [Links](../public/links.json), [independent sites](../sites/) | Deny, then approve an exact peer. Distinguish artifact fetching from running the remote graph locally. Confirm no key/private fields cross origins and the router stays fixed. Reject denied origins, malformed graphs, cycles and budget overruns visibly. |
| Submission contents | [English draft](submission.md) | Match claims to build. Supply URL, description, at least one screenshot, public YouTube URL, browser footage and entrant explanation. Target under two minutes. Verify media permissions and English translations. |

The repository wrapper [scripts/conformance.mjs](../scripts/conformance.mjs) uses a scripted model for browser QA. Files-only mode ends in FAIL by design. A scripted pass cannot establish model behavior. From a clean checkout of the organizer's checker, record its SHA and run `node conformance/check_site.mjs https://socialbridge-open-agentic-web.vercel.app/` with working Chrome. Inspect the final result **and** page.model. If model access is unavailable, state that explicitly. Never put a credential in the recording or site. Verify the actual tool response against the answer separately.

## Stage Two • 25% each, tie breaks in this order

1. **Technological Implementation.** Show an agent using the directory, then show how the separate fixture resolves a missing response. Count actual adapter calls independently of stored rows.
2. **Design.** Ask a newcomer to distinguish a free online resource from an in-person club with unknown cost. Repeat on a phone and with the keyboard.
3. **Potential Impact.** Measure time to an appropriate provider link, incorrect price assumptions and unnecessary retries. Link the [standalone package](../packages/openhandoff/). No user impact study has been completed here.
4. **Quality of the Idea.** Demonstrate two different uncertainties. A listing may omit price, and a timed-out request may already have succeeded. Each needs different evidence before the user proceeds.

## Comparable work and scope

The [dated comparison of services](market.md) suggests a specific test. Can someone tell whether free English materials meet a request for a structured course, then discover a future training lead without mistaking a tender for enrolment? Existing directories already provide multilingual guidance, personalisation and alerts. Show the decision the evidence changes.

[211](https://www.211.org/) provides local resource referrals. [CivicReady Agent](https://devpost.com/software/civicready-agent) describes service search and household preparation plans. [SUTRA](https://devpost.com/software/open-agentic-web-challenge) describes specialist selection, consent and replayable analysis. These are author descriptions, not independently tested comparisons. [Stripe's idempotency documentation](https://docs.stripe.com/api/idempotent_requests) illustrates why a provider's key retention and parameter checks matter. Idempotency alone is established practice.

SocialBridge's strongest demonstration pairs a specific source decision with a separate recovery experiment that preserves consent, the original key and evidence. A plain search can locate the library. It cannot establish the fate of a previous request from an unavailable provider. Independent organizations could publish their own conditions and verification capabilities. Today's three peers illustrate that architecture with fictional data. They do not operate the real listings, and the receipt fixture runs locally.

Prioritize accurate bilingual matching, evidence-based recovery after a reload and an observable cross-origin tool call. Defer broader geography, real submissions and account sync. The largest assumption is that providers can verify the exact request. Before any real integration, require a sandbox contract test for accepted, absent, pending and unverifiable records. Keep unknown outcomes blocked if the contract fails.
