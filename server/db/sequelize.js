import pg from 'pg';
import { Sequelize } from 'sequelize';

export function buildSslConfig(config) {
  if (!config.dbSsl) return undefined;
  return {
    require: true,
    rejectUnauthorized: config.dbSslRejectUnauthorized,
  };
}

export function createDatabase(config) {
  const ssl = buildSslConfig(config);
  const sequelize = new Sequelize(config.databaseUrl, {
    dialect: 'postgres',
    dialectModule: pg,
    timezone: '+00:00',
    logging: false,
    dialectOptions: ssl ? { ssl } : {},
    pool: {
      max: config.dbPoolMax,
      min: 0,
      acquire: 15000,
      idle: 10000,
    },
    define: {
      timestamps: true,
    },
  });

  const pgPool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: Math.max(2, Math.min(config.dbPoolMax, 5)),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
    ...(ssl ? { ssl } : {}),
  });

  pgPool.on('error', (err) => {
    console.error('[db:pool] Unexpected idle client error:', err.message);
  });

  async function close() {
    await Promise.allSettled([pgPool.end(), sequelize.close()]);
  }

  return { sequelize, pgPool, close };
}

