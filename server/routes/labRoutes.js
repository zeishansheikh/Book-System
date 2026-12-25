import { Router } from 'express';
import { verifyCsrf } from '../middleware/csrf.js';
import { noStore } from '../middleware/security.js';

export function prefersHtml(req) {
  const accept = req.get('accept');
  if (!accept || !accept.includes('text/html')) return false;
  return req.accepts(['json', 'html']) === 'html';
}

export function createLabRouter({
  bookController,
  orderController,
  isAuthenticated,
  serveSpa,
  canServeSpa,
}) {
  const router = Router();

  router.get('/', (req, res, next) => {
    if (canServeSpa && prefersHtml(req)) return serveSpa(req, res, 200);
    return res.status(200).json({
      success: true,
      data: {
        name: 'Folio Online Bookstore API',
        message: 'Welcome to the Folio Online Bookstore Management System API.',
      },
      message: 'Welcome to the Folio Online Bookstore Management System API.',
    });
  });

  router.get('/books', (req, res, next) => {
    if (canServeSpa && prefersHtml(req)) return serveSpa(req, res, 200);
    return bookController.listAvailable(req, res, next);
  });

  router.get('/books/:id', (req, res, next) => {
    if (canServeSpa && prefersHtml(req)) return serveSpa(req, res, 200);
    return bookController.getById(req, res, next);
  });

  router.get('/search', bookController.searchByCategory);

  // Assignment POST /orders alias sharing the exact same authenticated + CSRF-protected handler.
  router.post('/orders', noStore, verifyCsrf, isAuthenticated, orderController.placeOrder);

  return router;
}

