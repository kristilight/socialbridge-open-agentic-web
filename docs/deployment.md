# Deployment and submission steps

## Hosting

The application UI and every peer site are static. The main deployment also exposes one Node.js function at `api/search.js` for keyless, topic-only official publication search. The deterministic demo needs no paid AI endpoint; actual model conversations require a visitor-selected provider. Verify the hosting plan and its usage limits before publication.

1. Deploy three peer directories as separate Vercel projects from the same GitHub repository, with each project's root directory set to one of `sites/language-school`, `sites/community-desk`, or `sites/alternative-school`. Their `vercel.json` sends wildcard CORS for these public demo artifacts only.
2. Record the three HTTPS origins that Vercel assigned. Do not enter paths in these values.
3. Deploy the main root project from the repository root. Add these environment variables to its Vercel project before its production build:

   - `SOCIALBRIDGE_LANGUAGE_ORIGIN=https://<the-language-site-origin>`
   - `SOCIALBRIDGE_SUPPORT_ORIGIN=https://<the-community-site-origin>`
   - `SOCIALBRIDGE_BACKUP_ORIGIN=https://<the-alternative-site-origin>`

   The production and hosted preview builds write the matching peer URL bindings into `public/links.json` and allowlisted origins into `public/agent-manifest.json`. Both require three distinct public HTTPS origins. The build rejects missing origins, credentials, explicit non-public addresses and an unsupported action protocol. A post-build check verifies the copied manifest, network bindings and runtime assets in `dist`.
4. Before deploying a candidate, build locally with the three intended HTTPS origins and `VERCEL_ENV=production` set in the shell. Run `npm run conformance:dist -- --hosted` to check the existing build in a local browser on port 5197. This starts a preview without regenerating its public files. It uses scripted model requests, so it cannot establish real-model compatibility or production HTTPS headers.
5. Verify the four public sites after deployment. For the main site, run `npm run conformance -- https://<main-origin>/`. An explicit URL checks that site without rewriting local peer configuration. Also request `/api/search?topic=english` and check its actual JSON source statuses, not merely the static UI; verify that extra query fields receive HTTP 400. For each partner, inspect `/agent-manifest.json`, its network JSON, `/catalog.json`, `Access-Control-Allow-Origin: *`, and its explicit simulation label.
6. Run the human browser scenario on the production URL, including consent, unavailable peer, accepted-but-lost write, confirmed absence, and no-verifier states.

The root `vercel.json` sets a static Vite build, public CORS for published agent files, `nosniff`, and a referrer policy. Review the real response headers after deployment.

## Current public demo

- Main application: <https://socialbridge-open-agentic-web.vercel.app/>
- Northstar Language Cooperative: <https://socialbridge-open-agentic-web-langu.vercel.app/>
- Welcome Desk Vilnius: <https://socialbridge-open-agentic-web-commu.vercel.app/>
- Open Routes Learning Circle: <https://socialbridge-open-agentic-web-alter.vercel.app/>

All three peer origins are configured for Production and Preview on the main Vercel project. These are independent Vercel projects from separate repository root directories; their agent catalogs and every booking behavior are synthetic. The main app has a separate read-only directory of real public resources with source URLs and research dates. It does not submit applications to those providers.

## GitHub

The public repository is [kristilight/socialbridge-open-agentic-web](https://github.com/kristilight/socialbridge-open-agentic-web). Keep `.env`, provider credentials, browser storage exports and real personal information out of Git. Do not put an API key in `agent-manifest.json`, agent-network JSON, URL, screenshot, video or README. Pin the organizer runtime/conformance snapshot to a recorded commit before submission; the checked-in license and upstream READMEs should remain alongside it.

## Devpost checklist

- Register an eligible entrant and complete the required Devpost fields.
- Add the deployed SocialBridge URL and test it in a clean browser profile.
- Submit the English description, screenshots, and a public YouTube video under two minutes. Keep video narration and browser footage aligned with the actual deployment.
- Explain that source-directory resources link to real public pages, while peer agents and all bookings in the current demo are synthetic.
- Link the OpenHandoff package and source code.
- Include concise setup and judging instructions. Keep the app available and free of access restrictions until the judging period ends.
- Recheck official rules and deadline before pressing submit: [Devpost rules](https://cognizant-agenticweb.devpost.com/rules).
