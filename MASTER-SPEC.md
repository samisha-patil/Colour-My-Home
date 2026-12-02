# ColorMyHome V3 — Master Development Specification

**Status:** Approved product direction; delivery is staged and gated by tests.  
**Baseline:** ColorMyHome V2 source package.  
**Product direction:** Complete home-design, painting-project planning, and e-commerce platform with enterprise-ready architecture.  
**Flagship first feature:** AI Room Colour Visualizer.

## 1. Product vision

ColorMyHome helps a customer move through one connected workflow:

1. Discover room inspiration, palettes, crafts, and products.
2. Visualize paint colours on a photo of their own room.
3. Calculate paint quantities, materials, and project cost.
4. Save a room/design project and return to it later.
5. Buy the recommended products and accessories.
6. Track orders and project progress.

The platform must connect these steps. A saved visualizer project should be reusable by the calculator; calculator results should be able to produce a product list; that list should be addable to the cart; confirmed orders should be visible to the customer and administrators.

## 2. Product principles

- Preserve and improve the existing ColorMyHome visual identity rather than replacing the design without a reason.
- Deliver in independently testable modules. Do not begin the next module while the current module has unresolved release-blocking defects.
- Keep all prices, discounts, stock quantities, tax calculations, permissions, and order transitions authoritative on the server.
- Never represent an order as paid until a payment provider's signature-verified event confirms it.
- Keep room photos private by default. Obtain explicit consent before remote processing or publication; provide deletion and retention controls.
- Provide a manual visualizer fallback if AI segmentation is unavailable or uncertain.
- Design APIs so a future Android/iOS client can reuse the same backend.
- Prefer modular architecture and documented interfaces over premature microservices.

## 3. Users and roles

### Guest
- Browse inspiration and product catalogue.
- Use non-persistent tools where possible.
- Register or sign in to save projects and place orders.

### Customer
- Manage profile and delivery addresses.
- Upload and manage private room images and saved designs.
- Save colour palettes, calculator estimates, and project notes.
- Manage cart, checkout, orders, cancellations, and support requests.
- Request account/data deletion.

### Administrator / operator
- Manage products, variants, images, categories, stock, and availability.
- Review customers, orders, payment state, refunds, messages, and support cases.
- Manage promotions and content.
- View dashboards and operational reports.
- Use role-scoped access and audited sensitive actions.

### Future specialist roles
- Designer/content editor, inventory operator, fulfilment operator, and support agent. These should be separate permissions, not informal shared administrator credentials.

## 4. Functional modules and acceptance criteria

### Module 0 — Master specification and delivery governance
- Keep this specification, roadmap, module status, and test gate documents current.
- Each feature has scope, acceptance criteria, tests, known limitations, and release notes.
- Every release records commit/version, test results, and outstanding defects.

### Module 1 — Platform foundation and quality gates
- Supported Node.js LTS runtime is documented and enforced in local setup and CI.
- Project installs reproducibly from a committed lockfile.
- CI runs syntax, static asset, API integration, and regression tests on every pull request.
- Database migrations are repeatable and tested against both fresh and legacy databases.
- Secrets, databases, logs, and private uploads remain outside the public web root.
- No critical/high security issue remains open at a release gate.

### Module 2 — AI Room Colour Visualizer (first major feature)
- Accept supported image types and safe file sizes; validate type and content.
- Default to private, browser-local processing where technically feasible.
- Detect wall regions and produce a confidence score for each region.
- Allow user correction with brush, erase, region selection, undo/redo, and per-wall colour control.
- Preserve room texture, lighting/shadows, and edges as well as the chosen method permits.
- Provide before/after comparison, save, export, and delete actions.
- Offer manual brush fallback when segmentation fails or confidence is low.
- Persist project metadata separately from image blobs; never expose private media through guessable public URLs.
- Record user consent and processing mode for any remote AI inference.

### Module 3 — Advanced Paint Cost Calculator
- Support multiple rooms and independently measured walls.
- Accept wall width/height and opening dimensions (doors/windows) with unit selection.
- Support coats, coverage per litre, wastage percentage, finish/product selection, and region currency.
- Distinguish measured values from defaults and show assumptions.
- Calculate area, litres, purchasable pack sizes, estimated cost, and material checklist.
- Allow an estimate to be saved to a project and converted into a cart list.
- Include unit tests for rounding, conversions, empty/invalid measurements, and boundary cases.

### Module 4 — Interior Design and Craft Studio
- Organize inspiration by room, style, colour family, and budget.
- Support search, filters, detail pages, and accessible image descriptions.
- Let customers save inspiration to project boards.
- Support craft tutorials and safe, validated local image previews/submissions.
- Provide content moderation and reporting before public customer submissions are published.

