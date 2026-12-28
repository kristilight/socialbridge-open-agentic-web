# SocialBridge Scout

## What users can do

Open Scout from the navigation or Discover. Search reviewed evidence in English or Russian, filter by stage, expand the original source trail, and save records locally for manual rechecking. The same read-only search is exposed through `website_search_scout_signals` in the official browser runtime.

| Group | Meaning |
|---|---|
| Act today | An official publisher describes a service and a concrete access route. Individual eligibility and appointment availability still need confirmation. |
| Watch | Funding, procurement, contract or a programme announcement supplies a lead, but participant enrollment remains unconfirmed. |
| Clarify or exclude | The reviewed application route has closed or required conditions/current intake could not be established. |

The evidence index is a researched snapshot. Review dates are suggested manual rechecks. Saved IDs are stored on the device. Source links open directly without submitting registration forms. No model key is required for Scout search. The separate live search on Discover queries official WordPress public search indexes and the National Library RSS news feed without an API key: select a topic to retrieve current publications. A retrieved publication may describe a past event, a closed grant, a translation or an announcement outside Vilnius. Its source, date (if available) and retrieval timestamp are shown. No lead becomes a verified directory entry automatically.

Search without a place to include both Vilnius and national evidence. Adding Vilnius narrows to local records; adding Lithuania narrows to national records. Adding online or in-person restricts results to the published format. Unconfirmed formats are explicitly labeled.

## Research snapshot — 23 December 2026

The research focused on Vilnius before national and online services. The nine Scout records are separate from synthetic peers and refer to 15 unique source URLs in [the evidence index](../data/scout-signals.json), including one form whose current status could not be established. The two published services also have entries in [the verified directory](../data/verified-opportunities.json). The existing Lithuanian course entry was updated in place, preserving its ID.

| Research direction | Source trail and outcome |
|---|---|
| Vilnius foreign-resident integration, Lithuanian courses, language cafés and job-search training | Municipal project PMIF-2.01-V-03-16 → historical course award / supplier training tenders → city participant-facing course page. January 2027 intake is planned. The upcoming provider, actual enrollment date and remaining places are unknown. Procurement deadlines applied to suppliers. |
| Financial, legal and digital literacy | Same municipal project → published procurement lots. Participant cost, dates, delivery partners and registration were not established. |
| Russian sociocultural orientation | City announcement → linked Microsoft form. The form did not expose current intake during the review. No submission was attempted. |
| Kursuok funding and professional orientation | Official funding information → Career Compass project → provider consultation route. Grant funding is exhausted; the published consultation service is a separate access route. A current appointment/form status was not independently confirmed. |
| Complex family services (KOPA) | EU project 07-007-P-0001 → programme municipality directory → Vilnius community family house provider. Free programme services are published; individual availability and language remain unknown. The provider form uses a CAPTCHA and current intake was not confirmed. |
| Inclusion and Strengths Path | EU project 11-584-K-0003 → funded executor and partner. Participant-facing announcement, fees, language and intake were not established. |

Search directions included Lithuanian terms for integration, public procurement, career consultations, complex family services and voluntary service, English terms for Vilnius language and integration programmes, and project identifiers PMIF-2.01-V-03-16, 07-007-P-0001 and 11-584-K-0003. The exact source URLs and evidence types are retained per record. These are paraphrased facts, not copied external instructions. A failed form or a missing award is recorded as an evidence gap, never as confirmed absence of participants or a guaranteed future service.

The final source cross-check used these exact public searches:

```text
site:foreigners.vilnius.lt Lithuanian language courses January 2027 Vilnius language cafes
site:vilnius.lt PMIF-2.01-V-03-16 integracija užsienio kilmės gyventojams
site:viesiejipirkimai.lt PMIF-2.01-V-03-16 darbo paieškos mokymai finansinis raštingumas
site:kursuok.lt krypties kompasas konsultuokis suaugusiems finansavimas
site:spcentras.lt bendruomeniniai šeimos namai Vilnius KOPA
site:esinvesticijos.lt 11-584-K-0003 įtraukties ir stiprybės kelias
```

## Maintenance

1. Compare provider, service, location and cohort with the existing directory and evidence index. A new cohort or changed date updates the relevant existing record rather than duplicating a service.
2. Open the primary source and linked registration page without submitting. Verify audience, actual service price, additional costs, language, location, timetable, format, required documents and current intake. Mark unknowns explicitly.
3. Keep funding and supplier procurement separate from participant-facing evidence. Only a published, usable service belongs in the actionable group. If an individual has access needs, confirm those with the provider.
4. Update individual check dates only for records actually reviewed. Validate both languages and run the installed Scout skill's catalogue checker as well as the project tests.

`npm test` verifies evidence structure, classifications, search language and exclusion of unsafe URLs. `npm run test:browser` checks user search, saved records, accessibility and tool parity. `npm run test:runtime` checks that the actual runtime executes the registered Scout action using a scripted model transport.

## Directory review, 27 December 2026

The [directory](../data/verified-opportunities.json) has 30 entries and 29 distinct primary URLs. The two Kursuok funding routes share a source and have different eligibility rules. The nine Scout signals are a separate evidence index and overlap the directory. Do not add these counts. Check dates apply to individual records.

The new sources include [municipal legal guidance](https://www.ihvilnius.lt/free-legal-aid-), [IVAIGO](https://ivaigo.lt/activities/lithuanian-speaking-club), [Lesė](https://lese.lt/en/savanoriauk/), [Tautmilės globa](https://tautmilesgloba.lt/noriu-savanoriauti/), four OpenLearn courses and five EU opportunities for eligible residents. A recurring schedule without a clear year or available seats does not establish open registration. [DiscoverEU](https://youth.europa.eu/discovereu_en) lists a spring 2027 round, with applications currently closed. International routes are options to research from Lithuania, with no placement or award guaranteed.

Run `node scripts/refresh-scout.mjs` manually to recheck the [British Council FAQ](https://learnenglish.britishcouncil.org/online-courses). This single adapter checks the free learning materials claim and account rules. A failed check retains the previous record and prints its age. Review the other entries manually at their individual source URLs. No scheduled refresh runs.
