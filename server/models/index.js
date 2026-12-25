import { defineCustomer } from './Customer.js';
import { defineBook } from './Book.js';
import { defineOrder, defineOrderItem } from './Order.js';
import { defineSavedBook } from './SavedBook.js';

export function initModels(sequelize) {
  const Customer = defineCustomer(sequelize);
  const Book = defineBook(sequelize);
  const Order = defineOrder(sequelize);
  const OrderItem = defineOrderItem(sequelize);
  const SavedBook = defineSavedBook(sequelize);

  Customer.hasMany(Order, { as: 'orders', foreignKey: 'customerId' });
  Order.belongsTo(Customer, { as: 'customer', foreignKey: 'customerId' });

  Order.hasMany(OrderItem, { as: 'items', foreignKey: 'orderId' });
  OrderItem.belongsTo(Order, { as: 'order', foreignKey: 'orderId' });

  Book.hasMany(OrderItem, { as: 'orderItems', foreignKey: 'bookId' });
  OrderItem.belongsTo(Book, { as: 'book', foreignKey: 'bookId' });

  Customer.belongsToMany(Book, {
    through: SavedBook,
    as: 'savedBooks',
    foreignKey: 'customerId',
    otherKey: 'bookId',
  });
  Book.belongsToMany(Customer, {
    through: SavedBook,
    as: 'savedByCustomers',
    foreignKey: 'bookId',
    otherKey: 'customerId',
  });

  return { Customer, Book, Order, OrderItem, SavedBook };
}

