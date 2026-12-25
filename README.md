# Folio — Online Bookstore Management System

Full-stack implementation of the **Folio** bookstore based on `LAB-Terminal-AI-5.docx` (Q1–Q7) and `BACKEND-HANDOFF.md`. The existing React + Vite storefront and administrator UI (`src/`) is connected directly to a modular Node.js, Express.js, PostgreSQL, and Sequelize ORM backend (`server/`).

Tested locally with **Node.js v22.18.0**, **npm 10.9.3**, and **PostgreSQL 16** (`postgres:16-alpine`).

## Completed features

- **Storefront & catalog:** Homepage with curated editor's pick slides (gracefully falling back if a featured title is removed), Popular books category shelf, New arrivals, server-paginated `/books` browse page (title/author search, category & availability filters, allowlisted sorting, URL state, 12 per page), header search suggestions (`/` shortcut, arrow keys, Enter, Escape), book detail pages (`/books/:id`), related titles, and local fallback jackets.
- **Guest & customer reading list:** Guest bookmarks persist locally in `folio.guestSaved.v1`. On registration or sign-in, valid guest bookmark IDs merge into PostgreSQL (`PUT /api/saved/:bookId`) and local guest storage clears only after sync succeeds. The legacy `folio.mock.v1` key is ignored.
- **Authentication & authorization:** Real PostgreSQL accounts with `bcryptjs` password hashing, `express-session` backed by PostgreSQL (`sessions` table via `connect-pg-simple`), session regeneration on auth, CSRF token rotation, full session destruction on logout, and DB-backed `isAuthenticated` / `isAdmin` middleware.
- **Transactional checkout & receipts:** Order placement uses `READ COMMITTED` PostgreSQL transactions with `SELECT ... FOR UPDATE` row locks, compare-and-swap stock updates, exact integer PKR arithmetic, `Idempotency-Key` replay protection, optional `expectedPrice` confirmation, server-side total calculation, and immutable `order_items` snapshots (`title`, `author`, `cover`, `price`). No payment is collected for bookstore orders.
- **Customer & admin workspaces:** Customers view only their own paginated order history (`/orders`) with expandable itemized receipts. Administrators manage inventory (`/admin/books`) with add, edit (optimistic `version` conflict protection), and soft delete, plus searchable, status-filtered, paginated customer orders (`/admin/orders`).

## Architecture overview

```text
src/
  main.jsx                 # React Router app, Q5 components, Q6 hooks, auth/order/admin views
  service.js               # Credentialed fetch client with CSRF, AbortSignal, typed ApiError
  style.css                # Preserved editorial Folio design tokens & responsive layouts
  service.test.js          # Unit tests for validators, guest saves, and HTTP client
server/
  app.js                   # Express app factory (dual API/SPA routing in combined prod mode)
  index.js                 # Startup checks, DB connectivity, graceful SIGTERM/SIGINT shutdown
  config/env.js            # Strict environment validation (fails fast on missing/weak values)
  db/
    sequelize.js           # Sequelize instance + bounded pg Pool (optional TLS)
    migrator.js            # Umzug ESM migration runner
    catalogData.js         # 32 seed books + dev-only fixture definitions (no hardcoded secrets)
    migrations/            # 001-initial-schema.js (all tables, CHECK constraints, indexes)
    docker-init/           # Auto-creates isolated folio_test database on fresh Docker volume
  models/                  # Customer, Book, Order, OrderItem, SavedBook + explicit associations
  middleware/              # requestLogger, security (Helmet/CORS), csrf, pgRateLimitStore, rateLimiter, auth, errorHandler
  services/                # validators, authService, bookService, savedService, orderService
  controllers/             # health, auth, book, saved, order controllers
  routes/                  # apiRoutes (/api/*) and labRoutes (/, /books, /books/:id, /search, POST /orders)
  scripts/                 # dev, migrate, seedDev, seedCatalog, provisionAdmin, prepareTestDb
  tests/api.test.js        # Backend integration, security, concurrency & prod routing tests
tests/
  storefront.spec.js       # Playwright E2E suite against real Express + PostgreSQL stack
```

## Database schema and relationships

All timestamps are stored in UTC (`TIMESTAMPTZ`), serialized as ISO strings, and exposed in camelCase. Prices and totals use exact whole-rupee integer PKR arithmetic (`INTEGER` prices `1..1,000,000`, `BIGINT` totals).

