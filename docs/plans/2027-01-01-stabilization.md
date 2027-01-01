# Working tree stabilization

Status — local checks complete, release blocked · 2027-01-01

Verify the current files based on 1045de0 without staging, pushing or deploying.

- [x] Compare isolated inputs and install both locked dependency trees.
- [x] Reproduce empty browser selection and identify missing Scout monitoring tests.
- [x] Initial build and local suites passed. Registry audit reported five high findings in the app tree and zero in Scout.
- [x] Verify the updated parser, Transformers and matching ONNX binary with a fresh install and browser checks.

## Evidence

Windows, Node 22.16.0, npm 10.9.2, Chrome 159.0.8154.113. The [isolated copy](../development.md) matched all 285 non-Markdown working files after generation. Both locked installations and registry audits exited 0 after updating htmlparser2, Transformers and ONNX. npm listed three lockfile entries as extraneous after a clean install (Sharp WASM, @emnapi/runtime and tslib).

- Empty browser filter selection reproduced exit 0 before the fix and exit 1 afterwards. The [unfiltered checks](../testing.md#automated-checks) exited 0 with 145 Vitest, 113 Node, 18 Scout, 34 browser and 23 scripted runtime cases.
- Two local builds exited 0 with identical SHA-256 digests for all 50 files. Vite warned about the 529.70 kB main JavaScript chunk. Stage 1 on local dist exited 0 in scripted mode after retrying outside the sandbox with free peer ports. No hosted URL or genuine chat inference was checked.
- Browser search compared 114 cases. Multilingual regression passed 500 cases. Offline fallback passed in EN at 1280 px and RU at 390 px. Real embedding inference and multilingual claim comparison passed in Chrome. All exited 0.

## Remaining limits

The [holdout](2026-12-31-international-search.md#2027-01-01--funding-references-and-follow-up-sample) exited 1 with 14/16. For Polish and French requests for courses, the expected British Council materials ranked fourth behind three courses. Preserve the targets pending independent assessment.

At verification, 41 non-Markdown inputs were outside the Git index. A checkout of the base revision cannot reproduce this candidate. Check the [candidate file list](../deployment.md#check-the-candidate) when preparing an authorized revision. No release or rollback was performed.
