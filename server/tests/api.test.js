import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getDatabaseName, loadConfig } from '../config/env.js';
import { createDatabase } from '../db/sequelize.js';
import { createMigrator } from '../db/migrator.js';
import { initModels } from '../models/index.js';
import { seedDevelopmentData } from '../scripts/seedDev.js';
import { createApp } from '../app.js';

const TEST_CUSTOMER_PASS = 'TestReader-Pass!99';
const TEST_ADMIN_PASS = 'TestAdmin-Pass!99';
const TEST_SECRET = crypto.randomBytes(32).toString('hex');

function getTestConfig(overrides = {}) {
  const baseEnv = {
    ...process.env,
    NODE_ENV: 'test',
    SESSION_SECRET: TEST_SECRET,
    COOKIE_SECURE: 'false',
    CLIENT_ORIGIN: 'http://localhost:5173',
    BCRYPT_ROUNDS: '10',
    SERVE_STATIC: 'false',
    ...overrides,
  };
  const cfg = loadConfig(baseEnv);
  const dbName = getDatabaseName(cfg.databaseUrl);
  if (!dbName.endsWith('_test')) {
    throw new Error(`SAFETY ABORT: Refusing to run destructive test setup on database "${dbName}". Must end with "_test".`);
  }
  return cfg;
}

class HttpClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
    this.csrfToken = null;
  }

  _cookieHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  _storeCookies(response) {
    const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(';');
      const eq = pair.indexOf('=');
      if (eq === -1) continue;
      const name = pair.slice(0, eq).trim();
      const val = pair.slice(eq + 1).trim();
      if (!val || /Max-Age=0/i.test(raw) || /Expires=Thu, 01 Jan 1970/i.test(raw)) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  async request(path, { method = 'GET', body, headers = {}, includeCsrf = true } = {}) {
    const reqHeaders = { Accept: 'application/json', ...headers };
    const cookie = this._cookieHeader();
    if (cookie) reqHeaders.Cookie = cookie;
    if (body !== undefined && typeof body !== 'string') {
      reqHeaders['Content-Type'] = 'application/json';
    }
    if (includeCsrf && !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase()) && this.csrfToken && !reqHeaders['X-CSRF-Token']) {
      reqHeaders['X-CSRF-Token'] = this.csrfToken;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: reqHeaders,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    this._storeCookies(res);

    const contentType = res.headers.get('content-type') || '';
    const json = contentType.includes('application/json') ? await res.json() : null;
    const text = json ? null : await res.text();
    if (json?.data?.csrfToken) {
      this.csrfToken = json.data.csrfToken;
    }
    return { status: res.status, headers: res.headers, json, text };
  }

  async bootstrap() {
    const res = await this.request('/api/session');
    assert.equal(res.status, 200);
    return res;
  }

  async login(email, password) {
    if (!this.csrfToken) await this.bootstrap();
    return this.request('/api/login', { method: 'POST', body: { email, password } });
  }
}

async function resetAndSeedTestDb(config) {
  const db = createDatabase(config);
  const migrator = createMigrator(db.sequelize);
  try {
    await db.sequelize.authenticate();
    // Roll back cleanly and migrate up from an empty database to verify both directions.
    await migrator.down({ to: 0 });
    await migrator.up();
    const models = initModels(db.sequelize);
    await seedDevelopmentData({
      sequelize: db.sequelize,
      models,
      bcryptRounds: 10,
      env: {
        DEV_CUSTOMER_PASSWORD: TEST_CUSTOMER_PASS,
        DEV_ADMIN_PASSWORD: TEST_ADMIN_PASS,
      },
      log: null,
    });
  } finally {
    await db.close();
  }
}

async function startServer(config, opts = {}) {
  const created = createApp(config, opts);
  const server = await new Promise((resolve) => {
    const s = created.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    ...created,
    baseUrl,
    async stop() {
      await new Promise((resolve) => server.close(() => resolve()));
      await created.shutdown();
    },
  };
}

test('config validation rejects missing or placeholder production secrets', () => {
  assert.throws(() =>
    loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://u:p@localhost/db', SESSION_SECRET: 'short' })
  );
  assert.throws(() =>
    loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://u:p@localhost/db',
      SESSION_SECRET: 'replace_with_at_least_32_random_characters_secret_value',
    })
  );
  assert.throws(() =>
    loadConfig({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgres://u:p@localhost/db',
      SESSION_SECRET: 'a'.repeat(32),
      CLIENT_ORIGIN: '*',
    })
  );
  assert.throws(() =>
    loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'mongodb://localhost/db',
      SESSION_SECRET: 'a'.repeat(40),
    })
  );
});

