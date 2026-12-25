import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  clearGuestSaved,
  getCsrfToken,
  readGuestSaved,
  service,
  setCsrfToken,
  validateBook,
  writeGuestSaved,
} from './service.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('validateBook enforces required fields, positive whole-rupee prices, and nonnegative stock', () => {
  assert.doesNotThrow(() =>
    validateBook({ title: 'Valid Book', author: 'A. Author', category: 'Fiction', price: 1495, stock: 0 })
  );
  assert.throws(() => validateBook({ title: ' ', author: 'A', category: 'Fiction', price: 100, stock: 0 }));
  assert.throws(() => validateBook({ title: 'X', author: 'A', category: 'Fiction', price: Infinity, stock: 0 }));
  assert.throws(() => validateBook({ title: 'X', author: 'A', category: 'Fiction', price: 12.5, stock: 0 }));
  assert.throws(() => validateBook({ title: 'X', author: 'A', category: 'Fiction', price: 100, stock: -1 }));
  assert.throws(() => validateBook({ title: 'X', author: 'A', category: 'Fiction', price: 100, stock: 1.2 }));
});

test('guest saved storage sanitizes entries and ignores legacy mock store', () => {
  const orig = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    globalThis.localStorage.setItem('folio.mock.v1', JSON.stringify({ session: { role: 'admin' }, saved: [99] }));
    assert.deepEqual(readGuestSaved(), []);

    writeGuestSaved([1, 2, 2, -5, 'bad', 0, 3.5, 19]);
    assert.deepEqual(readGuestSaved(), [1, 2, 19]);

    clearGuestSaved();
    assert.deepEqual(readGuestSaved(), []);
  } finally {
    globalThis.localStorage = orig;
  }
});

test('HTTP client attaches credentials, CSRF token, idempotency key, and maps server errors', async () => {
  const origFetch = globalThis.fetch;
  const calls = [];

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (url === '/api/session') {
      return new Response(JSON.stringify({ success: true, data: { user: { id: 1, name: 'Sara', role: 'customer' }, csrfToken: 'tok_123' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url === '/api/orders') {
      return new Response(JSON.stringify({
        success: false,
        error: { code: 'INSUFFICIENT_STOCK', message: 'Only 1 copy is left.', details: { availableStock: 1 } },
        requestId: 'req_abc',
      }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ success: true, data: { items: [], total: 0, page: 1, limit: 12 } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    setCsrfToken(null);
    const boot = await service.session();
    assert.equal(boot.user.name, 'Sara');
    assert.equal(getCsrfToken(), 'tok_123');

    await service.books({ title: 'Sagan', category: 'Science', page: 2, limit: 12 });
    assert.equal(calls.at(-1).url, '/api/books?title=Sagan&category=Science&sort=popular&page=2&limit=12');
    assert.equal(calls.at(-1).init.credentials, 'include');
    assert.equal(calls.at(-1).init.headers['X-CSRF-Token'], undefined);

    await assert.rejects(
      () => service.placeOrder({ customerId: 1, bookId: 1, quantity: 3, expectedPrice: 1495, idempotencyKey: 'idem-key-12345' }),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 409);
        assert.equal(err.code, 'INSUFFICIENT_STOCK');
        assert.equal(err.details.availableStock, 1);
        assert.equal(err.requestId, 'req_abc');
        return true;
      }
    );

    const orderCall = calls.at(-1);
    assert.equal(orderCall.init.method, 'POST');
    assert.equal(orderCall.init.credentials, 'include');
    assert.equal(orderCall.init.headers['X-CSRF-Token'], 'tok_123');
    assert.equal(orderCall.init.headers['Idempotency-Key'], 'idem-key-12345');
  } finally {
    globalThis.fetch = origFetch;
    setCsrfToken(null);
  }
});
