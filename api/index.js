import { loadConfig } from '../server/config/env.js';
import { createApp } from '../server/app.js';

let cachedApp = null;

function buildOrigins() {
  const origins = [];
  if (process.env.CLIENT_ORIGIN) {
    origins.push(
      ...process.env.CLIENT_ORIGIN.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`);
  }
  if (process.env.VERCEL_URL) {
    origins.push(`https://${process.env.VERCEL_URL.trim()}`);
  }
  return Array.from(new Set(origins)).join(',');
}

function getApp() {
  if (cachedApp) return cachedApp;

  const isVercelProd = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const requiresSsl =
    process.env.DB_SSL !== undefined
      ? process.env.DB_SSL
      : dbUrl && /sslmode=require|neon\.tech|supabase|prisma\.io/i.test(dbUrl)
        ? 'true'
        : 'false';

  const config = loadConfig({
    ...process.env,
    NODE_ENV: isVercelProd ? 'production' : process.env.NODE_ENV || 'development',
    DATABASE_URL: dbUrl,
    DB_SSL: requiresSsl,
    DB_POOL_MAX: process.env.DB_POOL_MAX || '5',
    SERVE_STATIC: 'false',
    TRUST_PROXY: process.env.TRUST_PROXY || '1',
    COOKIE_SECURE: process.env.COOKIE_SECURE || (isVercelProd ? 'true' : 'false'),
    CLIENT_ORIGIN: buildOrigins(),
  });

  const { app } = createApp(config);
  cachedApp = app;
  return cachedApp;
}

export default function handler(req, res) {
  try {
    const app = getApp();
    return app(req, res);
  } catch (err) {
    console.error('[vercel:startup]', err?.message || err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        success: false,
        error: {
          code: 'CONFIG_ERROR',
          message: 'Server configuration error.',
        },
      })
    );
  }
}
