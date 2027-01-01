# Agent onboarding and documentation review

Status — completed

Updated — 2026-12-31

## Scope and progress

An agent starting at the [map](../README.md) should be able to trace a search, distinguish real and simulated operations, locate state and select checks without chat history.

- [x] Inventory working sources, local additions, guides and command definitions.
- [x] Reconcile product, interface, data, runtime, recovery and development guidance.
- [x] Check navigation, commands, failure paths and remaining limits.

## Decisions and evidence

Used the working tree based on 3990b8e, including unpublished changes. Kept historical studies separate from the [product brief](../product.md). Added [development](../development.md) and [publication API](../publication-search.md) guides. The [architecture](../architecture.md#state-ownership) identifies storage owners. [Test selection](../testing.md#select-checks-by-change) links changes to failure cases.

On Windows with Node 22.16.0, the English and Russian [example searches](../scout.md#matching-and-records) returned the same club requiring clarification and four alternatives. The ledger, trace validator and publication API suites passed 35 tests. Receipt and Scout project fixtures passed six. Both Node runs exited 0 with no skips. The pilot self-test passed on synthetic inputs. Local navigation, anchors, npm script names and file paths were checked against this working tree.

## Remaining limits

The recovery wording discrepancy was tracked in a [separate follow-up](2026-12-31-retry-guidance.md). Preserve untracked source dependencies when transferring this work. This review did not run a build, browser, real inference, external source review or deployment verification.
