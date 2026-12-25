import { CATEGORIES } from '../db/catalogData.js';
import { AppError } from '../middleware/errorHandler.js';

const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.toLowerCase(), c]));
const ALLOWED_SORTS = new Set(['popular', 'price-asc', 'price-desc', 'title']);
const ALLOWED_AVAILABILITY = new Set(['in-stock', 'out-of-stock']);
const ALLOWED_ORDER_STATUS = new Set(['Processing', 'Completed']);
const COVER_PATH_RE = /^\/covers\/[a-zA-Z0-9._-]+\.(svg|png|jpe?g|webp)$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IDEMPOTENCY_KEY_RE = /^[a-zA-Z0-9._:-]{8,128}$/;
const INT_ID_RE = /^[1-9]\d*$/;
const MAX_INT4 = 2147483647;
const MAX_PRICE = 1000000;
const MAX_STOCK = 1000000;
const MAX_QUANTITY = 1000;

export function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function assertPlainObject(body) {
  if (!isPlainObject(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
}

export function assertAllowedKeys(body, allowedKeys, fieldMessages = {}) {
  const allowed = new Set(allowedKeys);
  const fields = {};
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) {
      fields[key] = fieldMessages[key] || 'This field is not allowed.';
    }
  }
  if (Object.keys(fields).length > 0) {
    throw new AppError(400, 'INVALID_FIELDS', 'One or more submitted fields are not allowed.', { fields });
  }
}

export function parsePositiveIntId(raw, label = 'ID') {
  const str = String(raw ?? '').trim();
  if (!INT_ID_RE.test(str)) {
    throw new AppError(400, 'INVALID_ID', `Enter a valid positive integer ${label}.`);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1 || num > MAX_INT4) {
    throw new AppError(400, 'INVALID_ID', `${label} is out of range.`);
  }
  return num;
}

