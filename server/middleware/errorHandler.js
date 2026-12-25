import crypto from 'node:crypto';

export class AppError extends Error {
  constructor(status, code, message, { fields, details } = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

export function sanitizeUrlForLog(rawUrl) {
  if (!rawUrl) return '/';
  const [pathname, query] = String(rawUrl).split('?', 2);
  if (!query) return pathname;
  const params = new URLSearchParams(query);
  const sensitive = /pass|token|secret|auth|cookie|session|csrf|key|email/i;
  for (const key of Array.from(params.keys())) {
    if (sensitive.test(key)) {
      params.set(key, '[REDACTED]');
    }
  }
  const rendered = params.toString();
  return rendered ? `${pathname}?${rendered}` : pathname;
}

export function requestLogger({ logger = console } = {}) {
  return (req, res, next) => {
    const incomingId = req.get('x-request-id');
    req.id =
      incomingId && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId)
        ? incomingId
        : `req_${crypto.randomBytes(8).toString('hex')}`;
    res.setHeader('X-Request-Id', req.id);

    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      const safeUrl = sanitizeUrlForLog(req.originalUrl || req.url);
      if (process.env.NODE_ENV !== 'test') {
        logger.log(
          `${new Date().toISOString()} ${req.method} ${safeUrl} -> ${res.statusCode} (${durationMs.toFixed(1)}ms) [${req.id}]`
        );
      }
    });
    next();
  };
}

export function errorHandler({ logger = console, isProd = false } = {}) {
  return (err, req, res, _next) => {
    const requestId = req.id || `req_${crypto.randomBytes(8).toString('hex')}`;

    if (res.headersSent) {
      logger.error(`[${requestId}] Error after headers sent:`, err.message);
      return;
    }

    // Malformed JSON or body-parser errors
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
        requestId,
      });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' },
        requestId,
      });
    }

    if (err instanceof AppError) {
      const payload = { code: err.code, message: err.message };
      if (err.fields) payload.fields = err.fields;
      if (err.details) payload.details = err.details;
      return res.status(err.status).json({
        success: false,
        error: payload,
        requestId,
      });
    }

    // Sequelize / PostgreSQL errors
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        success: false,
        error: { code: 'CONFLICT', message: 'A record with this value already exists.' },
        requestId,
      });
    }
    if (err.name === 'SequelizeValidationError') {
      const fields = {};
      for (const item of err.errors || []) {
        if (item.path) fields[item.path] = item.message;
      }
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Please review the submitted values.', fields },
        requestId,
      });
    }
    if (err.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(409).json({
        success: false,
        error: { code: 'REFERENCE_CONFLICT', message: 'This record is linked to existing data.' },
        requestId,
      });
    }
    if (err.name === 'SequelizeDatabaseError' && err.parent?.code === '22P02') {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'One or more parameters have an invalid format.' },
        requestId,
      });
    }

    // Unexpected failure: log details privately, return safe message.
    logger.error(`[${requestId}] Unhandled error:`, err);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: isProd
          ? 'Something went wrong on our side. Please try again.'
          : err.message || 'Internal server error.',
      },
      requestId,
    });
  };
}

