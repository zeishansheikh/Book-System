import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { loadConfig } from '../config/env.js';
import { createDatabase } from '../db/sequelize.js';
import { initModels } from '../models/index.js';
import { DEV_ORDERS, DEV_USERS } from '../db/catalogData.js';
import { resetSequence, seedCatalogBooks } from './seedCatalog.js';

function validateSeedPassword(raw, label) {
  if (!raw) return null;
  if (raw.length < 8 || Buffer.byteLength(raw, 'utf8') > 72) {
    throw new Error(`${label} must be at least 8 characters and at most 72 UTF-8 bytes.`);
  }
  return raw;
}

export async function seedDevelopmentData({ sequelize, models, bcryptRounds, env = process.env, log = console }) {
  const { Book, Customer, Order, OrderItem } = models;
  const booksAdded = await seedCatalogBooks({ sequelize, Book });

  const suppliedCustomerPwd = validateSeedPassword(env.DEV_CUSTOMER_PASSWORD, 'DEV_CUSTOMER_PASSWORD');
  const suppliedAdminPwd = validateSeedPassword(env.DEV_ADMIN_PASSWORD, 'DEV_ADMIN_PASSWORD');
  const generatedCredentials = [];

  let usersAdded = 0;
  let ordersAdded = 0;

  await sequelize.transaction(async (transaction) => {
    for (const u of DEV_USERS) {
      const existing = await Customer.scope('public').findOne({
        where: { email: u.email },
        transaction,
      });
      if (existing) continue;

      let plainPassword;
      if (u.role === 'admin') {
        plainPassword = suppliedAdminPwd || crypto.randomBytes(18).toString('base64url');
      } else {
        plainPassword = suppliedCustomerPwd || crypto.randomBytes(18).toString('base64url');
      }

      const passwordHash = await bcrypt.hash(plainPassword, bcryptRounds);
      await Customer.create(
        {
          id: u.id,
          name: u.name,
          email: u.email,
          password: passwordHash,
          role: u.role,
        },
        { transaction }
      );
      usersAdded += 1;
      if ((u.role === 'admin' && !suppliedAdminPwd) || (u.role === 'customer' && !suppliedCustomerPwd)) {
        generatedCredentials.push({ email: u.email, role: u.role, password: plainPassword });
      }
    }

    await resetSequence(sequelize, 'customers', DEV_USERS.length, transaction);

    // Seed historical orders idempotently without modifying book stock (stocks already reflect them).
    for (const o of DEV_ORDERS) {
      const existingOrder = await Order.findByPk(o.id, { transaction });
      if (existingOrder) continue;

      // Ensure referenced customer and books exist before inserting historical fixtures.
      const customerExists = await Customer.scope('public').findByPk(o.customerId, { transaction });
      if (!customerExists) continue;

      await Order.create(
        {
          id: o.id,
          customerId: o.customerId,
          orderDate: new Date(o.orderDate),
          totalAmount: o.totalAmount,
          status: o.status,
          idempotencyKey: null,
          requestFingerprint: null,
        },
        { transaction }
      );

      for (const item of o.items) {
        const bookExists = await Book.findByPk(item.bookId, { paranoid: false, transaction });
        if (!bookExists) continue;
        await OrderItem.findOrCreate({
          where: { id: item.id },
          defaults: {
            id: item.id,
            orderId: o.id,
            bookId: item.bookId,
            title: item.title,
            author: item.author,
            cover: item.cover,
            quantity: item.quantity,
            price: item.price,
          },
          transaction,
        });
      }
      ordersAdded += 1;
    }

    // Ensure next generated order ID is >= 1003 to align with the existing fixture numbering.
    await resetSequence(sequelize, 'orders', 1002, transaction);
    await resetSequence(sequelize, 'order_items', 3, transaction);
  });

  if (generatedCredentials.length > 0 && log) {
    log.log('\nGenerated one-time development credentials (save these locally; re-seeding preserves them):');
    for (const c of generatedCredentials) {
      log.log(`  [${c.role}] ${c.email}  ->  ${c.password}`);
    }
    log.log('');
  }

  return { booksAdded, usersAdded, ordersAdded, generatedCredentials };
}

const isDirectRun = process.argv[1]?.endsWith('seedDev.js');
if (isDirectRun) {
  const config = loadConfig();
  if (config.isProd) {
    console.error('[seed:dev] Refusing to seed demo users or historical orders in production.');
    process.exit(1);
  }
  const db = createDatabase(config);
  const models = initModels(db.sequelize);

  seedDevelopmentData({
    sequelize: db.sequelize,
    models,
    bcryptRounds: config.bcryptRounds,
  })
    .then(({ booksAdded, usersAdded, ordersAdded }) => {
      console.log(
        `Development seed complete. Added ${booksAdded} book(s), ${usersAdded} user(s), ${ordersAdded} order(s). Existing records preserved.`
      );
    })
    .catch((err) => {
      console.error('[seed:dev] Failed:', err.message);
      process.exitCode = 1;
    })
    .finally(() => db.close());
}