| Table / Model | Key columns & guarantees |
| --- | --- |
| `customers` (`Customer`) | `id` PK, `name`, unique normalized `email` (`CHECK email = LOWER(BTRIM(email))`), `password` (`bcryptjs` hash only, excluded by `defaultScope`), `role` (`'customer' \| 'admin'`), timestamps. |
| `books` (`Book`) | `id` PK, `title`, `author`, `category` (`Fiction \| Programming \| Science \| History \| Business`), `price`, `stock >= 0`, `cover` (local `/covers/...` allowlist, default `/covers/fallback.svg`), `synopsis`, `popularity`, `version >= 1`, `deletedAt` (soft delete), timestamps. |
| `orders` (`Order`) | `id` PK, `customerId` FK → `customers.id` (`ON DELETE RESTRICT`), `orderDate`, `totalAmount`, `status` (`'Processing' \| 'Completed'`), `idempotencyKey`, `requestFingerprint`, timestamps. Partial unique index on `(customerId, idempotencyKey)` where key is not null. |
| `order_items` (`OrderItem`) | `id` PK, `orderId` FK → `orders.id` (`ON DELETE RESTRICT`), `bookId` FK → `books.id` (`ON DELETE RESTRICT`), `quantity` (`1..1000`), `price`, `title`, `author`, `cover` snapshots, timestamps. |
| `saved_books` (`SavedBook`) | Composite PK `(customerId, bookId)` with FKs (`ON DELETE CASCADE`), `createdAt`. Active books only returned by API. |
| `sessions` | `sid` PK, `sess` JSON, `expire` timestamp (indexed), managed by migrations for `connect-pg-simple`. |
| `rate_limits` | `key` PK, `hits`, `resetAt` timestamp (indexed), shared PostgreSQL store for login rate limiting. |

**Associations:** `Customer` `hasMany` `Order` (`as: 'orders'`); `Order` `belongsTo` `Customer` (`as: 'customer'`); `Order` `hasMany` `OrderItem` (`as: 'items'`); `OrderItem` `belongsTo` `Order` (`as: 'order'`); `Book` `hasMany` `OrderItem` (`as: 'orderItems'`); `OrderItem` `belongsTo` `Book` (`as: 'book'`); `Customer` `belongsToMany` `Book` through `SavedBook` (`as: 'savedBooks'`).

## Environment variables

Copy `.env.example` to `.env` (git-ignored) and set strong values before starting the server. Generate a session secret with:

```sh
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

| Variable | Description |
| --- | --- |
| `NODE_ENV` | `development`, `test`, or `production`. |
| `PORT` | Express listen port (default `3000`). |
| `DATABASE_URL` | PostgreSQL connection URL for dev/prod (Docker Compose default uses host port `5440`). |
| `TEST_DATABASE_URL` | Isolated PostgreSQL URL for tests (must end with `_test`). |
| `DB_POOL_MAX` | Sequelize max connection pool size (`2..100`, default `10`). |
| `DB_SSL`, `DB_SSL_REJECT_UNAUTHORIZED` | Enable TLS (`DB_SSL=true`) and certificate verification (`true`) for managed PostgreSQL. |
| `SESSION_SECRET` | Required signing secret (minimum 32 chars in production, no placeholders allowed). |
| `SESSION_MAX_AGE_MS` | Session cookie expiry in ms (default 7 days). |
| `COOKIE_SECURE` | `true` by default in production (HTTPS). Set `false` only for local HTTP smoke tests. |
| `TRUST_PROXY` | Reverse proxy hop count/setting (e.g. `1` behind Render/Railway/Nginx; `false` locally). |
| `CLIENT_ORIGIN` | Exact allowed browser origin(s) for CORS (comma-separated, never `*`). Default `http://localhost:5173`. |
| `BCRYPT_ROUNDS` | `bcryptjs` cost (`10..15`; default `12` in production, `10` in dev/test). |
| `SERVE_STATIC` | Serve `dist/` SPA from Express (`true` default in production, `false` in dev). |
| `VITE_API_BASE_URL` | Optional public API base URL; leave empty to use relative `/api`. |
| `DEV_CUSTOMER_PASSWORD`, `DEV_ADMIN_PASSWORD` | Optional passwords for `npm run seed:dev` (if omitted, strong random ones are generated and printed once). |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used exclusively by `npm run admin:provision` (password 12–72 bytes). |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Docker Compose overrides (`POSTGRES_PORT` defaults to `5440` to avoid collisions on `5432–5439`). |

## Local setup and commands

