export const categories = ['Fiction', 'Programming', 'Science', 'History', 'Business'];

export const apiPaths = {
  session: '/api/session',
  register: '/api/register',
  login: '/api/login',
  logout: '/api/logout',
  books: '/api/books',
  saved: '/api/saved',
  orders: '/api/orders',
  adminOrders: '/api/admin/orders',
};

const API_BASE = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const GUEST_SAVED_KEY = 'folio.guestSaved.v1';

let csrfToken = null;
let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

export function setCsrfToken(token) {
  csrfToken = typeof token === 'string' && token ? token : null;
}

export function getCsrfToken() {
  return csrfToken;
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', fields = null, details = null, requestId = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
    this.requestId = requestId;
  }
}

export function validateBook(b) {
  if (!b?.title?.trim() || !b?.author?.trim() || !b?.category?.trim()) {
    throw new Error('Title, author and category are required.');
  }
  const price = Number(b.price);
  if (!Number.isFinite(price) || !Number.isInteger(price) || price < 1 || price > 1000000) {
    throw new Error('Enter a positive whole-rupee price.');
  }
  const stock = Number(b.stock);
  if (!Number.isFinite(stock) || !Number.isInteger(stock) || stock < 0 || stock > 1000000) {
    throw new Error('Stock must be a nonnegative whole number.');
  }
}

export function readGuestSaved() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed.filter((id) => Number.isInteger(id) && id > 0)
      )
    );
  } catch {
    return [];
  }
}

export function writeGuestSaved(ids) {
  if (typeof localStorage === 'undefined') return;
  const clean = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  if (clean.length === 0) {
    localStorage.removeItem(GUEST_SAVED_KEY);
  } else {
    localStorage.setItem(GUEST_SAVED_KEY, JSON.stringify(clean));
  }
}

export function clearGuestSaved() {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(GUEST_SAVED_KEY);
}

function buildUrl(path, query) {
  const fullPath = `${API_BASE}${path}`;
  if (!query) return fullPath;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') {
      params.set(k, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `${fullPath}?${qs}` : fullPath;
}

async function request(path, { method = 'GET', query, body, headers = {}, signal, skipAuthEvent = false } = {}) {
  const upper = method.toUpperCase();
  const reqHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (!SAFE_METHODS.has(upper) && csrfToken) {
    reqHeaders['X-CSRF-Token'] = csrfToken;
  }

  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method: upper,
      credentials: 'include',
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Unable to reach the bookstore server. Please check your connection and try again.', {
      code: 'NETWORK_ERROR',
    });
  }

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok || (payload && payload.success === false)) {
    const errInfo = payload?.error || {};
    const message =
      errInfo.message ||
      (response.status === 401
        ? 'Please sign in to continue.'
        : response.status === 403
          ? 'You do not have permission to perform this action.'
          : response.status === 404
            ? 'The requested resource was not found.'
            : response.status === 429
              ? 'Too many attempts. Please wait and try again.'
              : 'Something went wrong. Please try again.');

    const apiError = new ApiError(message, {
      status: response.status,
      code: errInfo.code || `HTTP_${response.status}`,
      fields: errInfo.fields || null,
      details: errInfo.details || null,
      requestId: payload?.requestId || response.headers.get('x-request-id') || null,
    });

    if (response.status === 401 && !skipAuthEvent && unauthorizedHandler) {
      unauthorizedHandler(apiError);
    }

    throw apiError;
  }

  return payload?.data;
}

async function ensureBootstrap() {
  if (!csrfToken) {
    await service.session();
  }
}

