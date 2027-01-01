# Development from a fresh checkout

Run commands from the repository root. Start with [Node and npm requirements](../README.md#run-locally) and the [locked dependencies](../package-lock.json). Use a separate working copy containing the exact source changes you want to test. Exclude credentials, previous build output and private evidence. Check for missing new imports before diagnosing a dependency error.

## Choose a process

After `npm ci`, choose one row. The [Vite config](../vite.config.ts) uses strict ports. Use the numeric loopback address. Stop only processes you started.

| Command | What starts | What changes or stays unavailable |
| --- | --- | --- |
| `npm run dev:web` | Vite at 127.0.0.1:5173, including both [source routes](publication-search.md) | Uses existing public bindings. No peer servers or local model start. Check bindings before approving a peer. |
| `npm run dev` | [Launcher](../scripts/dev.mjs), same UI and three [fictional sites](../scripts/peer-sites.mjs) on 4174–4176 | Predev rewrites peer configuration. Directory, Scout and browser simulations work without inference. |
| `npm run dev:local` | Same ports plus CPU inference on 18089 | Runs configuration explicitly. Requires [model installation](local-model.md). Enables two loopback receipt endpoints. |
| `npm run build` then `npm run preview` | TypeScript project build, Vite bundle, artifact validation, then preview on 4173 | Prebuild regenerates bindings. Preview serves existing dist plus Vite API middleware. Start peer infrastructure separately if needed. No local AI mode. |

The automatic [npm lifecycle scripts](../package.json) are `predev` and `prebuild` for peer configuration and `postbuild` for artifact validation. Running Vite or TypeScript directly bypasses those npm steps. The [conformance wrapper](../scripts/conformance.mjs) also regenerates configuration on its default local path, including files-only mode. An explicit URL or `--dist` selects a different path. Do not combine them.

The active publication service needs no key. The Tavily example in `.env.local.example` belongs to the [optional adapter](../scripts/optional/search.js). It is outside the [active route](../api/search.js). Do not copy a key into the browser. The launcher reads an existing local environment file **after** peer configuration. Set build variables in the process environment before invoking npm. See [hosting](deployment.md#hosting).

## Browser model dependencies

The [worker](../src/semantic.worker.ts) imports the Asyncify WebAssembly asset through the public export of the direct `onnxruntime-web` dependency. Keep its locked version aligned with the runtime used by `@huggingface/transformers`. Check with `npm ls onnxruntime-web`. After an upgrade, verify both [browser inference paths](interface.md#semantic-search-and-answer-checks) against a fresh build. An offline fallback alone cannot detect an incompatible binary.

## Private artifacts

The development server blocks the project coverage directory, bundles and patches. Keep model logs, review data and snapshots out of public and dist. A local development server is unsuitable for hosting. Use the private-evidence browser regression after changing Vite file access.

## What to edit

- [Entry](../src/main.tsx) mounts React StrictMode. [App](../src/App.tsx) owns navigation and orchestration. Follow [UI states](interface.md) before changing styles or focus.
- [Browser TypeScript](../tsconfig.app.json) includes src and optional live-search TypeScript. [Node TypeScript](../tsconfig.node.json) covers Vite and script TypeScript with the corresponding exclusions. Both are referenced by [tsconfig](../tsconfig.json). Keep ESM implementations and adjacent type declarations synchronized. The OpenHandoff package has its own [exports](../packages/openhandoff/package.json).
- [configure-peers](../scripts/configure-peers.mjs) writes manifest, network bindings and links. [release-artifacts](../scripts/release-artifacts.mjs) checks the build. Change the owning configuration or graph and verify regenerated output. Avoid editing dist, the vendored runtime or conformance checker to accommodate application behavior.
- Keep source observations, screenshots, transcripts, model artifacts and pilot results private. Use fresh output locations and check ignore rules before capturing data. Do not copy a browser profile into a reproducible test.

## Diagnose by symptom

| Symptom | First check |
| --- | --- |
| Vite exits on launch | Check 5173 and the peer ports. A local model startup failure also shuts down the launcher's peers. |
| Cards work but tools are missing | Expand chat, wait for runtime boot and inspect [action registration](runtime-check.md#action-contracts). Check the manifest and browser errors before debugging inference. |
| Search differs between a test and the UI | Compare source vs built inputs, UTC review boundary, city, category, query and locale. Check [matching](scout.md#matching-and-records) before changing fixtures. |
| An API returns the app shell | Check that both `/api/search` and `/api/evidence` reach Node before the SPA fallback. Verify JSON content type and body, even on HTTP 200. |
| A clean checkout cannot resolve a local import | Compare `git status --short --untracked-files=all` in the originating tree with the candidate. Check the worker, vector file, API handler and model profile before reinstalling packages. |
| A write is blocked after reload | Preserve the origin, profile and operation. Inspect [recovery](architecture.md#state-ownership). Never clear evidence to force another attempt. |

Use the [test selection guide](testing.md#select-checks-by-change) and compare generated files against the starting copy. An existing dist, a source checkout and a hosted URL can all represent different versions.