```sh
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with strong SESSION_SECRET and POSTGRES_PASSWORD / matching DATABASE_URL + TEST_DATABASE_URL

# 3. Start PostgreSQL 16 (creates folio_dev and folio_test)
docker compose up -d --wait

# 4. Run versioned migrations
npm run db:migrate

# 5. Seed development fixtures (32 books, 3 customers, 1 admin, 3 historical orders; safe to re-run)
npm run seed:dev

# 6. Start both Express (http://localhost:3000) and Vite (http://localhost:5173)
npm run dev
```

Other database and lifecycle scripts:

```sh
npm run db:migrate:status   # Show executed and pending migrations
npm run db:migrate:down     # Roll back latest migration
npm run seed:catalog        # Production-safe catalog-only import (32 books, preserves existing edits)
npm run admin:provision     # Controlled first-admin creation from ADMIN_NAME/ADMIN_EMAIL/ADMIN_PASSWORD
npm run dev:server          # Express API only (http://localhost:3000)
npm run dev:client          # Vite dev server only (http://localhost:5173, proxies /api to :3000)
npm run build               # Production React bundle in dist/ (forces NODE_ENV=production)
npm start                   # Start production server serving SPA + API
```

### Development accounts

`npm run seed:dev` creates three customers (`sara@folio.demo`, `ali@folio.demo`, `noor@folio.demo`) and one administrator (`admin@folio.demo`), refusing to run when `NODE_ENV=production`. Sign in at `http://localhost:5173/login` using the `DEV_CUSTOMER_PASSWORD` / `DEV_ADMIN_PASSWORD` values in your local `.env` (or the one-time passwords printed when `seed:dev` first ran). Demo bypass buttons and `folio.mock.v1` have been removed.

Seeded catalog highlights: **The Midnight Library** (`id: 1`) starts at **3 copies**, and **Seven Brief Lessons on Physics** (`id: 22`) starts at **0 copies** (sold out). Re-running `npm run seed:dev` preserves changed stock, passwords, and new orders.

## URLs

- **Development frontend:** `http://localhost:5173` (proxies `/api` → `http://localhost:3000`)
- **Development backend / lab API origin:** `http://localhost:3000`
- **Combined production server (local):** `http://localhost:<PORT>` (serves SPA for HTML navigation and lab JSON for `Accept: application/json` or `*/*`)

## API documentation

Standard response envelopes:
- Success: `{ "success": true, "data": ..., "message": "..." }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "fields": {...} }, "requestId": "req_..." }`

| Method & route | Access | Behavior |
| --- | --- | --- |
| `GET /` | Public | Lab welcome JSON (serves `dist/index.html` for `Accept: text/html` when `SERVE_STATIC=true`). |
| `GET /books` | Public | Lab active available books (`stock > 0`) as JSON (or SPA for `Accept: text/html`). |
| `GET /books/:id` | Public | Lab single active book or `404` (or SPA for `Accept: text/html`). |
| `GET /search?category=Programming` | Public | Lab category filter across active books. |
| `GET /api/health` | Public | Process liveness probe (`200`). |
| `GET /api/ready` | Public | Database readiness probe (`200` or `503`). |
| `GET /api/session` | Public | Bootstrap `{ user, csrfToken }` (`Cache-Control: no-store`). |
| `POST /api/register` | Public + CSRF | Register `customer` (`name`, `email`, `password`; rejects `role`), regenerate session, return `201`. |
| `POST /api/login` | Public + CSRF + RL | Login (`email`, `password`), 5 attempts / 10 min per IP (`429` + `Retry-After`), regenerate session. |
| `POST /api/logout` | CSRF | Destroy session in PostgreSQL and clear `folio.sid` cookie. |
| `GET /api/books` | Public | Query `{ items, total, page, limit }` (`title`/`q`, `category`, `availability`, `sort`, `page`, `limit <= 100`). Includes sold-out titles. |
| `GET /api/books/:id` | Public | Single active book with `cover`, `synopsis`, `stock`, `price`, `version`. |
| `POST /api/books` | Admin + CSRF | Create book (`201`). Default cover `/covers/fallback.svg`. |
| `PUT /api/books/:id` | Admin + CSRF | Update book with optional `version` / `expectedUpdatedAt` optimistic lock (`409 BOOK_CONFLICT` on stale edit). Preserves omitted metadata. |
| `DELETE /api/books/:id` | Admin + CSRF | Soft-delete book (`200 { id }`), preserving historical receipts. |
| `GET /api/saved` | Auth | Signed-in customer's active saved `bookIds`. |
| `PUT /api/saved/:bookId` | Auth + CSRF | Idempotently bookmark an active book. |
| `DELETE /api/saved/:bookId` | Auth + CSRF | Idempotently remove a bookmark. |
| `POST /api/orders` & `POST /orders` | Auth + CSRF | Place order (`{ customerId?, bookId, quantity, expectedPrice? }`, optional `Idempotency-Key`). Rejects mismatched `customerId` (`403`) and price/status overrides (`400`). |
| `GET /api/orders` | Auth | Paginated current customer's orders with `items` (`distinct` count, newest first). |
| `GET /api/admin/orders` | Admin | Paginated orders across all customers with `items` and minimal `customer { id, name, email }`; supports `q` and `status`. |

