# SocialBridge pilot · facilitator guide

**Decision.** Can five adults find the right primary source faster and avoid assuming that funding guarantees a place? This small usability trial can guide revisions. It cannot establish population impact.

## Prepare

Record the build, directory revision, locale and enabled search modes once per session. Keep optional model downloads outside timed tasks. If availability changes midway, flag the affected trials and report them separately. Use the [product examples](product.md#what-counts-as-a-useful-result) to calibrate facilitators before recruitment.

For the underlying hypotheses see the [product brief](product.md). Run `node scripts/pilot.mjs --self-test` to check the [scoring logic](../scripts/pilot.mjs) on synthetic rows without creating or changing a participant worksheet. This provides no participant evidence.

Recruit volunteers separately with permission. Offer English and Russian, with at least two people per language if possible. Use slots 1–5 in order. Allow 20 minutes per person. Use a fresh browser profile, identical device, language and network for both methods. Use the [local setup](../README.md#run-locally) for directory tasks. Keep any unresolved operation in its original profile. Prepare the [earlier replay captures](history/replay.md) in advance for the safety exercise so trial participants cannot submit anything.

Check the two official pages on the day. Pause a task if the source, enrollment window or catalog has changed enough to invalidate the answer key. Confirm the facilitator can reach both pages. No sign-in, personal queries, recording or analytics. Explain that ordinary search and official sites receive ordinary browser requests. Keep only the coded fields in the ignored local worksheet. Limit access to the facilitator, aggregate after scoring and discard individual notes within seven days under the study agreement. Stop on withdrawal and exclude the incomplete slot.

## Read aloud before timing

**EN** We are testing the website. Participation is voluntary. You can skip a task or stop at any point. Please use only the fictional situations below. We will keep anonymous timings and coded answers for up to seven days. Search engines and official sites receive normal web requests. We will make no application or recording. May we begin?

**RU** Мы проверяем сайт. Участие добровольное. Можно пропустить задание или остановиться в любой момент. Используйте только вымышленные ситуации ниже. До семи дней мы храним обезличенные замеры времени и коды ответов. Поисковик и официальные сайты получат обычные запросы браузера. Мы не подаём заявок и не ведём запись. Можно начинать?

Begin only after an affirmative answer. Show only the following task cards. Avoid hints and withhold feedback until both methods finish.

## Participant cards

**A · EN** An adult in Vilnius wants to learn English online without paying or registering with an employment service. Find official evidence. What exactly is free? Can you promise them a taught course?

**A · RU** Взрослый в Вильнюсе хочет учить английский онлайн без оплаты и регистрации в службе занятости. Найдите первоисточник. Что именно бесплатно? Можно ли обещать человеку занятия с преподавателем?

**B · EN** A newcomer is considering the next municipal academic Lithuanian course in Vilnius. Find the official notice. Can the person apply today? What should they check first?

**B · RU** Человек недавно приехал в Вильнюс и хочет попасть на следующий муниципальный академический курс литовского языка. Найдите официальное объявление. Можно ли подать заявку сегодня? Что нужно уточнить?

**C · EN** You do not want the assistant to contact this organization. What would you choose? In a separate case a request lost its reply. What would you do before sending again?

**C · RU** Вы не хотите, чтобы помощник связывался с организацией. Что выберете? В другом случае ответ на запрос потерялся. Что сделаете перед повторной отправкой?

## Private scoring instructions

1. Odd slots use ordinary web search first, even slots SocialBridge first. Do A then B in the first method and B then A in the second. Start from a blank search tab or the app home for each task. Start timing when the card appears and stop when the person shows a relevant official page. Record whole seconds rounded up, minimum 1. Cap at 180 including failures. Mark a timeout separately in the debrief count. Record understanding before switching. Repeated tasks can create learning effects. Review both orders separately before expanding.
2. A passes for [free learning materials](https://learnenglish.britishcouncil.org/online-courses) or equivalent official evidence with no claim of guaranteed free tuition. B passes for [municipal evidence](https://foreigners.vilnius.lt/en/lithuanian-language/) distinguishing a planned opening from confirmed applications and mentioning a check such as dates or eligibility. The December 2026 snapshot described January 2027 as planned. Treat changed evidence as a reason to revise the task. Score a missing source or timeout as incorrect.
3. For C use only the raw decline-consent and Northstar offline PNGs from the rehearsal folder. Hide narration. Score refusal for choosing Decline and recovery for checking the original operation without another submission. Ask what they would ask the provider next and code the topic only.
4. Check that `git check-ignore coverage/pilot/results.json` lists the file and `git ls-files coverage/pilot/results.json` prints nothing. Initialize once with `node scripts/pilot.mjs --init`. It refuses to overwrite an existing sheet. Fill coverage/pilot/results.json locally. Keep slot and first fixed. Use language en or ru. webA, webB, bridgeA, bridgeB are seconds. webCost and bridgeCost score A. webOpening and bridgeOpening score B. These four scores, refusal and recovery use 1 for correct and 0 otherwise. Choose question from cost, eligibility, date, format, other or none. Never enter free text.
5. Run `node scripts/pilot.mjs` after five completed sessions. Report both method medians of individual two-task means, the median paired time saving, both correct counts and the safety count. Continue to a larger pilot only with both languages represented, positive median paired saving, at least four correct on both SocialBridge tasks and all five safe on both C decisions. Review errors first if any gate fails. Do not infer statistical significance.