### Module 5 — Customer Dashboard and Project Workspace
- Display projects, saved palettes, room visualizations, calculator estimates, favourites, addresses, carts, and orders.
- Project data is private and authorization is checked on every request.
- Support project rename, archive, delete, and export.
- Provide account settings, session management, password recovery, and deletion/export workflows.
- Dashboard data must be paginated and derived from server-authoritative records.

### Module 6 — Admin and Business Management
- Add role-based permissions beyond a single all-powerful admin flag.
- Manage products, variants, SKU, categories, pricing, stock, images, and active status.
- Manage order fulfilment states, cancellations, refunds, messages, and customer support.
- Keep immutable/auditable records for price, payment, inventory, and permission changes.
- Provide sales, order, inventory, and customer metrics with date filters and CSV export.
- Require MFA for privileged accounts before public production launch.

### Module 7 — Professional E-commerce and Payments
- Product catalog supports variants, SKU, images, attributes, availability, reviews, and search.
- Cart and checkout use server-calculated prices and current stock.
- Add address book, serviceability/PIN validation, shipping fees, discount rules, tax configuration, and final order review.
- Integrate a selected payment provider in sandbox first.
- Verify signed webhooks server-side, use idempotency, reconcile payment/order state, and handle retries safely.
- Implement cancellation/refund states, invoice generation, and payment audit trail.
- Never collect or store raw card credentials.
- Add shipment status integration only after a carrier/provider is selected.

### Module 8 — Enterprise Readiness and Mobile Clients
- Move to PostgreSQL when concurrency, hosting, and operational requirements justify it; provide tested migrations.
- Use private object storage for images, signed URLs, scanning/validation, lifecycle retention, and deletion.
- Use shared rate-limit/session infrastructure such as Redis for multi-instance deployments where needed.
- Containerize with Docker and document staging/production environments.
- Add structured logs, metrics, tracing, uptime/health alerts, automated backup, and restore drills.
- Add accessibility checks, performance budgets, load tests, dependency/security scanning, and penetration testing.
- Keep REST API contracts versioned/documented for future Android/iOS clients.

## 5. Non-functional requirements

- **Security:** OWASP-aligned input validation, output encoding, authentication/session protection, CSRF controls, rate limiting, least privilege, secure headers, secret management, and audit trails.
- **Privacy:** data minimization, consent for remote image processing, data export/deletion, private-by-default projects, documented retention.
- **Accessibility:** keyboard operation, visible focus, labels, contrast, semantic HTML, and screen-reader status messages.
- **Performance:** responsive mobile-first UI, image optimization, pagination, lazy loading, and measured performance budgets.
- **Reliability:** database transactions for checkout/inventory, idempotent payment handling, backups, and recovery procedures.
- **Maintainability:** modular server routes/services, explicit schemas, migrations, automated tests, and developer setup documentation.
- **Localization:** INR/India configuration initially, but avoid hard-coding currency, tax, and measurement assumptions into business logic.

## 6. Architecture direction

Start with a modular monolith: one deployable Node.js API with clear modules (auth, catalog, cart, orders, projects, visualizer, calculator, content, admin). Keep a stable REST API for browser and future mobile clients. Use SQLite for local development and early single-instance use; validate PostgreSQL migration before enterprise multi-instance operation. Use object storage for private media when remote storage is introduced.

Do not split into microservices until measured scaling, team ownership, or reliability requirements justify the operational cost.

## 7. Delivery sequence

1. Module 0: lock this specification and quality process.
2. Module 1: foundation, reproducible install, migrations, CI, and baseline API regression tests.
3. Module 2: AI Room Colour Visualizer.
4. Module 3: Advanced Paint Cost Calculator and product recommendations.
5. Module 4: Interior Design and Craft Studio.
6. Module 5: Customer Dashboard and unified Project Workspace.
7. Module 6: Admin and Business Management.
8. Module 7: Checkout, verified payments, shipping, tax, returns, and invoices.
9. Module 8: production operations, scale, and mobile app readiness.

Modules may overlap only when their interface contracts and dependencies are agreed and their tests remain independently runnable.

## 8. Out of scope until explicitly approved

- Training a proprietary AI foundation model from scratch.
- Public sharing of private room images by default.
- Storing payment-card information.
- Microservices/Kubernetes before operational need is demonstrated.
- Country-specific tax/legal claims without jurisdiction-specific review.

## 9. Definition of done for every module

A module is complete only when:
1. Acceptance criteria are implemented and reviewed.
2. Unit tests and API tests pass.
3. Browser end-to-end tests pass for critical user journeys where UI is affected.
4. Existing regression tests remain green.
5. Security, privacy, accessibility, and error/empty/loading states are reviewed.
6. Database migrations are tested on fresh and previous schema fixtures.
7. Known limitations are documented; no open release-blocking defects remain.
8. The module's test report and release notes are updated.

No module is called complete based only on static syntax checks.