function parseQueryPositiveInt(raw, fallback, max, name) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const str = String(raw).trim();
  if (!INT_ID_RE.test(str)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${name} must be a positive integer.`, {
      fields: { [name]: `${name} must be a positive integer.` },
    });
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1 || num > max) {
    throw new AppError(400, 'VALIDATION_ERROR', `${name} must be between 1 and ${max}.`, {
      fields: { [name]: `${name} must be between 1 and ${max}.` },
    });
  }
  return num;
}

export function validateCoverPath(raw) {
  if (raw === undefined || raw === null || raw === '') return '/covers/fallback.svg';
  if (typeof raw !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cover path must be a string.', {
      fields: { cover: 'Cover path must be a local /covers/ asset.' },
    });
  }
  const trimmed = raw.trim();
  if (trimmed.includes('..') || !COVER_PATH_RE.test(trimmed)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cover path must reference an approved local asset.', {
      fields: { cover: 'Use an approved /covers/ image path.' },
    });
  }
  return trimmed;
}

export function normalizeEmail(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export function validateRegisterPayload(body) {
  assertPlainObject(body);
  assertAllowedKeys(body, ['name', 'email', 'password'], {
    role: 'Role cannot be set during registration.',
  });

  const fields = {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) {
    fields.name = 'Enter your name (1 to 120 characters).';
  }

  const email = normalizeEmail(body.email);
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    fields.email = 'Enter a valid email address.';
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 8) {
    fields.password = 'Password must be at least 8 characters long.';
  } else if (Buffer.byteLength(password, 'utf8') > 72) {
    fields.password = 'Password must be 72 bytes or fewer.';
  }

  if (Object.keys(fields).length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check your registration details.', { fields });
  }

  return { name, email, password };
}

export function validateLoginPayload(body) {
  assertPlainObject(body);
  assertAllowedKeys(body, ['email', 'password']);

  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const fields = {};

  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    fields.email = 'Enter a valid email address.';
  }
  if (!password) {
    fields.password = 'Enter your password.';
  }

  if (Object.keys(fields).length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Enter your email and password.', { fields });
  }

  return { email, password };
}

export function validateBookListQuery(query = {}) {
  const rawTitle = query.title !== undefined ? query.title : query.q;
  const title = rawTitle !== undefined ? String(rawTitle).trim() : '';
  if (title.length > 160) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Search query is too long.', {
      fields: { title: 'Keep search queries under 160 characters.' },
    });
  }

  let category = '';
  if (query.category !== undefined && String(query.category).trim() !== '') {
    const canonical = CATEGORY_MAP.get(String(query.category).trim().toLowerCase());
    if (!canonical) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Unknown category filter.', {
        fields: { category: `Choose one of: ${CATEGORIES.join(', ')}.` },
      });
    }
    category = canonical;
  }

  let availability = '';
  if (query.availability !== undefined && String(query.availability).trim() !== '') {
    const norm = String(query.availability).trim().toLowerCase();
    if (!ALLOWED_AVAILABILITY.has(norm)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid availability filter.', {
        fields: { availability: 'Use in-stock or out-of-stock.' },
      });
    }
    availability = norm;
  }

  const sort = query.sort !== undefined && String(query.sort).trim() !== ''
    ? String(query.sort).trim().toLowerCase()
    : 'popular';
  if (!ALLOWED_SORTS.has(sort)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid sort option.', {
      fields: { sort: 'Use popular, price-asc, price-desc, or title.' },
    });
  }

  const page = parseQueryPositiveInt(query.page, 1, 10000, 'page');
  const limit = parseQueryPositiveInt(query.limit, 12, 100, 'limit');

  return { title, category, availability, sort, page, limit };
}

export function validateSearchCategoryQuery(query = {}) {
  const raw = query.category !== undefined ? String(query.category).trim() : '';
  if (!raw) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Category query parameter is required.', {
      fields: { category: `Provide one of: ${CATEGORIES.join(', ')}.` },
    });
  }
  const canonical = CATEGORY_MAP.get(raw.toLowerCase());
  if (!canonical) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Unknown category.', {
      fields: { category: `Choose one of: ${CATEGORIES.join(', ')}.` },
    });
  }
  return canonical;
}

export function validateBookPayload(body, { partial = false } = {}) {
  assertPlainObject(body);
  const allowedKeys = partial
    ? ['title', 'author', 'category', 'price', 'stock', 'synopsis', 'cover', 'popularity', 'version', 'expectedUpdatedAt']
    : ['title', 'author', 'category', 'price', 'stock', 'synopsis', 'cover', 'popularity'];
  assertAllowedKeys(body, allowedKeys);

  const fields = {};
  const data = {};

  if (!partial || body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 200) {
      fields.title = 'Title is required (1 to 200 characters).';
    } else {
      data.title = title;
    }
  }

  if (!partial || body.author !== undefined) {
    const author = typeof body.author === 'string' ? body.author.trim() : '';
    if (!author || author.length > 160) {
      fields.author = 'Author is required (1 to 160 characters).';
    } else {
      data.author = author;
    }
  }

  if (!partial || body.category !== undefined) {
    const rawCat = typeof body.category === 'string' ? body.category.trim() : '';
    const canonical = CATEGORY_MAP.get(rawCat.toLowerCase());
    if (!canonical) {
      fields.category = `Select a valid category (${CATEGORIES.join(', ')}).`;
    } else {
      data.category = canonical;
    }
  }

  if (!partial || body.price !== undefined) {
    if (typeof body.price !== 'number' || !Number.isFinite(body.price) || !Number.isInteger(body.price) || body.price < 1 || body.price > MAX_PRICE) {
      fields.price = `Price must be a whole number in PKR between 1 and ${MAX_PRICE.toLocaleString('en-PK')}.`;
    } else {
      data.price = body.price;
    }
  }

  if (!partial || body.stock !== undefined) {
    if (typeof body.stock !== 'number' || !Number.isFinite(body.stock) || !Number.isInteger(body.stock) || body.stock < 0 || body.stock > MAX_STOCK) {
      fields.stock = `Stock must be a whole number between 0 and ${MAX_STOCK.toLocaleString('en-PK')}.`;
    } else {
      data.stock = body.stock;
    }
  }

  if (body.synopsis !== undefined) {
    if (typeof body.synopsis !== 'string') {
      fields.synopsis = 'Synopsis must be text.';
    } else {
      const synopsis = body.synopsis.trim();
      if (synopsis.length > 2000) {
        fields.synopsis = 'Synopsis must be 2,000 characters or fewer.';
      } else {
        data.synopsis = synopsis || 'A new discovery, handpicked for your next chapter.';
      }
    }
  }

  if (body.cover !== undefined) {
    try {
      data.cover = validateCoverPath(body.cover);
    } catch (err) {
      fields.cover = err.fields?.cover || err.message;
    }
  }

  if (body.popularity !== undefined) {
    if (typeof body.popularity !== 'number' || !Number.isInteger(body.popularity) || body.popularity < 0 || body.popularity > 10000) {
      fields.popularity = 'Popularity must be a whole number between 0 and 10,000.';
    } else {
      data.popularity = body.popularity;
    }
  }

  let version;
  let expectedUpdatedAt;
  if (partial) {
    if (body.version !== undefined) {
      if (typeof body.version !== 'number' || !Number.isInteger(body.version) || body.version < 1) {
        fields.version = 'Version must be a positive integer.';
      } else {
        version = body.version;
      }
    }
    if (body.expectedUpdatedAt !== undefined) {
      const d = typeof body.expectedUpdatedAt === 'string' ? new Date(body.expectedUpdatedAt) : null;
      if (!d || Number.isNaN(d.getTime())) {
        fields.expectedUpdatedAt = 'Invalid updated timestamp.';
      } else {
        expectedUpdatedAt = d;
      }
    }
  }

  if (Object.keys(fields).length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please review the book details.', { fields });
  }

  if (partial && Object.keys(data).length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Provide at least one editable book field.');
  }

  return { data, version, expectedUpdatedAt };
}

export function validatePlaceOrderPayload(body, idempotencyKeyHeader) {
  assertPlainObject(body);
  assertAllowedKeys(body, ['customerId', 'bookId', 'quantity', 'expectedPrice'], {
    price: 'Order price is calculated by the server.',
    totalAmount: 'Order total is calculated by the server.',
    status: 'Order status is controlled by the server.',
  });

  const fields = {};

  let customerId;
  if (body.customerId !== undefined) {
    if (typeof body.customerId !== 'number' || !Number.isInteger(body.customerId) || body.customerId < 1 || body.customerId > MAX_INT4) {
      fields.customerId = 'customerId must be a positive integer.';
    } else {
      customerId = body.customerId;
    }
  }

  let bookId;
  if (typeof body.bookId !== 'number' || !Number.isInteger(body.bookId) || body.bookId < 1 || body.bookId > MAX_INT4) {
    fields.bookId = 'bookId must be a positive integer.';
  } else {
    bookId = body.bookId;
  }

  let quantity;
  if (typeof body.quantity !== 'number' || !Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > MAX_QUANTITY) {
    fields.quantity = `Quantity must be a whole number between 1 and ${MAX_QUANTITY}.`;
  } else {
    quantity = body.quantity;
  }

  let expectedPrice;
  if (body.expectedPrice !== undefined) {
    if (typeof body.expectedPrice !== 'number' || !Number.isInteger(body.expectedPrice) || body.expectedPrice < 1 || body.expectedPrice > MAX_PRICE) {
      fields.expectedPrice = 'expectedPrice must be a positive whole number.';
    } else {
      expectedPrice = body.expectedPrice;
    }
  }

  let idempotencyKey = null;
  if (idempotencyKeyHeader !== undefined && String(idempotencyKeyHeader).trim() !== '') {
    const trimmed = String(idempotencyKeyHeader).trim();
    if (!IDEMPOTENCY_KEY_RE.test(trimmed)) {
      fields.idempotencyKey = 'Idempotency-Key must be 8-128 alphanumeric, dot, colon, dash, or underscore characters.';
    } else {
      idempotencyKey = trimmed;
    }
  }

  if (Object.keys(fields).length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check your order details.', { fields });
  }

  return { customerId, bookId, quantity, expectedPrice, idempotencyKey };
}

export function validateOrderListQuery(query = {}, { admin = false } = {}) {
  const page = parseQueryPositiveInt(query.page, 1, 10000, 'page');
  const limit = parseQueryPositiveInt(query.limit, 10, 100, 'limit');

  if (!admin) {
    return { page, limit, q: '', status: '' };
  }

  const q = query.q !== undefined ? String(query.q).trim() : '';
  if (q.length > 160) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Search query is too long.');
  }

  let status = '';
  if (query.status !== undefined && String(query.status).trim() !== '') {
    const raw = String(query.status).trim();
    const matched = Array.from(ALLOWED_ORDER_STATUS).find((s) => s.toLowerCase() === raw.toLowerCase());
    if (!matched) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid order status filter.', {
        fields: { status: 'Choose Processing or Completed.' },
      });
    }
    status = matched;
  }

  return { page, limit, q, status };
}

