import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { createDatabase } from './db/sequelize.js';
import { initModels } from './models/index.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createLoginRateLimiter } from './middleware/rateLimiter.js';
import { buildCors, buildHelmet } from './middleware/security.js';
import { AppError, errorHandler, requestLogger } from './middleware/errorHandler.js';
import { createAuthService } from './services/authService.js';
import { createBookService } from './services/bookService.js';
import { createSavedService } from './services/savedService.js';
import { createOrderService } from './services/orderService.js';
import { createHealthController } from './controllers/healthController.js';
import { createAuthController } from './controllers/authController.js';
import { createBookController } from './controllers/bookController.js';
import { createSavedController } from './controllers/savedController.js';
import { createOrderController } from './controllers/orderController.js';
import { createApiRouter } from './routes/apiRoutes.js';
import { createLabRouter, prefersHtml } from './routes/labRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDistDir = path.resolve(__dirname, '..', 'dist');

const KNOWN_SPA_PATHS = new Set([
  '/',
  '/books',
  '/saved',
  '/login',
  '/register',
  '/orders',
  '/admin/books',
  '/admin/orders',
]);

function looksLikeAssetPath(pathname) {
  if (pathname.startsWith('/assets/') || pathname.startsWith('/covers/')) return true;
  return /\.[a-zA-Z0-9]{1,10}$/.test(pathname);
}

export function createApp(config, { distDir = defaultDistDir, logger = console, db: injectedDb } = {}) {
  const db = injectedDb || createDatabase(config);
  const { sequelize, pgPool } = db;
  const models = initModels(sequelize);

  const PgSessionStore = connectPgSimple(session);
  const sessionStore = new PgSessionStore({
    pool: pgPool,
    tableName: 'sessions',
    createTableIfMissing: false,
    pruneSessionInterval: config.isTest || Boolean(process.env.VERCEL) ? false : 60 * 15,
    errorLog: (err) => logger.error('[session:store]', err?.message || err),
  });

  const authMiddleware = createAuthMiddleware({ Customer: models.Customer });
  const { limiter: loginRateLimiter, store: rateLimitStore } = createLoginRateLimiter(pgPool, config);

  const authService = createAuthService({
    Customer: models.Customer,
    bcryptRounds: config.bcryptRounds,
  });
  const bookService = createBookService({ sequelize, Book: models.Book });
  const savedService = createSavedService({ SavedBook: models.SavedBook, Book: models.Book });
  const orderService = createOrderService({
    sequelize,
    Order: models.Order,
    OrderItem: models.OrderItem,
    Book: models.Book,
    Customer: models.Customer,
  });

  const healthController = createHealthController({ sequelize, pgPool });
  const authController = createAuthController({
    authService,
    loadCurrentUser: authMiddleware.loadCurrentUser,
    config,
  });
  const bookController = createBookController({ bookService });
  const savedController = createSavedController({ savedService });
  const orderController = createOrderController({ orderService });

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy !== false) {
    app.set('trust proxy', config.trustProxy);
  }

  app.use(requestLogger({ logger }));
  app.use(buildHelmet(config));
  app.use(buildCors(config));
  app.use(express.json({ limit: '64kb', strict: true }));

  app.use(
    session({
      name: config.cookieName,
      store: sessionStore,
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.cookieSecure,
        maxAge: config.sessionMaxAgeMs,
        path: '/',
      },
    })
  );

  const indexHtmlPath = path.join(distDir, 'index.html');
  const canServeSpa = config.serveStatic && fs.existsSync(indexHtmlPath);

  function serveSpa(_req, res, statusCode = 200) {
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(statusCode).sendFile(indexHtmlPath);
  }

  // API routes under /api
  app.use(
    '/api',
    createApiRouter({
      healthController,
      authController,
      bookController,
      savedController,
      orderController,
      isAuthenticated: authMiddleware.isAuthenticated,
      isAdmin: authMiddleware.isAdmin,
      loginRateLimiter,
    })
  );

  // Unknown API routes always return JSON 404.
  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'The requested API endpoint does not exist.'));
  });

  // Lab routes (GET /, /books, /books/:id, /search, POST /orders)
  app.use(
    createLabRouter({
      bookController,
      orderController,
      isAuthenticated: authMiddleware.isAuthenticated,
      serveSpa,
      canServeSpa,
    })
  );

  if (canServeSpa) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        index: false,
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );
  }

  app.use((req, res, next) => {
    if (canServeSpa && req.method === 'GET' && !looksLikeAssetPath(req.path) && prefersHtml(req)) {
      const statusCode = KNOWN_SPA_PATHS.has(req.path) || /^\/books\/[1-9]\d*$/.test(req.path) ? 200 : 404;
      return serveSpa(req, res, statusCode);
    }
    return next(new AppError(404, 'NOT_FOUND', 'The requested resource could not be found.'));
  });

  app.use(errorHandler({ logger, isProd: config.isProd }));

  async function shutdown() {
    if (typeof sessionStore.close === 'function') {
      sessionStore.close();
    }
    if (!injectedDb) {
      await db.close();
    }
  }

  return { app, db, models, sessionStore, rateLimitStore, shutdown };
}

