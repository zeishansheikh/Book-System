import { AppError } from './errorHandler.js';
import { toPublicCustomer } from '../models/Customer.js';

export function createAuthMiddleware({ Customer }) {
  async function loadCurrentUser(req) {
    const userId = req.session?.userId;
    if (!Number.isInteger(userId) || userId < 1) return null;
    const customer = await Customer.scope('public').findByPk(userId);
    if (!customer) {
      return null;
    }
    return toPublicCustomer(customer);
  }

  async function isAuthenticated(req, _res, next) {
    try {
      const user = await loadCurrentUser(req);
      if (!user) {
        if (req.session?.userId) {
          // Session referenced a missing/removed account; clear stale reference safely.
          req.session.userId = null;
        }
        return next(new AppError(401, 'AUTH_REQUIRED', 'Please sign in to continue.'));
      }
      req.currentUser = user;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  function isAdmin(req, _res, next) {
    if (!req.currentUser) {
      return next(new AppError(401, 'AUTH_REQUIRED', 'Please sign in to continue.'));
    }
    if (req.currentUser.role !== 'admin') {
      return next(new AppError(403, 'ADMIN_REQUIRED', 'Administrator access is required.'));
    }
    return next();
  }

  return { loadCurrentUser, isAuthenticated, isAdmin };
}

