import crypto from 'node:crypto';
import { Op, Transaction } from 'sequelize';
import { AppError } from '../middleware/errorHandler.js';
import { toPublicOrder } from '../models/Order.js';
import { escapeLike } from './validators.js';

function computeFingerprint({ bookId, quantity }) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ bookId, quantity }))
    .digest('hex');
}

export function createOrderService({ sequelize, Order, OrderItem, Book, Customer }) {
  async function fetchOrderWithItems(id, { transaction, includeCustomer = false } = {}) {
    const include = [
      {
        model: OrderItem,
        as: 'items',
        separate: !transaction,
        order: [['id', 'ASC']],
      },
    ];
    if (includeCustomer) {
      include.push({
        model: Customer.scope('public'),
        as: 'customer',
        attributes: ['id', 'name', 'email'],
      });
    }
    return Order.findByPk(id, {
      include,
      order: transaction ? [[{ model: OrderItem, as: 'items' }, 'id', 'ASC']] : undefined,
      transaction,
    });
  }

  async function resolveExistingKeyedOrder(customerId, idempotencyKey, requestFingerprint, transaction) {
    const existing = await Order.findOne({
      where: { customerId, idempotencyKey },
      include: [{ model: OrderItem, as: 'items' }],
      order: [[{ model: OrderItem, as: 'items' }, 'id', 'ASC']],
      transaction,
    });
    if (!existing) return null;

    if (existing.requestFingerprint !== requestFingerprint) {
      throw new AppError(
        409,
        'IDEMPOTENCY_KEY_REUSED',
        'This order submission key was already used for different items. Please start a fresh order.'
      );
    }

    const firstBookId = existing.items?.[0]?.bookId;
    const currentBook = firstBookId
      ? await Book.findByPk(firstBookId, { attributes: ['stock'], transaction })
      : null;

    return {
      order: toPublicOrder(existing),
      remainingStock: currentBook ? Number(currentBook.stock) : null,
      replayed: true,
    };
  }

  async function placeOrder({ customerId, bookId, quantity, expectedPrice, idempotencyKey }) {
    const requestFingerprint = idempotencyKey ? computeFingerprint({ bookId, quantity }) : null;

    try {
      return await sequelize.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
        async (transaction) => {
          // 1. Fast replay check before locking book row.
          if (idempotencyKey) {
            const replayed = await resolveExistingKeyedOrder(
              customerId,
              idempotencyKey,
              requestFingerprint,
              transaction
            );
            if (replayed) return replayed;
          }

          // 2. Lock the active book row FOR UPDATE to serialize concurrent checkouts and edits.
          const book = await Book.findOne({
            where: { id: bookId },
            lock: transaction.LOCK.UPDATE,
            transaction,
          });

          // 3. Re-check idempotency after acquiring the lock in case a sibling just committed.
          if (idempotencyKey) {
            const replayed = await resolveExistingKeyedOrder(
              customerId,
              idempotencyKey,
              requestFingerprint,
              transaction
            );
            if (replayed) return replayed;
          }

          if (!book) {
            throw new AppError(404, 'BOOK_NOT_FOUND', 'This book is no longer available.');
          }

          if (expectedPrice !== undefined && Number(book.price) !== expectedPrice) {
            throw new AppError(
              409,
              'PRICE_CHANGED',
              `The price for "${book.title}" changed. Please review the updated total before placing your order.`,
              {
                details: {
                  bookId: book.id,
                  title: book.title,
                  previousPrice: expectedPrice,
                  currentPrice: Number(book.price),
                  availableStock: Number(book.stock),
                },
              }
            );
          }

          if (Number(book.stock) < quantity) {
            throw new AppError(
              409,
              'INSUFFICIENT_STOCK',
              Number(book.stock) === 0
                ? 'This book is currently out of stock.'
                : `Only ${book.stock} ${Number(book.stock) === 1 ? 'copy is' : 'copies are'} left. Please adjust your quantity.`,
              {
                details: {
                  bookId: book.id,
                  availableStock: Number(book.stock),
                },
              }
            );
          }

          // 4. Exact integer arithmetic for total in PKR.
          const unitPrice = Number(book.price);
          const totalBig = BigInt(unitPrice) * BigInt(quantity);
          if (totalBig > BigInt(Number.MAX_SAFE_INTEGER)) {
            throw new AppError(400, 'ORDER_TOTAL_TOO_LARGE', 'Order total exceeds supported limit.');
          }
          const totalAmount = Number(totalBig);

          // 5. Decrement stock and increment version atomically with CAS guard under FOR UPDATE lock.
          const remainingStock = Number(book.stock) - quantity;
          const [affected] = await Book.update(
            {
              stock: remainingStock,
              version: Number(book.version) + 1,
            },
            {
              where: {
                id: book.id,
                stock: Number(book.stock),
                version: Number(book.version),
              },
              transaction,
            }
          );

          if (affected !== 1) {
            throw new AppError(
              409,
              'INSUFFICIENT_STOCK',
              'This quantity is no longer available. Please refresh and adjust your order.'
            );
          }

          // 6. Insert order and snapshot item.
          const order = await Order.create(
            {
              customerId,
              orderDate: new Date(),
              totalAmount,
              status: 'Processing',
              idempotencyKey: idempotencyKey || null,
              requestFingerprint,
            },
            { transaction }
          );

          await OrderItem.create(
            {
              orderId: order.id,
              bookId: book.id,
              quantity,
              price: unitPrice,
              title: book.title,
              author: book.author,
              cover: book.cover || '/covers/fallback.svg',
            },
            { transaction }
          );

          const committed = await fetchOrderWithItems(order.id, { transaction });
          return {
            order: toPublicOrder(committed),
            remainingStock,
            replayed: false,
          };
        }
      );
    } catch (err) {
      // Handle rare concurrent duplicate keyed insert race after losing transaction rolls back.
      if (err.name === 'SequelizeUniqueConstraintError' && idempotencyKey) {
        const replayed = await resolveExistingKeyedOrder(
          customerId,
          idempotencyKey,
          requestFingerprint,
          undefined
        );
        if (replayed) return replayed;
      }
      throw err;
    }
  }

  async function listCustomerOrders({ customerId, page = 1, limit = 10 }) {
    const offset = (page - 1) * limit;
    const { rows, count } = await Order.findAndCountAll({
      where: { customerId },
      distinct: true,
      col: 'id',
      include: [
        {
          model: OrderItem,
          as: 'items',
          separate: true,
          order: [['id', 'ASC']],
        },
      ],
      order: [['orderDate', 'DESC'], ['id', 'DESC']],
      limit,
      offset,
    });

    return {
      items: rows.map((order) => toPublicOrder(order)),
      total: count,
      page,
      limit,
    };
  }

  async function listAdminOrders({ q = '', status = '', page = 1, limit = 10 }) {
    const where = {};
    if (status) {
      where.status = status;
    }

    const customerInclude = {
      model: Customer.scope('public'),
      as: 'customer',
      attributes: ['id', 'name', 'email'],
      required: true,
    };

    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      const orClauses = [
        { '$customer.name$': { [Op.iLike]: pattern } },
        { '$customer.email$': { [Op.iLike]: pattern } },
      ];
      if (/^#?[1-9]\d*$/.test(q)) {
        const numericId = Number(q.replace(/^#/, ''));
        if (Number.isSafeInteger(numericId) && numericId <= 2147483647) {
          orClauses.unshift({ id: numericId });
        }
      }
      where[Op.or] = orClauses;
    }

    const offset = (page - 1) * limit;
    const { rows, count } = await Order.findAndCountAll({
      where,
      distinct: true,
      col: 'id',
      subQuery: false,
      include: [
        customerInclude,
        {
          model: OrderItem,
          as: 'items',
          separate: true,
          order: [['id', 'ASC']],
        },
      ],
      order: [['orderDate', 'DESC'], ['id', 'DESC']],
      limit,
      offset,
    });

    return {
      items: rows.map((order) => toPublicOrder(order, { includeCustomer: true })),
      total: count,
      page,
      limit,
    };
  }

  return {
    placeOrder,
    listCustomerOrders,
    listAdminOrders,
  };
}