### Testing authenticated API routes with curl (cookie jar + CSRF)

All mutating requests (`POST`, `PUT`, `DELETE`), including login and logout, require the session cookie and matching `X-CSRF-Token` header:

```sh
# 1. Bootstrap guest session and extract CSRF token
CSRF=$(curl -sS -c cookies.txt http://localhost:3000/api/session | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.csrfToken);")

# 2. Sign in (rotates session cookie and CSRF token!)
CSRF=$(curl -sS -b cookies.txt -c cookies.txt \
  -H "Content-Type: application/json" -H "X-CSRF-Token: $CSRF" \
  -d '{"email":"sara@folio.demo","password":"YOUR_LOCAL_DEV_PASSWORD"}' \
  http://localhost:3000/api/login | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.csrfToken);")

# 3. Place an idempotent order via the assignment alias POST /orders
curl -sS -b cookies.txt \
  -H "Content-Type: application/json" -H "X-CSRF-Token: $CSRF" \
  -H "Idempotency-Key: lab-demo-order-0001" \
  -d '{"customerId":1,"bookId":1,"quantity":1}' \
  http://localhost:3000/orders

# 4. Inspect customer orders and public lab endpoints
curl -sS -b cookies.txt http://localhost:3000/api/orders
curl -sS http://localhost:3000/books
curl -sS "http://localhost:3000/search?category=Programming"
```

## Input validation & XSS prevention (Q7 #8)

