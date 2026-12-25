import rateLimit from 'express-rate-limit';
import { PgRateLimitStore } from './pgRateLimitStore.js';

export function createLoginRateLimiter(pgPool, config) {
  const store = new PgRateLimitStore(pgPool, {
    prefix: 'login:',
    windowMs: config.loginRateLimitWindowMs,
  });

  const limiter = rateLimit({
    windowMs: config.loginRateLimitWindowMs,
    limit: config.loginRateLimitMax,
    standardHeaders: true,
    legacyHeaders: true,
    skipSuccessfulRequests: false,
    store,
    handler(req, res, _next, options) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil(((req.rateLimit?.resetTime?.getTime?.() || Date.now() + options.windowMs) - Date.now()) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many sign-in attempts. Please wait 10 minutes before trying again.',
        },
        requestId: req.id,
      });
    },
  });

  return { limiter, store };
}

