# January source review

Status — completed

Updated — 2026-12-31 (Vilnius)

## Goal and scope

Review the four [directory records](../../data/verified-opportunities.json) due on 1 January. Keep restrictions visible in both languages and allow a reviewer to take responsibility for a specific URL without changing approval state.

## Progress

- [x] Inspect the [queue](../../scripts/source-review.mjs) and read the five official pages. Initial queue contained 49 sources, including one separate pending FAQ decision.
- [x] Check the private assignment path and its failure cases in [offline tests](../../scripts/refresh-scout.test.mjs).
- [x] Compare the four updated records with the sources, localized cards and tool results. Verify the queue and preserve the original FAQ history.

## Decisions

Review dates use UTC. Local reviewer aliases stay outside the catalog. Assignments confer no approval rights. Follow the [Scout procedure](../scout.md#source-review-pilot) for later observations.

## Evidence

The two assignment tests failed before implementation. All 28 source review tests passed afterwards. The offline queue showed five assigned URLs. Malformed JSON returned exit 1 without printing the supplied value. The original observation ledger remained byte-identical.

On Windows with Node 22.16, the [local test sequence](../testing.md) passed after retrying the dependency installation. Vitest 129, Node 89, build, browser 29 and scripted runtime 23 all exited 0. On the built app in Chrome 159, opening the runtime panel before querying the action yielded 16 successful comparisons across four cards, EN/RU and 390/1280 px. The first probe omitted that step and timed out. Dates, source URLs, schedules and criteria matched. The club still requires price confirmation for a free search. Screen reader output was not evaluated.

The four records are next due on 13 January 2027. Other records are due earlier. Recompute the queue before the next review. The separate British Council FAQ still needs a human decision.

The [library](https://www.amb.lt/lt/veiklos/kvieciame/klubai-bibliotekoje/1375) lists the club without a confirmed date or fee. [Municipal guidance](https://foreigners.vilnius.lt/en/social-welfare/) describes individual assessment. The [benefits office](https://sis.vilnius.lt/) requires [advance appointments](https://vilnius.lt/savivaldybe/sveikata-ir-socialine-parama/socialines-ismokos/registracija-vizitui). The [integration programme](https://redcross.lt/veiklos/integracijos-programa/) lists groups served. The [volunteer page](https://redcross.lt/veiklos/prieglobscio-ir-migracijos-programa/savanoryste/) distinguishes adult-only occasional activities from regular practice and homework support. Reviewed 30 December 2026 UTC for Vilnius and Lithuania. Publication dates unknown. No applications or appointment requests were sent.
