# ColorMyHome V3 — Quality Gates

## Gate A: local developer checks

Run from the project root:

```bash
npm run check
npm run verify
npm test
```

All three must pass before a module is considered test-complete. Once browser E2E is added, run it as a fourth required gate.

## Gate B: automated pull-request checks

GitHub Actions runs the check suite on Node.js 22.x, 24.x, and 26.x. New development should use Node.js 26 LTS. Node 22/24 remain compatibility lanes while supported by the Node.js project. The official Node.js release schedule currently lists 26.x as Active LTS and 22.x/24.x as Maintenance LTS.

## Gate C: module-specific tests

- Visualizer: image validation, segmentation confidence, mask corrections, texture preservation smoke fixtures, local/private processing, delete/export, manual fallback.
- Calculator: unit conversion, area, opening deductions, coats, coverage, wastage, pack rounding, total cost and invalid inputs.
- Customer projects: ownership/authorization, create/read/update/archive/delete/export and cross-account isolation.
- Admin: least-privilege role checks, inventory changes, order state transitions, audit log coverage.
- Payments: webhook signature verification, idempotency, duplicate/out-of-order events, failed payment, refund, reconciliation, no false paid state.
- E-commerce: price tampering, stock races, abandoned checkout, shipping/tax computation, coupon limits.

## Gate D: pre-production

- Supported LTS runtime and committed lockfile.
- All unit, API and browser tests pass.
- Dependency and secret scanning complete.
- Security review and authorization tests complete.
- Accessibility and mobile responsive review complete.
- Database backup and restore drill complete.
- HTTPS, secure cookies, CORS/CSP, secrets, logging, alerts, and error handling configured.
- Privacy, terms, returns/refunds, and image retention/deletion policies reviewed.
- Load/performance test meets agreed traffic and latency objectives.

## Defect severity

- **Critical:** account compromise, cross-user data exposure, incorrect payment state/charge, data loss, or full service outage. Release blocker.
- **High:** core user journey broken, privilege escalation, incorrect order/inventory totals, or sensitive data mishandled. Release blocker.
- **Medium:** non-critical feature failure or major usability issue. Must have a fix plan and explicit acceptance before release.
- **Low:** cosmetic or minor usability issue. Track and schedule.

A static syntax check passing does not imply runtime, security, accessibility, or production readiness.
