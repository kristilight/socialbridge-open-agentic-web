# Standalone OpenHandoff

## Local result

- The [package](../../packages/openhandoff/README.md) has no application imports or runtime dependencies. SocialBridge imports the workspace by name. IndexedDB retains its namespace and schema version.
- Reproduced duplicate preparation after a damaged intent scope. Restores reject inconsistent or duplicate scopes. Built-in stores check scopes atomically during preparation.
- The [delivery check](../../scripts/check-openhandoff.mjs) passed on Node 22 and npm 10. Seven files installed offline outside the repository. All 33 ledger tests ran again through the installed public entry point. The example recorded one claim, one send and one accepted booking. NodeNext and Bundler type checks passed.
- A separate cancellation check confirmed that cancelling after approval but before the first claim blocks dispatch after refresh.
- Node passed 142 tests including 33 ledger tests. Vitest passed 146. The isolated application build and Chrome recovery checks passed, including double click, two tabs, missing evidence and approved retry. Providers were simulated.

## Pending verification

The later isolated Windows run installed a real npm workspace junction to the package. The archive passed 33 installed tests, NodeNext and Bundler. Chrome ran 40 browser and 23 runtime scenarios. Two tabs produced one successful claim, one send and one accepted simulated record. Verify Linux separately in the [workspace job](../../.github/workflows/openhandoff.yml). No registry publication.
