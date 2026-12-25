import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const VALID_ENVS = new Set(['development', 'test', 'production']);

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  throw new Error(`Invalid boolean configuration value: "${value}".`);
}

function parseIntInRange(value, fallback, min, max, name) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
}

function parseTrustProxy(value) {
  if (value === undefined || value === null || value === '' || value === 'false') {
    return false;
  }
  if (value === 'true') return true;
  if (/^\d+$/.test(String(value).trim())) return Number(value);
  return String(value).trim();
}

function parseOrigins(raw, nodeEnv) {
  const value = raw?.trim();
  if (!value) {
    if (nodeEnv === 'production') return [];
    return ['http://localhost:5173'];
  }
  const origins = value.split(',').map((s) => s.trim()).filter(Boolean);
  for (const origin of origins) {
    if (origin === '*') {
      throw new Error('CLIENT_ORIGIN must not contain wildcard "*".');
    }
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid CLIENT_ORIGIN URL: "${origin}".`);
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`CLIENT_ORIGIN must use http or https: "${origin}".`);
    }
    if (nodeEnv === 'production' && parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      throw new Error(`Production CLIENT_ORIGIN must use https: "${origin}".`);
    }
    if (parsed.origin !== origin) {
      throw new Error(`CLIENT_ORIGIN must be an origin without a path or trailing slash: "${origin}".`);
    }
  }
  return origins;
}

function validateDatabaseUrl(url, name) {
  if (!url || !String(url).trim()) {
    throw new Error(`Missing required environment variable ${name}.`);
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL connection URL.`);
  }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error(`${name} must use the postgres:// or postgresql:// protocol.`);
  }
  return String(url).trim();
}

export function loadConfig(env = process.env) {
  const nodeEnv = (env.NODE_ENV || 'development').trim();
  if (!VALID_ENVS.has(nodeEnv)) {
    throw new Error(`NODE_ENV must be one of development, test, production (received "${nodeEnv}").`);
  }

  const isProd = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';
  const port = parseIntInRange(env.PORT, 3000, 1, 65535, 'PORT');
  const databaseUrl = validateDatabaseUrl(
    isTest && env.TEST_DATABASE_URL ? env.TEST_DATABASE_URL : env.DATABASE_URL,
    isTest && env.TEST_DATABASE_URL ? 'TEST_DATABASE_URL' : 'DATABASE_URL'
  );

  const sessionSecret = env.SESSION_SECRET ? String(env.SESSION_SECRET) : '';
  const minSecretLength = isProd ? 32 : 16;
  if (sessionSecret.length < minSecretLength) {
    throw new Error(`SESSION_SECRET is required and must be at least ${minSecretLength} characters long.`);
  }
  if (isProd && /replace_with|change_me|example/i.test(sessionSecret)) {
    throw new Error('SESSION_SECRET must not use a placeholder value in production.');
  }

  const cookieSecure = parseBoolean(env.COOKIE_SECURE, isProd);
  const dbSsl = parseBoolean(env.DB_SSL, false);
  const dbSslRejectUnauthorized = parseBoolean(env.DB_SSL_REJECT_UNAUTHORIZED, true);
  const dbPoolMax = parseIntInRange(env.DB_POOL_MAX, 10, 2, 100, 'DB_POOL_MAX');
  const sessionMaxAgeMs = parseIntInRange(
    env.SESSION_MAX_AGE_MS,
    7 * 24 * 60 * 60 * 1000,
    60 * 1000,
    30 * 24 * 60 * 60 * 1000,
    'SESSION_MAX_AGE_MS'
  );
  const bcryptRounds = parseIntInRange(env.BCRYPT_ROUNDS, isProd ? 12 : 10, 10, 15, 'BCRYPT_ROUNDS');
  const serveStatic = parseBoolean(env.SERVE_STATIC, isProd);
  const trustProxy = parseTrustProxy(env.TRUST_PROXY);
  const clientOrigins = parseOrigins(env.CLIENT_ORIGIN, nodeEnv);

  return Object.freeze({
    nodeEnv,
    isProd,
    isTest,
    port,
    databaseUrl,
    dbSsl,
    dbSslRejectUnauthorized,
    dbPoolMax,
    sessionSecret,
    sessionMaxAgeMs,
    cookieSecure,
    cookieName: 'folio.sid',
    trustProxy,
    clientOrigins,
    bcryptRounds,
    serveStatic,
    loginRateLimitWindowMs: 10 * 60 * 1000,
    loginRateLimitMax: 5,
  });
}

export function getDatabaseName(databaseUrl) {
  const parsed = new URL(databaseUrl);
  return decodeURIComponent(parsed.pathname.replace(/^\//, ''));
}

