import { DataTypes } from 'sequelize';

export async function up({ context: qi, sequelize }) {
  await sequelize.transaction(async (transaction) => {
    await qi.createTable(
      'customers',
      {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false,
        },
        name: {
          type: DataTypes.STRING(120),
          allowNull: false,
        },
        email: {
          type: DataTypes.STRING(254),
          allowNull: false,
          unique: true,
        },
        password: {
          type: DataTypes.STRING(255),
          allowNull: false,
        },
        role: {
          type: DataTypes.STRING(20),
          allowNull: false,
          defaultValue: 'customer',
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
        updatedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
      },
      { transaction }
    );

    await sequelize.query(
      `ALTER TABLE "customers"
         ADD CONSTRAINT "customers_name_nonempty" CHECK (LENGTH(BTRIM("name")) > 0),
         ADD CONSTRAINT "customers_email_normalized" CHECK ("email" = LOWER(BTRIM("email")) AND POSITION('@' IN "email") > 1),
         ADD CONSTRAINT "customers_role_valid" CHECK ("role" IN ('customer', 'admin'));`,
      { transaction }
    );

    await qi.createTable(
      'books',
      {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false,
        },
        title: {
          type: DataTypes.STRING(200),
          allowNull: false,
        },
        author: {
          type: DataTypes.STRING(160),
          allowNull: false,
        },
        category: {
          type: DataTypes.STRING(60),
          allowNull: false,
        },
        price: {
          type: DataTypes.INTEGER,
          allowNull: false,
        },
        stock: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        cover: {
          type: DataTypes.STRING(255),
          allowNull: false,
          defaultValue: '/covers/fallback.svg',
        },
        synopsis: {
          type: DataTypes.TEXT,
          allowNull: false,
          defaultValue: 'A new discovery, handpicked for your next chapter.',
        },
        popularity: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 100,
        },
        version: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 1,
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
        updatedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
        deletedAt: {
          type: DataTypes.DATE,
          allowNull: true,
        },
      },
      { transaction }
    );

    await sequelize.query(
      `ALTER TABLE "books"
         ADD CONSTRAINT "books_title_nonempty" CHECK (LENGTH(BTRIM("title")) > 0),
         ADD CONSTRAINT "books_author_nonempty" CHECK (LENGTH(BTRIM("author")) > 0),
         ADD CONSTRAINT "books_category_valid" CHECK ("category" IN ('Fiction', 'Programming', 'Science', 'History', 'Business')),
         ADD CONSTRAINT "books_price_positive" CHECK ("price" >= 1 AND "price" <= 1000000),
         ADD CONSTRAINT "books_stock_nonnegative" CHECK ("stock" >= 0 AND "stock" <= 1000000),
         ADD CONSTRAINT "books_version_positive" CHECK ("version" >= 1);`,
      { transaction }
    );

    await sequelize.query(
      `CREATE INDEX "books_active_category_idx" ON "books" ("category") WHERE "deletedAt" IS NULL;
       CREATE INDEX "books_active_stock_idx" ON "books" ("stock") WHERE "deletedAt" IS NULL;
       CREATE INDEX "books_active_popular_idx" ON "books" ("popularity" DESC, "id" ASC) WHERE "deletedAt" IS NULL;
       CREATE INDEX "books_active_price_idx" ON "books" ("price" ASC, "id" ASC) WHERE "deletedAt" IS NULL;
       CREATE INDEX "books_active_title_idx" ON "books" ("title" ASC, "id" ASC) WHERE "deletedAt" IS NULL;`,
      { transaction }
    );

    await qi.createTable(
      'orders',
      {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false,
        },
        customerId: {
          type: DataTypes.INTEGER,
          allowNull: false,
          references: { model: 'customers', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        orderDate: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
        totalAmount: {
          type: DataTypes.BIGINT,
          allowNull: false,
        },
        status: {
          type: DataTypes.STRING(32),
          allowNull: false,
          defaultValue: 'Processing',
        },
        idempotencyKey: {
          type: DataTypes.STRING(128),
          allowNull: true,
        },
        requestFingerprint: {
          type: DataTypes.STRING(64),
          allowNull: true,
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
        updatedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
      },
      { transaction }
    );

    await sequelize.query(
      `ALTER TABLE "orders"
         ADD CONSTRAINT "orders_total_positive" CHECK ("totalAmount" > 0),
         ADD CONSTRAINT "orders_status_valid" CHECK ("status" IN ('Processing', 'Completed'));`,
      { transaction }
    );

    await sequelize.query(
      `CREATE UNIQUE INDEX "orders_customer_idempotency_uq"
         ON "orders" ("customerId", "idempotencyKey")
         WHERE "idempotencyKey" IS NOT NULL;
       CREATE INDEX "orders_customer_date_idx"
         ON "orders" ("customerId", "orderDate" DESC, "id" DESC);
       CREATE INDEX "orders_date_id_idx"
         ON "orders" ("orderDate" DESC, "id" DESC);
       CREATE INDEX "orders_status_date_idx"
         ON "orders" ("status", "orderDate" DESC, "id" DESC);`,
      { transaction }
    );

    await qi.createTable(
      'order_items',
      {
        id: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          autoIncrement: true,
          allowNull: false,
        },
        orderId: {
          type: DataTypes.INTEGER,
          allowNull: false,
          references: { model: 'orders', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        bookId: {
          type: DataTypes.INTEGER,
          allowNull: false,
          references: { model: 'books', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        quantity: {
          type: DataTypes.INTEGER,
          allowNull: false,
        },
        price: {
          type: DataTypes.INTEGER,
          allowNull: false,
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
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
        updatedAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
      },
      { transaction }
    );

    await sequelize.query(
      `ALTER TABLE "order_items"
         ADD CONSTRAINT "order_items_quantity_valid" CHECK ("quantity" >= 1 AND "quantity" <= 1000),
         ADD CONSTRAINT "order_items_price_positive" CHECK ("price" >= 1 AND "price" <= 1000000);
       CREATE INDEX "order_items_order_idx" ON "order_items" ("orderId");
       CREATE INDEX "order_items_book_idx" ON "order_items" ("bookId");`,
      { transaction }
    );

    await qi.createTable(
      'saved_books',
      {
        customerId: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          allowNull: false,
          references: { model: 'customers', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE',
        },
        bookId: {
          type: DataTypes.INTEGER,
          primaryKey: true,
          allowNull: false,
          references: { model: 'books', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE',
        },
        createdAt: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: sequelize.literal('CURRENT_TIMESTAMP'),
        },
      },
      { transaction }
    );

    await sequelize.query(
      `CREATE TABLE "sessions" (
         "sid" varchar NOT NULL,
         "sess" json NOT NULL,
         "expire" timestamp(6) NOT NULL,
         CONSTRAINT "sessions_pkey" PRIMARY KEY ("sid")
       );
       CREATE INDEX "IDX_session_expire" ON "sessions" ("expire");`,
      { transaction }
    );

    await sequelize.query(
      `CREATE TABLE "rate_limits" (
         "key" varchar(255) NOT NULL,
         "hits" integer NOT NULL,
         "resetAt" timestamptz NOT NULL,
         CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key")
       );
       CREATE INDEX "IDX_rate_limits_reset_at" ON "rate_limits" ("resetAt");`,
      { transaction }
    );
  });
}

export async function down({ context: qi, sequelize }) {
  await sequelize.transaction(async (transaction) => {
    await sequelize.query('DROP TABLE IF EXISTS "rate_limits";', { transaction });
    await sequelize.query('DROP TABLE IF EXISTS "sessions";', { transaction });
    await qi.dropTable('saved_books', { transaction });
    await qi.dropTable('order_items', { transaction });
    await qi.dropTable('orders', { transaction });
    await qi.dropTable('books', { transaction });
    await qi.dropTable('customers', { transaction });
  });
}

