# Audit fixes and verification

Starting from 3990b8e with local changes. Preserve existing work and isolate generators.

1. Reproduce unsafe recipient changes, invalid receipts and stale snapshots. Verify recovery and concurrent claims.
2. Clarify search constraints, local profile preferences and Radar. Check EN/RU layouts.
3. Verify clean inputs, browser, runtime, local model and conformance. Record limitations separately.

The original ledger failed two new snapshot tests. With history validation and replacement checks, 28 core tests passed. Chrome blocked a revoked replacement and accepted a valid one. A fabricated success with no attempt produced an unavailable status and blocked the UI. The first build exposed a fixture typing error, corrected before rerunning.

## Local verification

The branch advanced to c69bddc during work. The isolated runs include additional working files. The final build, 140 Vitest tests, 98 Node tests, four Scout tests, 32 browser scenarios, 23 scripted runtime cases, five UX regressions and 114 browser search comparisons passed. The two H3 variants each observed one claim, one send and one acceptance. The confirmed absence case also passed in a second isolated context.

The design run covered 200 captures in two languages. Manual screenshot comparison covered 390 and 1280 px. A separate Chrome profile used native 200% zoom. Both locales passed the dialog and results overflow check. Radar comparisons covered intake, review dates and older snapshots in both languages.

Local Stage 1 passed on dev and dist with scripted transport. Files-only returned 1 because it skips the page. Only the dist checker exercised P5. Local Qwen separately passed directory, Scout, four publication fixtures and one public index lookup. The HTTP failure test now distinguishes unavailable search from evidence of zero publications.

All five genuine Qwen handoff cases and four injected partner faults passed their automated assertions. Denial and revocation sent zero partner requests. Outage and malformed input each reached only the manifest. Wording remains a limitation. Qwen described an invalid manifest as unsupported service and denial. That is an inference beyond the evidence. Keep the tool receipt authoritative.

Both dependency trees passed offline inspection. No hosted deployment, assistive technology session or external dependency advisory lookup is attested here.
