import dotenv from 'dotenv';
import { getDatabaseName, loadConfig } from '../config/env.js';
import { createDatabase } from '../db/sequelize.js';
import { createMigrator } from '../db/migrator.js';
import { initModels } from '../models/index.js';
import { seedDevelopmentData } from './seedDev.js';

dotenv.config({ quiet: true });

const config = loadConfig({
  ...process.env,
  NODE_ENV: 'test',
  COOKIE_SECURE: 'false',
  SERVE_STATIC: 'false',
});

const dbName = getDatabaseName(config.databaseUrl);
if (!dbName.endsWith('_test')) {
  throw new Error(`SAFETY ABORT: E2E database "${dbName}" must end with "_test".`);
}

const db = createDatabase(config);
const migrator = createMigrator(db.sequelize);
try {
  await db.sequelize.authenticate();
  await migrator.down({ to: 0 });
  await migrator.up();
  const models = initModels(db.sequelize);
  await seedDevelopmentData({
    sequelize: db.sequelize,
    models,
    bcryptRounds: 10,
    env: {
      DEV_CUSTOMER_PASSWORD: process.env.DEV_CUSTOMER_PASSWORD,
      DEV_ADMIN_PASSWORD: process.env.DEV_ADMIN_PASSWORD,
    },
    log: null,
  });
  console.log(`Prepared clean E2E test database "${dbName}".`);
} finally {
  await db.close();
}