test('full backend verification suite against isolated PostgreSQL test database', async (t) => {
  const config = getTestConfig();
  await resetAndSeedTestDb(config);

  const logs = [];
  const captureLogger = {
    log: (...args) => logs.push(args.join(' ')),
    error: () => {},
  };

  let appInstance = await startServer(config, { logger: captureLogger });
  const anon = new HttpClient(appInstance.baseUrl);
  const sara = new HttpClient(appInstance.baseUrl);
  const ali = new HttpClient(appInstance.baseUrl);
  const admin = new HttpClient(appInstance.baseUrl);

  try {
    await t.test('health, readiness, security headers, CORS, and malformed JSON', async () => {
      const health = await anon.request('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.json.data.status, 'ok');
      assert.equal(health.headers.get('x-powered-by'), null);
      assert.ok(health.headers.get('x-content-type-options') === 'nosniff');
      assert.ok(health.headers.get('content-security-policy'));

      const ready = await anon.request('/api/ready');
      assert.equal(ready.status, 200);
      assert.equal(ready.json.data.database, 'connected');

      const allowedCors = await anon.request('/api/books', {
        headers: { Origin: 'http://localhost:5173' },
      });
      assert.equal(allowedCors.status, 200);
      assert.equal(allowedCors.headers.get('access-control-allow-origin'), 'http://localhost:5173');
      assert.equal(allowedCors.headers.get('access-control-allow-credentials'), 'true');

      const blockedCors = await anon.request('/api/books', {
        headers: { Origin: 'https://evil.example' },
      });
      assert.equal(blockedCors.status, 403);
      assert.equal(blockedCors.headers.get('access-control-allow-origin'), null);

      const badJson = await anon.request('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
        includeCsrf: false,
      });
      assert.equal(badJson.status, 400);
      assert.equal(badJson.json.error.code, 'INVALID_JSON');

      const unknownApi = await anon.request('/api/does-not-exist');
      assert.equal(unknownApi.status, 404);
      assert.equal(unknownApi.json.success, false);
    });

    await t.test('lab routes return expected responses and honor active/available filters', async () => {
      const welcome = await anon.request('/');
      assert.equal(welcome.status, 200);
      assert.match(welcome.json.message, /welcome/i);

      const available = await anon.request('/books');
      assert.equal(available.status, 200);
      assert.equal(available.json.data.length, 31); // 32 active minus ID 22 (stock 0)
      assert.ok(available.json.data.every((b) => b.stock > 0));
      assert.ok(!available.json.data.some((b) => b.id === 22));

      const single = await anon.request('/books/1');
      assert.equal(single.status, 200);
      assert.equal(single.json.data.title, 'The Midnight Library');
      assert.equal(single.json.data.stock, 3);

      const searchProg = await anon.request('/search?category=Programming');
      assert.equal(searchProg.status, 200);
      assert.ok(searchProg.json.data.length >= 5);
      assert.ok(searchProg.json.data.every((b) => b.category === 'Programming'));

      const missingCat = await anon.request('/search');
      assert.equal(missingCat.status, 400);

      const badId = await anon.request('/books/1abc');
      assert.equal(badId.status, 400);

      const missingBook = await anon.request('/books/99999');
      assert.equal(missingBook.status, 404);
    });

    await t.test('catalog filtering, wildcard escaping, sorting, pagination, and input validation', async () => {
      const page1 = await anon.request('/api/books?page=1&limit=12');
      const page2 = await anon.request('/api/books?page=2&limit=12');
      assert.equal(page1.status, 200);
      assert.equal(page1.json.data.items.length, 12);
      assert.equal(page1.json.data.total, 32); // includes sold-out ID 22
      assert.notEqual(page1.json.data.items[0].id, page2.json.data.items[0].id);

      const byAuthor = await anon.request('/api/books?title=Matt%20Haig');
      assert.equal(byAuthor.json.data.items[0].id, 1);

      const byQ = await anon.request('/api/books?q=Sagan');
      assert.equal(byQ.json.data.items[0].id, 19);

      // Escaped wildcard characters must match literally, not all rows.
      const pct = await anon.request('/api/books?title=%25');
      assert.equal(pct.json.data.total, 0);
      const under = await anon.request('/api/books?title=_');
      assert.equal(under.json.data.total, 0);

      const sciInStock = await anon.request('/api/books?category=Science&availability=in-stock');
      assert.equal(sciInStock.json.data.total, 5);
      assert.ok(sciInStock.json.data.items.every((b) => b.category === 'Science' && b.stock > 0));

      const soldOut = await anon.request('/api/books?availability=out-of-stock');
      assert.equal(soldOut.json.data.total, 1);
      assert.equal(soldOut.json.data.items[0].id, 22);

      const asc = await anon.request('/api/books?sort=price-asc&limit=10');
      const desc = await anon.request('/api/books?sort=price-desc&limit=10');
      assert.ok(asc.json.data.items[0].price <= asc.json.data.items[1].price);
      assert.ok(desc.json.data.items[0].price >= desc.json.data.items[1].price);

      const titleSort = await anon.request('/api/books?sort=title&limit=5');
      assert.ok(titleSort.json.data.items[0].title.localeCompare(titleSort.json.data.items[1].title) <= 0);

      assert.equal((await anon.request('/api/books?sort=DROP_TABLE')).status, 400);
      assert.equal((await anon.request('/api/books?category=Unknown')).status, 400);
      assert.equal((await anon.request('/api/books?page=0')).status, 400);
      assert.equal((await anon.request('/api/books?limit=500')).status, 400);
    });

    await t.test('CSRF enforcement, registration, role injection rejection, bcryptjs hashing, and anonymous 401', async () => {
      assert.equal((await anon.request('/api/orders')).status, 401);
      assert.equal((await anon.request('/api/saved')).status, 401);
      assert.equal((await anon.request('/api/admin/orders')).status, 401);
      assert.equal((await anon.request('/api/books', { method: 'POST', body: {} , includeCsrf: false })).status, 403);

      const regClient = new HttpClient(appInstance.baseUrl);
      const boot = await regClient.bootstrap();
      assert.equal(boot.json.data.user, null);
      assert.match(boot.headers.get('cache-control') || '', /no-store/);
      const guestCsrf = boot.json.data.csrfToken;

      // Missing CSRF token fails on registration
      const noCsrf = await regClient.request('/api/register', {
        method: 'POST',
        includeCsrf: false,
        body: { name: 'No CSRF', email: 'nocsrf@example.com', password: 'password123' },
      });
      assert.equal(noCsrf.status, 403);
      assert.equal(noCsrf.json.error.code, 'CSRF_INVALID');

      // Role injection rejected
      const roleInject = await regClient.request('/api/register', {
        method: 'POST',
        body: { name: 'Evil', email: 'evil@example.com', password: 'password123', role: 'admin' },
      });
      assert.equal(roleInject.status, 400);
      assert.ok(roleInject.json.error.fields.role);

      // Valid registration normalizes email and rotates CSRF token
      const reg = await regClient.request('/api/register', {
        method: 'POST',
        body: { name: '  New Reader  ', email: '  Reader.One@Example.COM ', password: 'strongpassword123' },
      });
      assert.equal(reg.status, 201);
      assert.equal(reg.json.data.user.email, 'reader.one@example.com');
      assert.equal(reg.json.data.user.role, 'customer');
      assert.equal(reg.json.data.user.password, undefined);
      assert.notEqual(reg.json.data.csrfToken, guestCsrf);

      // Verify password stored as bcryptjs hash
      const row = await appInstance.models.Customer.scope('withPassword').findByPk(reg.json.data.user.id);
      assert.ok(row.password.startsWith('$2'));
      assert.equal(await bcrypt.compare('strongpassword123', row.password), true);

      // Duplicate normalized email rejected
      const dupClient = new HttpClient(appInstance.baseUrl);
      await dupClient.bootstrap();
      const dup = await dupClient.request('/api/register', {
        method: 'POST',
        body: { name: 'Dup', email: 'READER.ONE@example.com', password: 'strongpassword123' },
      });
      assert.equal(dup.status, 409);

      // Logout destroys session and clears cookie
      const out = await regClient.request('/api/logout', { method: 'POST' });
      assert.equal(out.status, 200);
      assert.equal((await regClient.request('/api/orders')).status, 401);
    });

    await t.test('login, RBAC, session persistence across restart, and privacy isolation', async () => {
      const sLogin = await sara.login('sara@folio.demo', TEST_CUSTOMER_PASS);
      assert.equal(sLogin.status, 200);
      assert.equal(sLogin.json.data.user.email, 'sara@folio.demo');

      const aLogin = await ali.login('ali@folio.demo', TEST_CUSTOMER_PASS);
      assert.equal(aLogin.status, 200);

      const adLogin = await admin.login('admin@folio.demo', TEST_ADMIN_PASS);
      assert.equal(adLogin.status, 200);
      assert.equal(adLogin.json.data.user.role, 'admin');

      // Customer 403 on admin endpoints
      assert.equal((await sara.request('/api/admin/orders')).status, 403);
      assert.equal(
        (await sara.request('/api/books', {
          method: 'POST',
          body: { title: 'Forbidden', author: 'X', category: 'Fiction', price: 500, stock: 1 },
        })).status,
        403
      );

      // Saved book isolation
      assert.equal((await sara.request('/api/saved/1', { method: 'PUT' })).status, 200);
      assert.deepEqual((await sara.request('/api/saved')).json.data.bookIds, [1]);
      assert.deepEqual((await ali.request('/api/saved')).json.data.bookIds, []);

      // Forged customerId rejected
      const forged = await sara.request('/orders', {
        method: 'POST',
        body: { customerId: 2, bookId: 2, quantity: 1 },
      });
      assert.equal(forged.status, 403);
      assert.equal(forged.json.error.code, 'CUSTOMER_MISMATCH');

      // Order price/status overrides rejected
      const priceOverride = await sara.request('/api/orders', {
        method: 'POST',
        body: { bookId: 2, quantity: 1, price: 1 },
      });
      assert.equal(priceOverride.status, 400);

      // Order isolation
      const saraOrders = await sara.request('/api/orders');
      assert.equal(saraOrders.status, 200);
      assert.ok(saraOrders.json.data.items.every((o) => o.customerId === 1));
      assert.ok(!saraOrders.json.data.items.some((o) => o.customerId === 2));

      const aliOrders = await ali.request('/api/orders');
      assert.ok(aliOrders.json.data.items.every((o) => o.customerId === 2));

      // Admin sees all orders with minimal customer object and no password hash
      const allOrders = await admin.request('/api/admin/orders?limit=2');
      assert.equal(allOrders.status, 200);
      assert.equal(allOrders.json.data.total, 3);
      assert.equal(allOrders.json.data.items.length, 2);
      assert.ok(allOrders.json.data.items[0].customer.email);
      assert.equal(allOrders.json.data.items[0].customer.password, undefined);

      const adminFilter = await admin.request('/api/admin/orders?q=1001&status=Completed');
      assert.equal(adminFilter.json.data.total, 1);
      assert.equal(adminFilter.json.data.items[0].id, 1001);

      const adminWildcard = await admin.request('/api/admin/orders?q=%25');
      assert.equal(adminWildcard.json.data.total, 0);

      // Session survives complete server shutdown and restart
      await appInstance.stop();
      appInstance = await startServer(config, { logger: captureLogger });
      anon.baseUrl = appInstance.baseUrl;
      sara.baseUrl = appInstance.baseUrl;
      ali.baseUrl = appInstance.baseUrl;
      admin.baseUrl = appInstance.baseUrl;

      const resumed = await sara.request('/api/session');
      assert.equal(resumed.status, 200);
      assert.equal(resumed.json.data.user.email, 'sara@folio.demo');
      assert.deepEqual((await sara.request('/api/saved')).json.data.bookIds, [1]);
    });

    await t.test('login rate limit blocks the 6th attempt in 10 minutes with Retry-After', async () => {
      await appInstance.db.pgPool.query('DELETE FROM "rate_limits"');
      const rlClient = new HttpClient(appInstance.baseUrl);
      await rlClient.bootstrap();

      for (let i = 1; i <= 5; i += 1) {
        const attempt = await rlClient.login('sara@folio.demo', 'wrong-password');
        assert.equal(attempt.status, 401, `Attempt ${i} should return 401`);
        assert.equal(attempt.json.error.message, 'Email or password is incorrect.');
      }

      const sixth = await rlClient.login('sara@folio.demo', TEST_CUSTOMER_PASS);
      assert.equal(sixth.status, 429);
      assert.equal(sixth.json.error.code, 'RATE_LIMITED');
      assert.ok(Number(sixth.headers.get('retry-after')) >= 1);

      await appInstance.db.pgPool.query('DELETE FROM "rate_limits"');
    });

    await t.test('checkout integrity: concurrency, idempotency, price check, rollback, stale edit, receipt survival', async () => {
      // Create a test book with stock 1 via admin
      const created = await admin.request('/api/books', {
        method: 'POST',
        body: { title: 'Last Copy', author: 'Edge Tester', category: 'Fiction', price: 1000, stock: 1 },
      });
      assert.equal(created.status, 201);
      const bookId = created.json.data.id;
      const initialVersion = created.json.data.version;
      assert.equal(created.json.data.cover, '/covers/fallback.svg');

      // Two buyers race for the final copy simultaneously
      const [r1, r2] = await Promise.all([
        sara.request('/api/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': 'race-sara-key-0001' },
          body: { bookId, quantity: 1, expectedPrice: 1000 },
        }),
        ali.request('/api/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': 'race-ali-key-0001' },
          body: { bookId, quantity: 1, expectedPrice: 1000 },
        }),
      ]);
      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      assert.deepEqual(statuses, [201, 409]);
      const winner = r1.status === 201 ? r1 : r2;
      const winnerClient = r1.status === 201 ? sara : ali;
      const winnerKey = r1.status === 201 ? 'race-sara-key-0001' : 'race-ali-key-0001';
      const afterRace = await admin.request(`/api/books/${bookId}`);
      assert.equal(afterRace.json.data.stock, 0);

      // Duplicate keyed submission returns the original receipt
      const replay = await winnerClient.request('/api/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': winnerKey },
        body: { bookId, quantity: 1, expectedPrice: 1000 },
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.json.data.replayed, true);
      assert.equal(replay.json.data.order.id, winner.json.data.order.id);

      // Reusing key with different quantity fails with 409
      const reused = await winnerClient.request('/api/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': winnerKey },
        body: { bookId, quantity: 2 },
      });
      assert.equal(reused.status, 409);
      assert.equal(reused.json.error.code, 'IDEMPOTENCY_KEY_REUSED');

      // Stale admin edit (using pre-sale version) conflicts with 409
      const staleEdit = await admin.request(`/api/books/${bookId}`, {
        method: 'PUT',
        body: { title: 'Last Copy', author: 'Edge Tester', category: 'Fiction', price: 1200, stock: 5, version: initialVersion },
      });
      assert.equal(staleEdit.status, 409);
      assert.equal(staleEdit.json.error.code, 'BOOK_CONFLICT');

      // Fresh edit with current version succeeds and preserves omitted metadata
      const freshEdit = await admin.request(`/api/books/${bookId}`, {
        method: 'PUT',
        body: { price: 1200, stock: 2, version: afterRace.json.data.version },
      });
      assert.equal(freshEdit.status, 200);
      assert.equal(freshEdit.json.data.price, 1200);
      assert.equal(freshEdit.json.data.cover, '/covers/fallback.svg');
      assert.equal(freshEdit.json.data.title, 'Last Copy');

      // Expected price mismatch returns 409 PRICE_CHANGED
      const priceMismatch = await sara.request('/api/orders', {
        method: 'POST',
        body: { bookId, quantity: 1, expectedPrice: 1000 },
      });
      assert.equal(priceMismatch.status, 409);
      assert.equal(priceMismatch.json.error.code, 'PRICE_CHANGED');
      assert.equal(priceMismatch.json.error.details.currentPrice, 1200);

      // Concurrent duplicate keyed submissions create exactly one order
      const [dupA, dupB] = await Promise.all([
        sara.request('/api/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': 'same-key-concurrent-01' },
          body: { bookId, quantity: 1 },
        }),
        sara.request('/api/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': 'same-key-concurrent-01' },
          body: { bookId, quantity: 1 },
        }),
      ]);
      assert.equal(dupA.json.data.order.id, dupB.json.data.order.id);
      assert.equal((await admin.request(`/api/books/${bookId}`)).json.data.stock, 1);

      // Forced OrderItem failure rolls back BOTH order row and stock decrement
      const hookName = 'testForceItemFailure';
      const stockBeforeFail = (await admin.request(`/api/books/${bookId}`)).json.data.stock;
      const orderCountBeforeFail = await appInstance.models.Order.count();
      appInstance.models.OrderItem.addHook('beforeCreate', hookName, () => {
        throw new Error('Simulated item write failure');
      });
      try {
        const failedOrder = await sara.request('/api/orders', {
          method: 'POST',
          body: { bookId, quantity: 1 },
        });
        assert.equal(failedOrder.status, 500);
      } finally {
        appInstance.models.OrderItem.removeHook('beforeCreate', hookName);
      }
      assert.equal((await admin.request(`/api/books/${bookId}`)).json.data.stock, stockBeforeFail);
      assert.equal(await appInstance.models.Order.count(), orderCountBeforeFail);

      // Soft-delete book; receipt snapshot survives price change & deletion!
      const del = await admin.request(`/api/books/${bookId}`, { method: 'DELETE' });
      assert.equal(del.status, 200);
      assert.equal((await admin.request(`/api/books/${bookId}`)).status, 404);
      const winnerOrders = await winnerClient.request('/api/orders');
      const savedReceipt = winnerOrders.json.data.items.find((o) => o.id === winner.json.data.order.id);
      assert.equal(savedReceipt.items[0].title, 'Last Copy');
      assert.equal(savedReceipt.items[0].price, 1000); // original snapshot price, not 1200!
      assert.equal(savedReceipt.totalAmount, 1000);

      // Bad book inputs rejected
      assert.equal(
        (await admin.request('/api/books', {
          method: 'POST',
          body: { title: 'Bad', author: 'A', category: 'Fiction', price: 10.5, stock: 1 },
        })).status,
        400
      );
      assert.equal(
        (await admin.request('/api/books', {
          method: 'POST',
          body: { title: 'Bad', author: 'A', category: 'Fiction', price: 100, stock: -1 },
        })).status,
        400
      );
      assert.equal(
        (await admin.request('/api/books', {
          method: 'POST',
          body: { title: 'Bad', author: 'A', category: 'Fiction', price: 100, stock: 1, cover: '/../etc/passwd' },
        })).status,
        400
      );
    });

    await t.test('seed idempotency preserves changed stock, credentials, and real orders', async () => {
      const beforeBook = await appInstance.models.Book.findByPk(1);
      await beforeBook.update({ stock: 9 });
      const beforeOrders = await appInstance.models.Order.count();
      const beforeUser = await appInstance.models.Customer.scope('withPassword').findByPk(1);

      await seedDevelopmentData({
        sequelize: appInstance.db.sequelize,
        models: appInstance.models,
        bcryptRounds: 10,
        env: { DEV_CUSTOMER_PASSWORD: 'DifferentPassword!99', DEV_ADMIN_PASSWORD: 'DifferentPassword!99' },
        log: null,
      });

      const afterBook = await appInstance.models.Book.findByPk(1);
      assert.equal(afterBook.stock, 9);
      assert.equal(await appInstance.models.Order.count(), beforeOrders);
      const afterUser = await appInstance.models.Customer.scope('withPassword').findByPk(1);
      assert.equal(afterUser.password, beforeUser.password);
    });

    await t.test('readiness probe returns 503 when database is unavailable', async () => {
      const badConfig = getTestConfig({
        TEST_DATABASE_URL: 'postgres://folio:bad@127.0.0.1:1/folio_test',
      });
      const badApp = await startServer(badConfig, { logger: captureLogger });
      try {
        const res = await fetch(`${badApp.baseUrl}/api/ready`);
        assert.equal(res.status, 503);
      } finally {
        await badApp.stop();
      }
    });

    await t.test('production cookie Secure flag honored behind trusted proxy', async () => {
      const prodConfig = getTestConfig({
        NODE_ENV: 'production',
        DATABASE_URL: process.env.TEST_DATABASE_URL || config.databaseUrl,
        COOKIE_SECURE: 'true',
        TRUST_PROXY: '1',
        SERVE_STATIC: 'true',
        CLIENT_ORIGIN: 'https://folio.example',
      });
      const prodApp = await startServer(prodConfig, { logger: captureLogger });
      try {
        const res = await fetch(`${prodApp.baseUrl}/api/session`, {
          headers: { 'X-Forwarded-Proto': 'https', Accept: 'application/json' },
        });
        assert.equal(res.status, 200);
        const cookie = res.headers.get('set-cookie') || '';
        assert.match(cookie, /HttpOnly/i);
        assert.match(cookie, /SameSite=Lax/i);
        assert.match(cookie, /Secure/i);

        // Content negotiation on shared Express/SPA routes
        const rootHtml = await fetch(`${prodApp.baseUrl}/`, { headers: { Accept: 'text/html,application/xhtml+xml' } });
        assert.equal(rootHtml.status, 200);
        assert.match(rootHtml.headers.get('content-type') || '', /text\/html/);

        const rootJson = await fetch(`${prodApp.baseUrl}/`, { headers: { Accept: 'application/json' } });
        assert.equal(rootJson.status, 200);
        assert.match(rootJson.headers.get('content-type') || '', /application\/json/);

        const rootAny = await fetch(`${prodApp.baseUrl}/`, { headers: { Accept: '*/*' } });
        assert.equal(rootAny.status, 200);
        assert.match(rootAny.headers.get('content-type') || '', /application\/json/);

        const booksHtml = await fetch(`${prodApp.baseUrl}/books`, { headers: { Accept: 'text/html' } });
        assert.equal(booksHtml.status, 200);
        assert.match(booksHtml.headers.get('content-type') || '', /text\/html/);

        const booksAny = await fetch(`${prodApp.baseUrl}/books`, { headers: { Accept: '*/*' } });
        assert.equal(booksAny.status, 200);
        assert.match(booksAny.headers.get('content-type') || '', /application\/json/);

        const detailHtml = await fetch(`${prodApp.baseUrl}/books/1`, { headers: { Accept: 'text/html' } });
        assert.equal(detailHtml.status, 200);
        assert.match(detailHtml.headers.get('content-type') || '', /text\/html/);

        const detailJson = await fetch(`${prodApp.baseUrl}/books/1`, { headers: { Accept: 'application/json' } });
        assert.equal(detailJson.status, 200);
        assert.match(detailJson.headers.get('content-type') || '', /application\/json/);

        // Deep links return HTML SPA; missing assets return 404; unknown API returns JSON 404
        const deepOrders = await fetch(`${prodApp.baseUrl}/orders`, { headers: { Accept: 'text/html' } });
        assert.equal(deepOrders.status, 200);
        assert.match(deepOrders.headers.get('content-type') || '', /text\/html/);

        const deepAdmin = await fetch(`${prodApp.baseUrl}/admin/books`, { headers: { Accept: 'text/html' } });
        assert.equal(deepAdmin.status, 200);
        assert.match(deepAdmin.headers.get('content-type') || '', /text\/html/);

        const missingAsset = await fetch(`${prodApp.baseUrl}/assets/does-not-exist.js`, { headers: { Accept: '*/*' } });
        assert.equal(missingAsset.status, 404);
        assert.match(missingAsset.headers.get('content-type') || '', /application\/json/);

        const coverSvg = await fetch(`${prodApp.baseUrl}/covers/1.svg`);
        assert.equal(coverSvg.status, 200);
        assert.match(coverSvg.headers.get('content-type') || '', /image\/svg\+xml/);

        const unknownSpa = await fetch(`${prodApp.baseUrl}/no-such-page`, { headers: { Accept: 'text/html' } });
        assert.equal(unknownSpa.status, 404);
        assert.match(unknownSpa.headers.get('content-type') || '', /text\/html/);

        const unknownApi = await fetch(`${prodApp.baseUrl}/api/nope`, { headers: { Accept: 'text/html' } });
        assert.equal(unknownApi.status, 404);
        assert.match(unknownApi.headers.get('content-type') || '', /application\/json/);

        // POST /orders handled before SPA routing (returns 403 CSRF JSON, never HTML)
        const postOrders = await fetch(`${prodApp.baseUrl}/orders`, {
          method: 'POST',
          headers: { Accept: 'text/html', 'Content-Type': 'application/json' },
          body: JSON.stringify({ bookId: 1, quantity: 1 }),
        });
        assert.equal(postOrders.status, 403);
        assert.match(postOrders.headers.get('content-type') || '', /application\/json/);
      } finally {
        await prodApp.stop();
      }
    });

    await t.test('request logger records HTTP method and redacted URL', async () => {
      const prevEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      try {
        await anon.request('/search?category=Programming&token=supersecret');
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
      assert.ok(logs.some((line) => line.includes('GET /search?category=Programming&token=%5BREDACTED%5D')));
      assert.ok(!logs.some((line) => line.includes('supersecret')));
    });
  } finally {
    await appInstance.stop();
  }
});
