import { Router } from 'express';
import { verifyCsrf } from '../middleware/csrf.js';
import { noStore } from '../middleware/security.js';

export function createApiRouter({
  healthController,
  authController,
  bookController,
  savedController,
  orderController,
  isAuthenticated,
  isAdmin,
  loginRateLimiter,
}) {
  const router = Router();

  // Health and readiness probes
  router.get('/health', healthController.health);
  router.get('/ready', healthController.ready);

  // Session & authentication (never cached)
  router.get('/session', noStore, authController.getSession);
  router.post('/register', noStore, verifyCsrf, authController.register);
  router.post('/login', noStore, loginRateLimiter, verifyCsrf, authController.login);
  router.post('/logout', noStore, verifyCsrf, authController.logout);

  // Public catalog reads
  router.get('/books', bookController.list);
  router.get('/books/:id', bookController.getById);

  // Administrator catalog management
  router.post('/books', noStore, verifyCsrf, isAuthenticated, isAdmin, bookController.create);
  router.put('/books/:id', noStore, verifyCsrf, isAuthenticated, isAdmin, bookController.update);
  router.delete('/books/:id', noStore, verifyCsrf, isAuthenticated, isAdmin, bookController.remove);

  // Customer saved books (reading list)
  router.get('/saved', noStore, isAuthenticated, savedController.list);
  router.put('/saved/:bookId', noStore, verifyCsrf, isAuthenticated, savedController.save);
  router.delete('/saved/:bookId', noStore, verifyCsrf, isAuthenticated, savedController.remove);

  // Customer orders & administrator order management
  router.post('/orders', noStore, verifyCsrf, isAuthenticated, orderController.placeOrder);
  router.get('/orders', noStore, isAuthenticated, orderController.listMine);
  router.get('/admin/orders', noStore, isAuthenticated, isAdmin, orderController.listAdmin);

  return router;
}

