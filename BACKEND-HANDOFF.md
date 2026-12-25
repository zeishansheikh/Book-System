# Folio | Backend implementation and launch brief

## Outcome and priorities

Connect the existing React storefront and administrator screens to a working Node.js, Express, PostgreSQL and Sequelize application. Use the assignment in LAB-Terminal-AI-5.docx as the functional authority, especially Q1–Q4 and Q7. Preserve the existing Folio visual design and the React components and hooks required by Q5–Q6. FRONTEND-DESIGN.md describes the prototype. This brief supersedes its mock-only instructions.

A customer must be able to register, sign in, save a title, order available stock and reopen the receipt after a server restart. An administrator in a separate browser must see that order and the updated stock, then manage the catalog. Visitors can browse. Ordering records a bookstore order without collecting payment. Keep payment, shipping, email and unrelated redesigns outside this scope.

Deliver runnable local development and production builds. Prepare a public deployment when an authorized hosting target and database are available. Treat the host and public URL as open decisions until confirmed. Get approval before creating paid resources, publishing to an unspecified account or replacing a live deployment.

## 1. Inspect before changing

- Read README.md, package.json, src/service.js, src/main.jsx, src/service.test.js, tests/storefront.spec.js and playwright.config.js. Run the existing checks to establish a baseline. Preserve the DOCX, design brief, fonts, public/covers assets and package lock. Edit source and regenerate dist through the build.
- Extract the 32 seed books and historical fixtures from src/service.js before replacing it. Preserve IDs or remap every reference consistently, including featured slides, sold-out titles, orders and jacket paths. Keep The Midnight Library at 3 copies and Seven Brief Lessons on Physics at 0 in fresh development fixtures. Avoid subtracting seed orders twice.
- The current service reads folio.mock.v1 and returns entire store snapshots. Provider, Auth, OrderForm, Inventory, BookEditor, Navbar and Orders depend on this behavior. SearchBar, Home, saved books and related titles expect more than one page of books. Inspect all service callers, including inline handlers. Replace these assumptions together.
- Use the existing ESM project and npm lockfile. A practical layout is server/app.js for the Express app factory, server/index.js for startup and shutdown, then config, db, migrations, seeders, models, routes, controllers, services, middleware and tests under server/. Keep routing, HTTP validation and transactional business logic easy to test independently. Choose compatible maintained package versions and document the tested Node and PostgreSQL versions.

## 2. Route ownership and environments

Run Vite at http://localhost:5173 and Express at http://localhost:3000 in development. Proxy /api to Express. Point the React client at relative /api URLs. Support direct API calls on the Express origin for grading. Use one origin in production for the SPA and API where possible. If separate origins are required, configure the API base, cookie policy and exact allowed frontend origin together.

