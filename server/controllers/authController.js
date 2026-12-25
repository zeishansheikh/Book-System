import { ensureCsrfToken, rotateCsrfToken } from '../middleware/csrf.js';
import { validateLoginPayload, validateRegisterPayload } from '../services/validators.js';

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });
}

function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => (err ? reject(err) : resolve()));
  });
}

export function createAuthController({ authService, loadCurrentUser, config }) {
  async function getSession(req, res, next) {
    try {
      const user = await loadCurrentUser(req);
      if (req.session.userId && !user) {
        req.session.userId = null;
      }
      const csrfToken = ensureCsrfToken(req);
      await saveSession(req);
      return res.status(200).json({
        success: true,
        data: { user, csrfToken },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function register(req, res, next) {
    try {
      const payload = validateRegisterPayload(req.body);
      const user = await authService.register(payload);

      await regenerateSession(req);
      req.session.userId = user.id;
      const csrfToken = rotateCsrfToken(req);
      await saveSession(req);

      return res.status(201).json({
        success: true,
        data: { user, csrfToken },
        message: 'Account created successfully.',
      });
    } catch (err) {
      return next(err);
    }
  }

  async function login(req, res, next) {
    try {
      const payload = validateLoginPayload(req.body);
      const user = await authService.login(payload);

      await regenerateSession(req);
      req.session.userId = user.id;
      const csrfToken = rotateCsrfToken(req);
      await saveSession(req);

      return res.status(200).json({
        success: true,
        data: { user, csrfToken },
        message: 'Signed in successfully.',
      });
    } catch (err) {
      return next(err);
    }
  }

  async function logout(req, res, next) {
    try {
      await destroySession(req);
      res.clearCookie(config.cookieName, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.cookieSecure,
        path: '/',
      });
      return res.status(200).json({
        success: true,
        data: { loggedOut: true },
        message: 'Signed out successfully.',
      });
    } catch (err) {
      return next(err);
    }
  }

  return { getSession, register, login, logout };
}

