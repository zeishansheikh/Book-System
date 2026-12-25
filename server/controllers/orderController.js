import { AppError } from '../middleware/errorHandler.js';
import { validateOrderListQuery, validatePlaceOrderPayload } from '../services/validators.js';

export function createOrderController({ orderService }) {
  async function placeOrder(req, res, next) {
    try {
      const payload = validatePlaceOrderPayload(req.body, req.get('idempotency-key'));

      if (payload.customerId !== undefined && payload.customerId !== req.currentUser.id) {
        throw new AppError(
          403,
          'CUSTOMER_MISMATCH',
          'You cannot place an order on behalf of another customer.'
        );
      }

      const result = await orderService.placeOrder({
        customerId: req.currentUser.id,
        bookId: payload.bookId,
        quantity: payload.quantity,
        expectedPrice: payload.expectedPrice,
        idempotencyKey: payload.idempotencyKey,
      });

      return res.status(result.replayed ? 200 : 201).json({
        success: true,
        data: {
          order: result.order,
          remainingStock: result.remainingStock,
          replayed: result.replayed,
        },
        message: result.replayed
          ? 'Existing order receipt returned.'
          : 'Order placed successfully.',
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listMine(req, res, next) {
    try {
      const query = validateOrderListQuery(req.query, { admin: false });
      const result = await orderService.listCustomerOrders({
        customerId: req.currentUser.id,
        page: query.page,
        limit: query.limit,
      });
      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listAdmin(req, res, next) {
    try {
      const query = validateOrderListQuery(req.query, { admin: true });
      const result = await orderService.listAdminOrders(query);
      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }

  return { placeOrder, listMine, listAdmin };
}