export const service = {
  async session({ signal } = {}) {
    const data = await request(apiPaths.session, { signal, skipAuthEvent: true });
    setCsrfToken(data?.csrfToken);
    return {
      user: data?.user || null,
      csrfToken: data?.csrfToken || null,
    };
  },

  async register({ name, email, password }) {
    await ensureBootstrap();
    const data = await request(apiPaths.register, {
      method: 'POST',
      body: {
        name: String(name || '').trim(),
        email: String(email || '').trim().toLowerCase(),
        password: String(password || ''),
      },
      skipAuthEvent: true,
    });
    setCsrfToken(data?.csrfToken);
    return { user: data.user, csrfToken: data.csrfToken };
  },

  async login(email, password) {
    await ensureBootstrap();
    const data = await request(apiPaths.login, {
      method: 'POST',
      body: {
        email: String(email || '').trim().toLowerCase(),
        password: String(password || ''),
      },
      skipAuthEvent: true,
    });
    setCsrfToken(data?.csrfToken);
    return { user: data.user, csrfToken: data.csrfToken };
  },

  async logout() {
    await ensureBootstrap();
    await request(apiPaths.logout, { method: 'POST', skipAuthEvent: true });
    setCsrfToken(null);
    return service.session();
  },

  async books({ title = '', category = '', availability = '', sort = 'popular', page = 1, limit = 12 } = {}, { signal } = {}) {
    const data = await request(apiPaths.books, {
      query: { title, category, availability, sort, page, limit },
      signal,
    });
    return {
      items: data.items || [],
      total: Number(data.total ?? 0),
      page: Number(data.page ?? page),
      limit: Number(data.limit ?? limit),
    };
  },

  async allBooks({ signal } = {}) {
    const items = [];
    const limit = 100;
    let page = 1;
    let total = Infinity;

    while (items.length < total && page <= 50) {
      const result = await service.books({ page, limit, sort: 'popular' }, { signal });
      items.push(...result.items);
      total = result.total;
      if (result.items.length < limit) break;
      page += 1;
    }

    return items;
  },

  async book(id, { signal } = {}) {
    return request(`${apiPaths.books}/${encodeURIComponent(String(id))}`, { signal });
  },

  async createBook(book) {
    validateBook(book);
    await ensureBootstrap();
    const payload = {
      title: book.title.trim(),
      author: book.author.trim(),
      category: book.category.trim(),
      price: Number(book.price),
      stock: Number(book.stock),
      synopsis: typeof book.synopsis === 'string' ? book.synopsis.trim() : undefined,
    };
    return request(apiPaths.books, { method: 'POST', body: payload });
  },

  async updateBook(id, book) {
    validateBook(book);
    await ensureBootstrap();
    const payload = {
      title: book.title.trim(),
      author: book.author.trim(),
      category: book.category.trim(),
      price: Number(book.price),
      stock: Number(book.stock),
      synopsis: typeof book.synopsis === 'string' ? book.synopsis.trim() : undefined,
      version: Number.isInteger(Number(book.version)) ? Number(book.version) : undefined,
    };
    return request(`${apiPaths.books}/${encodeURIComponent(String(id))}`, {
      method: 'PUT',
      body: payload,
    });
  },

  async removeBook(id, { version } = {}) {
    await ensureBootstrap();
    return request(`${apiPaths.books}/${encodeURIComponent(String(id))}`, {
      method: 'DELETE',
      query: version ? { version } : undefined,
    });
  },

  async saved({ signal } = {}) {
    const data = await request(apiPaths.saved, { signal });
    return data?.bookIds || [];
  },

  async saveBook(bookId) {
    await ensureBootstrap();
    const data = await request(`${apiPaths.saved}/${encodeURIComponent(String(bookId))}`, {
      method: 'PUT',
    });
    return data?.bookIds || [];
  },

  async unsaveBook(bookId) {
    await ensureBootstrap();
    const data = await request(`${apiPaths.saved}/${encodeURIComponent(String(bookId))}`, {
      method: 'DELETE',
    });
    return data?.bookIds || [];
  },

  async placeOrder({ customerId, bookId, quantity, expectedPrice, idempotencyKey }) {
    await ensureBootstrap();
    const headers = {};
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    const body = { bookId: Number(bookId), quantity: Number(quantity) };
    if (customerId !== undefined) body.customerId = Number(customerId);
    if (expectedPrice !== undefined) body.expectedPrice = Number(expectedPrice);

    return request(apiPaths.orders, {
      method: 'POST',
      body,
      headers,
    });
  },

  async orders({ page = 1, limit = 10 } = {}, { signal } = {}) {
    const data = await request(apiPaths.orders, {
      query: { page, limit },
      signal,
    });
    return {
      items: data.items || [],
      total: Number(data.total ?? 0),
      page: Number(data.page ?? page),
      limit: Number(data.limit ?? limit),
    };
  },

  async adminOrders({ q = '', status = '', page = 1, limit = 10 } = {}, { signal } = {}) {
    const data = await request(apiPaths.adminOrders, {
      query: { q, status, page, limit },
      signal,
    });
    return {
      items: data.items || [],
      total: Number(data.total ?? 0),
      page: Number(data.page ?? page),
      limit: Number(data.limit ?? limit),
    };
  },
};