The lab assigns GET /, /books and /books/:id to Express and React. Keep the Express routes on the API origin. In a combined production server, serve the SPA for HTML navigation on those paths and the lab responses for JSON or default command-line requests. Explicitly test Accept: text/html, application/json and */*. Handle POST /orders before SPA routing. Serve static assets and return index.html only for recognized browser navigation or the React 404 screen. Unknown API paths must return JSON 404. Missing assets must return 404. Test deep links to /orders, /books/1 and /admin/books after a refresh.

Provide .env.example with placeholders and validated startup settings for NODE_ENV, PORT, DATABASE_URL, SESSION_SECRET, CLIENT_ORIGIN and any actual proxy, database TLS and seed settings. Keep real values in ignored environment files or the host's secret manager. Only public settings may have a VITE_ prefix. Provide a reproducible local PostgreSQL option, clear migration and seed commands, and one command for running both development processes. Fail clearly when required configuration is missing.

## 3. PostgreSQL schema and fixtures

Use versioned Sequelize migrations, foreign keys, database constraints and model validation. Use generated integer IDs compatible with the React numeric comparisons. Store timestamps in UTC, return ISO strings and use consistent camelCase API attributes.

| Model | Fields and guarantees |
| --- | --- |
| Customer | id, name, email, password, role, timestamps. Normalize email by trimming and lowercasing, enforce unique normalized email in PostgreSQL. Store only the bcryptjs hash in password. Default role customer, allow only customer or admin. Explicitly select public fields. |
| Book | id, title, author, category, price, stock, cover, synopsis, popularity, timestamps, deletedAt. Require nonempty trimmed text, positive price and integer stock at least zero. Use soft deletion. Default cover /covers/fallback.svg. |
| Order | id, customerId, orderDate, totalAmount, status, idempotencyKey, request fingerprint or equivalent persisted request fields. Default Processing. Preserve existing receipt status labels. Enforce uniqueness of customerId plus idempotencyKey for keyed submissions. |
| OrderItem | id, orderId, bookId, quantity, price, title, author, cover. Snapshot unit price and display fields at purchase. Require positive integer quantity and positive unit price. |
| SavedBook | customerId, bookId, createdAt. Unique customer/book pair. Exclude removed books from saved results. |
| Session storage | PostgreSQL-backed express-session store with expiration, cleanup and migration-managed table compatible with the chosen adapter. |

Customer has many orders. Order belongs to customer and has many items. Each item belongs to one order and one book. Book has many order items. Customers and books have a many-to-many saved relationship. Define association aliases explicitly for receipt queries. Protect historical orders from cascading catalog deletion. Index orders by customer/date and date/id, and add indexes for common catalog filters as justified.

Use exact PKR arithmetic. The current UI uses whole rupees, so integer rupees with bounded prices, quantities and checked totals are sufficient. If using NUMERIC, handle Sequelize decimal strings explicitly and keep receipt formatting and totals exact. Never use floating point for fractional currency.

Provide repeatable development seeds with three customers, one administrator, 32 books and multiple historical orders with items. Create password hashes with bcryptjs using secrets supplied at seed time or generated local credentials. Document local access safely. Reset sequences after explicit IDs. Running seeds again must preserve changed stock, credentials and real orders. Keep demo users and historical fixtures out of production. Supply a separate catalog-only import and controlled first-admin provisioning command. Never run destructive sync, resets or automatic reseeding at app startup.

## 4. API contract

Use Express Router, separate controllers and shared services for canonical and lab routes. Return JSON shaped as { success: true, data, message? } or { success: false, error: { code, message, fields? }, requestId }. Use 200 for reads, updates and deletes with a body, 201 for creations, 400 for invalid input, 401 for missing authentication, 403 for forbidden access, 404 for missing resources, 409 for conflicts, 429 for throttling and 500 for unexpected failures. Return safe messages and log internal details privately.

| Method and route | Access and behavior |
| --- | --- |
| GET / | Express welcome message for the lab. Respect the HTML routing rules above. |
| GET /books | Return all available active books with stock above zero for the lab. |
| GET /books/:id | Return one active book or 404. |
| GET /search?category=Programming | Filter the active catalog by category. |
| GET /api/books | Public. Return { items, total, page, limit }. Include active sold-out books by default so the UI can show availability. |
| GET /api/books/:id | Public. Return the active book including cover, synopsis, stock and price. |
| POST /api/books | Admin only. Create from validated title, author, category, price and stock. Return created book. |
| PUT /api/books/:id | Admin only. Validate editable fields, preserve omitted display metadata and protect against stale inventory edits. Return updated book. |
| DELETE /api/books/:id | Admin only. Soft-delete and return removed ID. |
| GET /api/session | Public bootstrap. Return { user, csrfToken } with user null for guests or { id, name, email, role } for the current account. |
| POST /api/register | Accept name, email and password. Create a customer, regenerate session and return signed-in user and fresh CSRF token. |
| POST /api/login | Verify email and password, regenerate session and return user and fresh CSRF token. |
| POST /api/logout | Destroy session, expire the matching cookie and return success. Refresh guest bootstrap before the next mutation. |
| GET /api/saved | Signed-in user's active saved book IDs. |
| PUT or DELETE /api/saved/:bookId | Idempotently add or remove the signed-in user's bookmark. |
| POST /api/orders and POST /orders | Same authenticated handler. Accept { customerId, bookId, quantity } for the assignment. Derive ownership from the session, reject mismatched customerId. Return the committed receipt and remaining stock. |
| GET /api/orders | Return only the current user's orders, newest first, including items through Sequelize associations. |
| GET /api/admin/orders | Admin only. Return all customers' orders with items and minimal customer { id, name, email }. Support order-number/customer search and status filtering. |
| GET /api/health and /api/ready | Process liveness and database readiness. Return 503 for unavailable dependencies on readiness. |

Map the browse URL q to the service's title parameter. Match case-insensitive substrings in title or author. Support category, availability, sort, page and limit. Normalize the exact availability value used by Browse. Allow only popular, price-asc, price-desc and title sorts, with ID as a deterministic tie-breaker. Default page 1 and limit 12, cap limit at 100. Validate positive integers and reject invalid sort values. Return the filtered total before pagination. Use parameterized Sequelize predicates and escape wildcard characters for literal searches. Keep catalog categories consistent with the editor. For paginated order lists count distinct orders, include all their items and expose controls to reach every page.

## 5. Session and security requirements

- Implement isAuthenticated and isAdmin on the server, including all aliases. Load the active user from the session ID reference and verify the current database role. Registration always creates a customer. Reject client-supplied role, price overrides on orders, protected fields and malformed IDs. Return minimal explicit response objects.
- Use bcryptjs.hash with a measured work factor and bcryptjs.compare. Validate password length consistently with the current eight-character minimum and bcrypt's 72-byte input limit. Use generic invalid-login feedback. Eliminate the mock demo flag, one-click impersonation and browser SHA-256 credential handling.
- Use express-session with PostgreSQL persistence, a strong environment secret, resave false, saveUninitialized false, HttpOnly, appropriate SameSite, bounded expiry and Secure cookies under production HTTPS. Configure trust proxy for the actual deployment. Regenerate on authentication, save before replying and destroy on logout. Test expiry and restart behavior.
- Issue a session-bound CSRF token via bootstrap and validate it on all mutations including login and logout. Send it in a custom header with credentialed fetch. Rotate it after session changes. Document the cookie and token sequence for lab API testing.
- Use Helmet with a policy compatible with local fonts, styles and jackets. Allow credentialed CORS only from http://localhost:5173 in development and the exact approved HTTPS frontend origin in production. Apply a shared login limiter of five attempts per ten minutes per client IP. Return 429 and Retry-After on the sixth attempt. Use a shared store when running multiple instances.
- Limit body size, validate JSON types, string lengths, finite prices, quantities and stock server-side. Keep cover paths within approved local assets. Render user content as React text. Explain in the README how validation constrains input and output escaping prevents text from executing as HTML. Use allowlisted sort fields and parameterized database queries.
- Log method, redacted requested URL, response status, duration and request ID. Exclude credentials, cookies, tokens and sensitive query values. Centralize error handling, including malformed JSON and database constraint failures. Prevent caching of private session and order responses.

## 6. Checkout and concurrent edits

1. Authenticate and validate the request. Each new checkout intent gets a client-generated Idempotency-Key, retained across retries of that same submission. Support the assignment's plain POST body as well. Scope replay protection to the signed-in customer.
2. In a single managed Sequelize transaction, check for an existing keyed order, lock the active book row for update and recheck stock. Recheck keyed submissions after waiting for locks. Use database uniqueness to settle concurrent duplicate requests. For a matching replay return the original receipt. Reject reuse with different inputs. Resolve uniqueness conflicts after rolling back the losing transaction.
3. Compute the total from the locked database price. If the reviewed price has changed, prompt for confirmation using an optional expected-price check. Insert order and item snapshots and decrement stock atomically. Roll back all writes on any failure. Return a conflict for insufficient stock and refresh the displayed quantity limits.
4. Prevent stale admin forms from restoring units sold since the editor opened. Use a version or updatedAt precondition checked atomically on edits, incremented by checkout too. Show a reload-and-review message for conflicts. Ensure removal and checkout serialize safely.
5. After commit, update displayed stock, navigate to /orders and highlight the returned ID. If a subsequent refresh fails, preserve the confirmed order ID and offer to reload the receipt. Avoid duplicate orders after timeouts or double clicks.

## 7. React integration checklist

- Replace src/service.js internals with a shared fetch client. Include credentials, CSRF, JSON parsing, response status checks, useful errors and abort handling. Keep service.books returning { items, total } plus optional metadata and service.book returning a book. Separate fixture data from the production bundle.
- Replace service.state() with scoped bootstrap and resource queries. Provider should hold current user, saved IDs and needed catalog data. Never send a customer directory or all orders to initialize the storefront. Replace full-state setState calls with targeted updates or refetches. Clear stale errors on retry, prevent out-of-order responses, clear private caches on logout or session expiry and handle 401 and 403 distinctly.
- Keep featured books, New arrivals, category shelves, suggestions, related books, saved titles and inventory reachable beyond the first 12 results. For the small seed catalog, fetching all active pages for shared shelves is acceptable. Keep Browse server-paginated. Handle deleted featured books and missing jackets gracefully.
- Keep guest bookmark IDs in a dedicated local key. Merge valid IDs into the signed-in user's database saves on authentication, clearing guest IDs only after successful sync. Keep users isolated on shared browsers. Ignore the old folio.mock.v1 session, credentials, orders and inventory. Treat all browser state as untrusted.
- Preserve guest checkout return, quantity, safe internal return paths, useParams and useNavigate. Remove demo buttons, simulated account copy and demo receipt language. State accurately that payment is not collected. Update Orders to consume service.orders() and admin order.customer directly. Keep customer identity out of public catalog responses.
- Retain loading, retry, empty, validation, sold-out and error states, mobile layouts, keyboard navigation and existing navigation links. Handle failed save, logout, CRUD and checkout requests visibly. Verify catalog edits and stock changes from a second session after refetch or navigation.

## 8. Verification and launch

Use an isolated PostgreSQL test database with safeguards against resetting development or production data. Replace mock-dependent tests with actual API and UI coverage. Keep the useful existing assertions. Run migrations from an empty database and verify repeatable setup.

| Check | Required evidence |
| --- | --- |
| Lab routes | Welcome, all available books, ID lookup, category search, order POST, method/URL logging and all five REST book operations work. |
| Identity | Registration, normalized duplicate email, real login, bad credentials, sixth-attempt limit, CSRF rejection, logout, session restart, anonymous 401, customer 403 and role injection rejection. |
| Privacy | Two isolated customers see only their own orders and saves. Forged customerId fails. Admin can view both. No password fields or hashes in responses. |
| Catalog | Filters, title/author search, both price sorts, pagination, invalid inputs, sold-out display, CRUD and fallback jacket. |
| Integrity | Two buyers compete for the final copy. Exactly one order commits. Duplicate keyed checkout produces one receipt. Forced item failure rolls back stock and order. Stale admin edit conflicts. Historical receipt survives price changes and removal. |
| Browser | Run Playwright with real credentials and separate browser contexts. Verify guest checkout return, registration, saves, receipts, admin workflows, redirects, deep links, refresh, retry and desktop plus 390px mobile layouts. |
| Production | Build and start the production server. Verify health, readiness, static assets, SPA routing, API JSON, cookie behavior and persistent data after restart. |

Update README.md with exact install, environment, database creation, migration, seed, dev, test, build, production start and first-admin commands. Include a short Q1–Q7 mapping, example API requests with cookie jar and CSRF token, and troubleshooting. Supply a safe deployment procedure with HTTPS, managed PostgreSQL, verified database TLS where required, connection pool limits, backup before migrations, one release migration step, graceful shutdown and a rollback plan compatible with the schema.

For a public release, verify the deployed URL from a clean browser, test the live store and report any limits. If hosting credentials or a target are missing, finish local production verification and identify the exact remaining deployment input. Report the actual URLs, commands run, test results, account setup and any remaining issues. Distinguish local verification from public availability.