Folio defends against Cross-Site Scripting (XSS) on both sides of the boundary:
1. **Input validation (server-side):** Every endpoint validates JSON types, rejects unexpected/protected fields, enforces string length bounds, normalizes emails, checks numeric ranges, allowlists categories/sorts/statuses, and restricts `cover` paths strictly to local `/covers/<safe>.(svg|png|jpg|jpeg|webp)` files (blocking `javascript:` URLs, `data:` URLs, and path traversal `..`).
2. **Safe output handling (React + CSP):** Dynamic values (book titles, authors, synopses, customer names, error messages) are rendered as React JSX text nodes—never via `dangerouslySetInnerHTML`, `innerHTML`, or string-concatenated HTML—so characters like `<`, `>`, `&`, and `"` are automatically HTML-escaped and displayed harmlessly as text rather than executed as scripts. Helmet adds a restrictive Content Security Policy (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`) as defense in depth.

## Verification results

Run all automated suites with:

```sh
npm test          # 3/3 passed — validators, guest save isolation, HTTP client CSRF/error mapping
npm run test:api  # 13/13 passed — migrations, lab routes, dual HTML/JSON routing, auth, CSRF, rate limit, concurrency, idempotency, rollback, stale edits, snapshots, 503 readiness, proxy Secure cookie, redacted logging
npm run build     # Passed — production dist/ bundle (322.38 kB JS / 99.88 kB gzip; no React dev code, no secrets)
npm run test:e2e  # 3/3 passed — Playwright E2E against live Express + Vite + PostgreSQL folio_test (isolated ports 3005/5175)
```

Production smoke verification also passed against `NODE_ENV=production SERVE_STATIC=true node server/index.js` (health, readiness, HTML/JSON/`*/*` negotiation, hashed immutable asset delivery, missing asset `404`, unknown `/api/*` JSON `404`, `POST /orders` pre-SPA JSON `403`, and clean `SIGTERM` exit `0`).

## Q1–Q7 assignment checklist

- **Q1 (Express.js & Request Handling):** `GET /`, `GET /books` (available `stock > 0`), `GET /books/:id`, `GET /search?category=...`, `POST /orders` (`customerId`, `bookId`, `quantity`), and method + redacted URL request logger (`server/middleware/requestLogger.js`).
- **Q2 (Authentication & Sessions):** Real login/register forms, PostgreSQL credential verification, `express-session` with PostgreSQL store, `isAuthenticated` and `isAdmin` middleware, `POST /api/logout` destroying session and expiring cookie.
- **Q3 (PostgreSQL & Sequelize ORM):** `Customer`, `Book`, `Order`, `OrderItem` (plus `SavedBook`, `sessions`, `rate_limits`), full associations, validations/DB `CHECK` constraints, repeatable dev seeds (4 users, 32 books, 3 orders), and order retrieval via Sequelize associations.
- **Q4 (REST API & CRUD):** Express Router, separate controllers/services, `GET/POST/PUT/DELETE /api/books`, title/author search, category filtering, `page`/`limit` pagination, consistent JSON envelopes, and proper HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `429`, `500`, `503`).
- **Q5 (React Components & Props):** `Navbar`, `BookCard`, `BookList` (`map()` with stable keys), `SearchBar`, `OrderForm`, and `Footer` using props and `useState`.
- **Q6 (Hooks, Routing & API Integration):** `useEffect` (with `AbortController`), `useState`, routes `/`, `/books`, `/books/:id`, `/orders` (plus `/saved`, `/login`, `/register`, `/admin/books`, `/admin/orders`), `useParams`, `useNavigate`, `POST /api/orders`, and server success/error messages.
- **Q7 (Security):** `bcryptjs` hashing & compare, Helmet CSP, restricted CORS (`http://localhost:5173` in dev; exact HTTPS origin in prod), login rate limit (5 attempts / 10 min via shared PostgreSQL store returning `429` + `Retry-After`), parameterized Sequelize queries + escaped `ILIKE`, strict server validation, CSRF protection, and documented XSS defense.

## Production deployment procedure

No external hosting account or live database credentials are configured in this workspace, so **Folio is verified locally only** (not yet deployed to a public URL). To deploy to a managed host (e.g. Render, Railway, Fly.io, or a Linux VM behind Nginx/TLS):

1. Provision managed **PostgreSQL 16** with automated daily backups and TLS enabled.
2. Configure environment variables in the host secret manager: `NODE_ENV=production`, `PORT`, `DATABASE_URL`, `DB_SSL=true`, `DB_SSL_REJECT_UNAUTHORIZED=true`, `DB_POOL_MAX` (sized below the database plan's connection limit), strong `SESSION_SECRET`, `COOKIE_SECURE=true`, `TRUST_PROXY=1` (matching your proxy hop count), `SERVE_STATIC=true`, and exact HTTPS `CLIENT_ORIGIN` (if frontend and API ever run on separate origins).
3. Back up the database before any release migration.
4. Build with `npm ci && npm run build`.
5. Run one release migration step **before** routing traffic to new instances: `npm run db:migrate`.
6. On initial launch only, import the catalog and create the first admin (never run `seed:dev` in production): `npm run seed:catalog` and `ADMIN_NAME=... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:provision`.
7. Start with `npm start` (handles `SIGTERM`/`SIGINT` graceful drain), wire health/readiness checks to `/api/health` and `/api/ready`.
8. **Rollback plan:** Roll back application image first (keep schema additive/backward-compatible across releases); run `npm run db:migrate:down` only if safe for active data, or restore the pre-migration backup for destructive changes.
9. Verify live HTTPS URL in a clean browser across guest browse, registration, order placement, restart persistence, and admin workflows.

## Troubleshooting

- **Missing env error on startup:** Ensure `.env` exists and `DATABASE_URL` and `SESSION_SECRET` (≥16 chars dev, ≥32 chars prod) are set.
- **Port 5440 already in use:** Set `POSTGRES_PORT` in `.env` and update the port in `DATABASE_URL` / `TEST_DATABASE_URL`, then run `docker compose up -d --wait`.
- **403 `CSRF_INVALID` in curl/Postman:** Bootstrap `GET /api/session` first, keep the cookie jar across requests, and send the latest `X-CSRF-Token` returned by bootstrap, `/api/login`, or `/api/register`.
- **429 on `/api/login`:** Five attempts are allowed per 10 minutes per IP; wait for `Retry-After` seconds.
- **Stale dev server:** Remember `npm run dev` starts both Express (`:3000`) and Vite (`:5173`). If Vite was started without Express, `/api/*` requests fail until Express is running.

## Remaining limitations

- **Public deployment pending:** Hosting provider, public URL, managed PostgreSQL credentials, and TLS proxy settings are open decisions awaiting user confirmation.
- **Payment, shipping & email:** Intentionally out of scope per the assignment and handoff brief; checkout records orders without collecting payment or sending emails.
- **Admin order status updates & multi-book cart:** Not requested by the current assignment/frontend UI; each checkout places a single-title order with editable quantity.
