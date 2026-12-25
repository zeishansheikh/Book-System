import { DataTypes, Model } from 'sequelize';

export function defineOrder(sequelize) {
  class Order extends Model {}

  Order.init(
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      customerId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      orderDate: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
      totalAmount: {
        type: DataTypes.BIGINT,
        allowNull: false,
        validate: {
          min: { args: [1], msg: 'Order total must be positive.' },
        },
      },
      status: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: 'Processing',
        validate: {
          isIn: { args: [['Processing', 'Completed']], msg: 'Invalid order status.' },
        },
      },
      idempotencyKey: {
        type: DataTypes.STRING(128),
        allowNull: true,
      },
      requestFingerprint: {
        type: DataTypes.STRING(64),
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: 'Order',
      tableName: 'orders',
      timestamps: true,
    }
  );

  return Order;
}

export function defineOrderItem(sequelize) {
  class OrderItem extends Model {}

  OrderItem.init(
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      orderId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      bookId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      quantity: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
          isInt: true,
          min: 1,
          max: 1000,
        },
      },
      price: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
          isInt: true,
          min: 1,
          max: 1000000,
        },
      },
      title: {
        type: DataTypes.STRING(200),
        allowNull: false,
      },
      author: {
        type: DataTypes.STRING(160),
        allowNull: false,
      },
      cover: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: 'OrderItem',
      tableName: 'order_items',
      timestamps: true,
    }
  );

  return OrderItem;
}

export function toPublicOrder(order, { includeCustomer = false } = {}) {
  const totalAmount = Number(order.totalAmount);
  if (!Number.isSafeInteger(totalAmount)) {
    throw new Error('Order total exceeds safe integer range.');
  }
  const result = {
    id: order.id,
    customerId: order.customerId,
    orderDate: order.orderDate instanceof Date ? order.orderDate.toISOString() : order.orderDate,
    totalAmount,
    status: order.status,
    items: (order.items || []).map((item) => ({
      id: item.id,
      orderId: item.orderId,
      bookId: item.bookId,
      quantity: Number(item.quantity),
      price: Number(item.price),
      title: item.title,
      author: item.author,
      cover: item.cover || '/covers/fallback.svg',
    })),
  };
  if (includeCustomer && order.customer) {
    result.customer = {
      id: order.customer.id,
      name: order.customer.name,
      email: order.customer.email,
    };
  }
  return result;
}

