# ColorMyHome V2 / V3 Development Baseline

> This codebase is the V2 implementation used as the starting baseline for the approved **ColorMyHome V3** master development specification. The V3 product scope and release gates are documented separately; this README describes the currently implemented baseline, not features that are only planned.

- [V3 Master Development Specification](MASTER-SPEC.md)
- [V3 Development Roadmap](DEVELOPMENT-ROADMAP.md)
- [Quality Gates](QUALITY-GATES.md)
- [Module Status and Test Log](MODULE-STATUS.md)
- [Start Here](V3-START-HERE.md)

For new development, use Node.js 26 LTS. Node.js 22.23.5+ is retained as the minimum declared compatibility floor in `package.json`. The Node.js release schedule currently lists 26.x as Active LTS and 22.x/24.x as Maintenance LTS.

---

ColorMyHome is a home painting, interior inspiration and creative-shopping web application. This V2 rebuild keeps the original HTML/CSS design direction and adds a safer Express + SQLite application layer, interactive browser tools, order requests, customer saved colour ideas, and an administrator workspace.

## What is included

### Customer-facing pages

- Home, About, Contact, Paint Studio, Interior Design and Craft Studio.
- Product catalogue with search, category filtering, live stock display and add-to-cart.
- Account registration, login, logout and customer session lookup.
- Cart item quantity controls and server-side stock validation.
- Delivery details and order-request creation.
- Order history and saved paint-colour ideas.
- Paint quantity/cost estimator with door/window deductions and a wastage allowance.
- Browser-only manual paint brush preview: upload a room image, brush a colour overlay, erase, undo, reset and download the mock-up.
- Browser-only craft image preview.

### Administrator tools

- Admin dashboard metrics.
- Create products, update prices and stock, activate/deactivate catalogue entries.
- Review order requests and update order status.
- Review customer contact messages and mark them read/resolved.
- Inventory is decremented when an administrator moves an order into a paid/fulfilment state, and restored if a committed order is cancelled.
- Admin actions are recorded in an audit log.

### Backend and security

- Express 5, with Node.js as specified in the requirements below.
- SQLite database created automatically on first start.
- Password hashing with bcryptjs.
- Signed JWT session in an HttpOnly, SameSite=Lax cookie; no auth token in localStorage.
- Double-submit CSRF token for unsafe API methods.
- Helmet security headers and a same-origin Content Security Policy.
- API, authentication and contact-form rate limiting.
- Request size limits, input validation, parameterized SQL statements and server-side price calculation.
- Static server serves only `public/`; source code, environment files and the database are outside the web root.
- Additive schema migrations for the earlier prototype's SQLite tables. Legacy products without recorded inventory default to zero stock until an administrator verifies and sets quantities.

## Requirements

- Node.js 22.23.5 or newer. Prefer a currently supported LTS release (Node.js 26 LTS, 24 LTS, or 22.23.5+).
- npm.

## Run locally

1. Extract the project and open a terminal in the project directory.
2. Install dependencies (this also creates `package-lock.json`; keep that lockfile under version control):

   ```bash
   npm install
   ```

3. Copy the example environment file:

   Windows Command Prompt:

   ```bat
   copy .env.example .env
   ```

   macOS/Linux:

   ```bash
   cp .env.example .env
   ```

4. Edit `.env` and set a private random secret of at least 32 characters for `JWT_SECRET`. Do not commit `.env`.
5. Start the server:

   ```bash
   npm start
   ```

6. Visit <http://localhost:3000>.

SQLite data is written to `./data/colormhome.sqlite` by default. The directory is created automatically. To use a different database path, set `DB_FILE` in `.env`.

## Create the first administrator

1. Start the app and register your personal account through `register.html`.
2. Stop the server.
3. Promote that account by email:

   ```bash
   npm run promote-admin -- you@example.com
   ```

4. Restart the server and sign in again. Open `admin.html`.

There is no default administrator account or default password. Promotion is an explicit local/server operator action.

## Tests and checks

Run JavaScript syntax and static asset checks:

```bash
npm run check
npm run verify
```

Run the Node test suite after installing dependencies:

```bash
npm test
```

The integration test starts an isolated temporary SQLite database and checks health, CSRF, registration/login, product listing, cart operations, order requests, saved ideas, contact form, admin permissions, inventory decrement/restock, mixed-availability cart handling and attempts to access private server files.

## Important launch limitations

This project is a development-ready foundation, not a production-certified store. The following are intentionally not represented as completed:

- **Payments:** No payment gateway is connected. Checkout creates an `awaiting_payment` order request and clearly states that no money is collected. Integrate a provider such as Razorpay or Stripe with server-side signature verification and webhook reconciliation before accepting real orders. Admin status updates are manual and must only be used after independent payment verification.
- **AI wall segmentation:** Paint Studio is a manual browser-based brush overlay. It is not an AI wall detector. Automatic wall selection requires an image segmentation model or a vetted third-party service and explicit user consent.
- **Photo uploads:** Room and craft photos remain in the browser for preview/download; they are not uploaded or published. Persistent customer galleries need private object storage, access controls, image validation, retention rules and deletion controls.
- **Email/SMS:** Contact messages are saved in SQLite, but no outbound email or SMS provider is connected.
- **Shipping/tax:** Delivery details are captured, but shipping fees, GST invoices, serviceability/PIN checks and carrier tracking are not integrated.
- **Inventory reservation:** Stock is committed when an administrator confirms an order as paid/fulfilment-ready. Awaiting-payment requests do not reserve stock, so busy stores should add payment-time inventory reservations and expiry handling.
- **Multi-instance rate limits:** The built-in rate limiter uses in-memory storage. Use a shared Redis store when running multiple app instances.
- **Operations:** Before public launch add HTTPS, backups, monitoring, structured logs, restore drills, dependency scanning, privacy/terms/refund policies, accessibility review and load testing.

## Recommended next implementation steps

1. Connect a payment provider in test mode and implement signed webhooks/idempotency.
2. Add image segmentation for wall-only recolouring, plus explicit consent and photo deletion.
3. Add customer address book, order cancellation/refund workflows, shipping/PIN validation and invoices.
4. Add image-backed catalogue, product variants, customer reviews and searchable inventory.
5. Add automated browser tests (Playwright), accessibility checks and CI on every change.
6. Move from SQLite to PostgreSQL when concurrent traffic, multi-instance hosting or operational requirements justify it.
7. Add email verification, password reset, MFA for administrators and admin session revocation.

## Folder layout

```text
ColorMyHome-V2/
├── public/                 # Only files served to browsers
│   ├── css/
│   ├── js/
│   ├── index.html
│   ├── paint-studio.html
│   ├── shop.html
│   ├── cart.html
│   ├── my-orders.html
│   └── admin.html
├── scripts/
│   ├── promote-admin.js
│   └── verify-static.js
├── test/
│   └── api.test.js
├── data/                   # Created at runtime; never served publicly
├── server.js
├── package.json
└── .env.example
```
