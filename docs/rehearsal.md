# SocialBridge · A family in Vilnius

[Model setup](local-model.md) · [Partner walkthrough](peer-handoff.md) · [Challenge](https://cognizant-agenticweb.devpost.com/) · [Official rules](https://cognizant-agenticweb.devpost.com/rules)

Use this script only for scenes supported by the captured run. Check the original receipt for every date and claim, including any advice added by the model.

Before recording, label each scene with its environment in the shot notes. A hosted directory lookup and a [local partner receipt](peer-handoff.md) need separate labels on screen. If a live source fails, show the unavailable state or omit that claim.

## Recording script · English

Where can my family learn computer skills for free? In Vilnius, SocialBridge takes me to the library’s offer. Classes are free and in person. I’ll ask the branch about language and places.

My teenager also needs a group nearby. Scout follows a funding agreement in Naujininkai to the organisation running a youth group. The provider describes an introductory interview. That gives us a next step, even though intake is unconfirmed.

I ask the local AI to check that lead. It calls Scout and returns the project number, check date and provider link. Intake still says unknown.

Now I switch to a separate, fictional school. No family details go with me. I allow one schedule lookup. The school’s agent returns an evening session at six thirty.

Booking needs separate permission. I check the recipient and time. I can still cancel. This time I confirm once.

The school accepts my request, but the reply is lost. After a reload, OpenHandoff blocks a duplicate. Even when the first check fails, the request stays unresolved.

I approve another check. The receipt matches the original request. One submission, one accepted record. SocialBridge helps my family find opportunities, check the evidence and decide when to act.

## Shot list

Use the seven paragraphs in order. These are editing cues at 135 words per minute. Leave the last ten seconds of the 110-second budget for natural delivery. Keep captions clear of the status and the source. Record the browser with your own voice. Label cuts **Wait shortened** and retain **Local Qwen** or **Fictional school · Simulation** as appropriate.

| Seconds | Browser action | Evidence to hold in view |
|---|---|---|
| 0–16 | Start with the family question over Discover. Enter `free digital skills in Vilnius`. Press Enter by second five. Focus **Open source page**. | Show the [library link](https://www.vcb.lt/lt/informacinio-rastingumo-mokymai), date, free in-person classes and unconfirmed intake and service language. Ask the branch about places. |
| 16–34 | Select Scout. Replace the query with `Naujininkai`. Expand **Evidence trail**. | A separate lead. Follow [agreement 11-585-K-0008](https://2021.esinvesticijos.lt/sutartys/darbas-su-jaunimu-naujininkuose-socialines-atskirties-mazinimas-vilniaus-mieste) to the [provider](https://vilniussocialclub.lt/programos/jaunimo-programa/). Show the introductory interview and unconfirmed intake. |
| 34–47 | Return to Discover, open Agent chat, send the exact evidence request below. Expand Request activity. | Label **Dated lookup · No live crawl**. Enlarge `website_search_scout_signals` between two model responses, then the answer and linked Scout result. Match the project ID, provider URL, check date and UNKNOWN. |
| 47–62 | Cut to a separate local profile. Keep the simulation label visible. Open Agent chat, select the Northstar draft, send and select **Allow** once for the lookup. | Show the consent origin, graph activity and 18:30. Show the exact schedule excerpt below. This is unrelated to the real organisations. |
| 62–72 | Review NS-ENG-01 and the recipient. Escape. Reopen, then **Confirm demo booking** once. | Label **Optional simulation · Separate consent**. The schedule lookup gives no write permission. Only the confirmation starts a claim. |
| 72–85 | Show the unknown outcome. Reload in the same profile. Show the original operation and unavailable verification. | Use the labelled test capture for the deliberately interrupted first check. Label the frames **Lost reply** and **After interrupted check**. Hold on the blocked retry and original ID. |
| 85–100 | Approve a second receipt check. Pause on the matching reference and attempt count. End on the receipt. | Two checks attempted, one reached the school. One claim sent, one accepted record. Compare the receipt to the original operation. A status read sends no new claim. |

## Evidence boundaries

For the Northstar capture the returned sentence was “The fixture code is NS-ENG-01, and the schedule is Tuesdays/Thursdays at 18:30 in Naujamiestis.” Check against the [fictional school graph](../sites/language-school/language_programs.network.json) before using it. The same answer added unsupported booking advice. Label the excerpt **Schedule verified against demo data · Booking advice unverified**. Drop-in applies to a different course. A tool call alone cannot validate all the model's prose.

The family is an illustrative scenario. Scout reads manually reviewed records. Its answer verifies what is in the snapshot. It cannot confirm current enrollment. The two real sources are independent of Northstar.

## Presenter checklist

- Use English, a clean Chrome profile and 1280 × 800 or larger. Hide notifications, credentials, personal information and unlicensed branding. Enlarge the active card and check readability on a phone. Keep the app's simulation label. Suggested screenshot caption — “A free library class with the source, service language and intake shown separately.”
- In an isolated, reviewed copy with dependencies and local weights available, use `npm run dev:local` for the interactive take. Check ports 5173, 18089, 4174–4176. Do not start a second model server. Keep the school process alive through recovery. Never clear an unresolved ledger.
- Local Qwen evidence request, verbatim:

> I live in Vilnius. Look up 'Naujininkai' once in Scout (watch group, all categories). This is only an evidence lookup. Use no other tools. From the first result copy projectId, intake, checkedAt and providerUrl into a JSON object with those four keys. Reply immediately with only that JSON.

- For automated captures on 5196, stop only your own interactive session first. Set a fresh private `SB_DEMO_DIR` per capture. Run `node scripts/model-check.mjs --scout-project` for Scout. For the fictional school set `HANDOFF_CASE=language_programs-allow` in the environment and run `npm run test:model:handoff`. Verify the named PASS, genuine model trace, exact receipt and screenshots. Unset both variables afterwards. Use one uninterrupted Northstar operation for the entire recovery segment. Automated confirmations are test actions. Show actual presenter decisions in a live take.
- If the live check succeeds immediately, describe that result or show the complete labelled test sequence separately. Never splice unrelated requests. For slow inference use a labelled capture with the real delay disclosed. For an absent source show its dated record and say it needs rechecking. If an agent fails, show the error and the last verified evidence with its date. If the receipt cannot be verified, end on unknown and keep resubmission blocked.
- Before submission, independently verify the public build against each claim. Local Qwen and peer writes require local demo mode. Keep them explicitly separate from the public experience. Use the entrant’s own explanation, browser footage, cleared visuals, English materials and at least one current screenshot. Time the entire rendered cut, including titles and credits. Target ≤110 seconds and stay under two minutes. Public YouTube upload and submission require separate approval.

## Jury questions

**Why use an agent for this?** A local search handles simple queries. An agent can retrieve a specific evidence record and, with permission, run a separate site's graph to obtain a schedule.

**What did Scout discover?** A funding agreement points to a provider. The provider describes an interview. Neither proves a place is available. The evidence is curated and dated. A model lookup reads that snapshot.

**Can the model book on its own?** No. It can propose a fictional session. The user reviews the recipient and explicitly confirms the operation.

**Why trust recovery?** The ledger blocks another claim while the outcome is unknown. A matching receipt must identify the operation, key, service and session. A missing receipt leaves the outcome unresolved.

**Does this work with real schools?** No production booking integration is claimed. Separate local origins host fictional partners sharing a process and model. The real directory links visitors to providers.

**How do you know it helps?** The demonstration shows a concrete route to a provider and a safe next step. We have not measured enrollment outcomes or human time savings.

**What can another developer reuse?** The [OpenHandoff package](../packages/openhandoff/README.md) implements a browser ledger and recovery rules. A provider must support reliable verification. There is no universal exactly-once guarantee.

## Other formats

The [earlier replay](history/replay.md) documents `npm run demo:rehearse`. It generates an offline technical replay with different scenes. The [alternative storyboard](history/storyboard.md) is a draft for a verified public build. Neither produces this family walkthrough.
