# Deployment and verification

Use the [test setup](testing.md) in a separate checkout. Prepare the candidate locally first. Publishing a build requires separate authorization.

## Check the candidate

1. Compare the candidate file list with the tested working tree. Check imports in App and Vite, including both handlers, worker dependencies and the vector index. A successful local build can depend on untracked files.
2. Follow the [release checks](testing.md#release-checks) for the exact artifact. Record the revision, build settings and peer origins separately from the hosted URL.
3. On an authorized target, request `/api/search?topic=invalid` and `/api/evidence?id=unknown-id`. Expect rejection with JSON. HTML indicates a routing problem. This checks routing only. Verify valid responses separately under the [API contract](publication-search.md).
4. If the deployed revision or peer origins differ, pause the demo. Preserve the last verified build and its matching configuration. Recheck all origins and both routes after any authorized rollback.

## Hosting

The application UI and every peer site are static. The main deployment also exposes two Node.js functions for topic-only publication lookup (`api/search.js`) and retrieval of source excerpts by catalog ID (`api/evidence.js`). The deterministic demo needs no paid AI endpoint; actual model conversations require a visitor-selected provider. Verify the hosting plan and its usage limits before publication.

1. For a first deployment, provision three peer directories as separate Vercel projects from the same GitHub repository, with each project's root directory set to one of `sites/language-school`, `sites/community-desk`, or `sites/alternative-school`. Their `vercel.json` sends wildcard CORS for these public demo artifacts only.
2. Record the three HTTPS origins that Vercel assigned. Do not enter paths in these values.
3. Configure the main project at the repository root. Add these environment variables to its Vercel project before its production build:

   - `SOCIALBRIDGE_LANGUAGE_ORIGIN=https://<the-language-site-origin>`
   - `SOCIALBRIDGE_SUPPORT_ORIGIN=https://<the-community-site-origin>`
   - `SOCIALBRIDGE_BACKUP_ORIGIN=https://<the-alternative-site-origin>`

   The production and hosted preview builds write the matching peer URL bindings into `public/links.json` and `public/social_helper.network.json` and allowlisted origins into `public/agent-manifest.json`. Use three distinct public HTTPS origins. The build rejects missing origins, credentials, explicit non-public addresses and an unsupported action protocol. A post-build check verifies the copied manifest, network bindings and runtime assets in `dist`.
4. Before deploying a candidate, run `npm run build` locally with the three intended HTTPS origins and `VERCEL_ENV=production` set in the shell. Run `npm run conformance:dist -- --hosted` to check the existing build in a local browser on port 5197. This starts a preview without regenerating its public files. It uses scripted model requests, so it cannot establish real-model compatibility or production HTTPS headers.
5. After release approval, deploy the reviewed revision with the same configuration. Verify all four public sites. For the main site, run `npm run conformance -- https://<main-origin>/`. An explicit URL checks that site without rewriting local peer configuration. Also request `/api/search?topic=english` and check its actual JSON source statuses, not merely the static UI; verify that extra query fields receive HTTP 400. For each partner, inspect `/agent-manifest.json`, its network JSON, `/catalog.json`, `Access-Control-Allow-Origin: *`, and its explicit simulation label.
6. Run the human browser scenario on the production URL, including consent, unavailable peer, accepted-but-lost write, confirmed absence, and no-verifier states.

The root `vercel.json` sets a static Vite build, public CORS for published agent files, `nosniff`, and a referrer policy. Review the real response headers after deployment.

## Verify the candidate inputs

[isHostedBuild](../scripts/release-artifacts.mjs) selects hosted checks for VERCEL_ENV production or preview, or VERCEL=1 outside development. [configure-peers](../scripts/configure-peers.mjs) reads the process environment and rewrites three public files before the build. Check the [development guide](development.md) before switching environments. A subsequent local dev launch can regenerate loopback bindings.

Inspect [root hosting rules](../vercel.json) separately from each peer's headers. A static copy of dist can render cards even if [publication search](publication-search.md) is missing. Hosted peers expose public artifacts only. Run the browser fixture for production recovery demonstrations. The local partner POST endpoints require the [development exercise](peer-handoff.md).

## Recorded demo URLs

- Main application: <https://socialbridge-open-agentic-web.vercel.app/>
- Northstar Language Cooperative: <https://socialbridge-open-agentic-web-langu.vercel.app/>
- Welcome Desk Vilnius: <https://socialbridge-open-agentic-web-commu.vercel.app/>
- Open Routes Learning Circle: <https://socialbridge-open-agentic-web-alter.vercel.app/>

Confirm the Production and Preview configuration independently. These links identify targets and do not certify the deployed version. These are independent Vercel projects from separate repository root directories; their agent catalogs and every booking behavior are synthetic. The main app has a separate read-only directory of real public resources with source URLs and research dates. It does not submit applications to those providers.

## GitHub

The project repository is [kristilight/socialbridge-open-agentic-web](https://github.com/kristilight/socialbridge-open-agentic-web). Keep `.env`, provider credentials, browser storage exports and real personal information out of Git. Do not put an API key in `agent-manifest.json`, agent-network JSON, URL, screenshot, video or README. Pin the organizer runtime/conformance snapshot to a recorded commit before submission; the checked-in license and upstream READMEs should remain alongside it.

## Submission

Use the [submission checklist](submission.md#submission-checklist) and [Stage One guide](competition-research.md) for the exact deployed revision. Keep credentials and reviewer records private.

## Publication function region

Testing Frankfurt (fra1) reproduced the refusals in iad1, so the functions retain the project default. Check the function region in the deployment and compare per-source status for the same topic. During the 2027-01-01 baseline, the US deployment (iad1) received HTTP 403 from Foreigners in Vilnius, Vilnius and the social ministry for English. The same calls from the local network returned 200. This comparison does not establish a publisher policy.
