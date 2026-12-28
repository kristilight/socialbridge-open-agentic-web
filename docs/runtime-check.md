# Browser graph integration

From the repository root, install the locked dependencies with `npm ci`. With Chrome installed and local port 5194 free, run

```bash
node scripts/runtime-check.mjs
```

The script opens the React app in isolated Chrome contexts, expands the chat and calls the vendored runtime's `engine.runTurn` API. Playwright supplies **scripted model transport**. It intercepts chat completions in the browser, labels the event stream as mock and blocks other external HTTP requests. It uses synthetic markers for credentials and private context. No model account is required.

Vite serves the app. A second loopback HTTP server serves the fictional Northstar site's checked-in graph, manifest and links. The browser test replaces its origin in the main site's JSON responses to use this server's random port. Fault cases override individual responses in memory. Neither the published artifact files nor the runtime source are rewritten.

| Case | Assertion |
| --- | --- |
| local | All site actions are registered. Social Helper receives the search tool schema. The next request contains a successful search receipt with the exact British Council URL. The internal assessor runs and its scripted result returns to the parent. |
| live | The registered action sends only the fixed topic to the same-origin API fixture. The next scripted model request receives a publication lead. The live backend is tested separately with actual official-source requests. |
| redirect / offlist / mcp / mcp-alias | A redirected manifest, foreign HOCON URL, MCP object or URL-shaped agent alias is rejected before contacting the unapproved destination. |
| decline | The consent card displays the proposed request and origin. Declining produces zero peer requests. |
| approve | Before consent there is no peer contact. After clicking Allow, three anonymous GETs load the partner files. The browser runs `language_advisor` and passes its scripted output back to the caller. |
| policy | Removing permitted origins blocks contact even when the visitor clicks Allow. |
| wrong-name | A manifest advertising another network produces a tool error. No alternative graph runs. |
| outage | HTTP 503 produces a tool error in the next request to the scripted transport. |
| budget | A second call to the same network within a single turn is skipped. Only one remote invocation completes. |
| cycle | A partner link back to the caller is skipped. The peer's altered model router is never contacted. |
| step-limit | A scripted loop calling the ledger action stops with an explicit error after ten requests. |

The harness checks peer request headers, trace events and the model request bodies separately. A failure sets a nonzero exit code. The run exercises the actual website action and graph dispatch. It cannot demonstrate how a live model chooses tools, interprets results, resists hostile instructions, or responds to people. The consent UI is exercised directly. The text composer, live authentication and hosted origins require separate checks. Run the organizer's checker independently.

For real inference through the visible composer, run the separate [local model checks](local-model.md). They use Qwen3 on CPU and verify the source and date returned by the browser action.
