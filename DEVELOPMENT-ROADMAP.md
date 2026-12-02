# ColorMyHome V3 — Development Roadmap

The master scope is in [`MASTER-SPEC.md`](MASTER-SPEC.md). This file tracks module sequence and exit gates.

| Order | Module | Priority | Exit gate |
|---|---|---|---|
| 0 | Master specification and governance | Approved | Scope, acceptance criteria, and quality policy documented |
| 1 | Foundation and automated quality gates | In progress | Supported Node LTS install, lockfile, CI, static + API tests passing |
| 2 | AI Room Colour Visualizer | First feature | Wall segmentation, correction tools, manual fallback, privacy controls, E2E coverage |
| 3 | Advanced Paint Cost Calculator | High | Accurate tested calculations and project/cart handoff |
| 4 | Interior Design and Craft Studio | High | Searchable content, saved boards, safe submissions |
| 5 | Customer Dashboard and Project Workspace | High | Complete private project and account workflows |
| 6 | Admin and Business Management | High | Permission-scoped workflows and audit trail |
| 7 | Professional E-commerce and Payments | High | Sandbox payment/webhook tests, stock, refunds, invoices, shipping |
| 8 | Enterprise readiness and mobile clients | Later | Staging/production operations, migration, observability, security/performance tests |

## Execution rules

- Work on one module at a time.
- Before coding: confirm scope, interfaces, data changes, privacy/security impact, and acceptance tests.
- During coding: implement tests with each behavior; update API documentation where contracts change.
- After coding: run the full quality gate, fix regressions, and create a test report.
- If a test cannot run because of environment/dependency constraints, label it **BLOCKED / NOT VERIFIED** rather than PASS.
- Do not move a module to complete while its critical path tests are blocked.

## Current baseline

The V2 package's static checks pass in the available environment. The API integration test cannot currently execute because project dependencies are not installed; this environment uses Node 22.16.0 while the package declares Node >=22.23.5. See [`MODULE-STATUS.md`](MODULE-STATUS.md).
