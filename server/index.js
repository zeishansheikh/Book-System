import { loadConfig } from './config/env.js';
import { createApp } from './app.js';

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error('[config] Startup configuration error:', err.message);
  process.exit(1);
}

const { app, db, shutdown } = createApp(config);

async function start() {
  try {
    await db.sequelize.authenticate();
    await db.pgPool.query('SELECT 1');
  } catch (err) {
    console.error('[startup] Failed to connect to PostgreSQL:', err.message);
    await shutdown();
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log(
      `Folio server listening on http://localhost:${config.port} (env=${config.nodeEnv}, serveStatic=${config.serveStatic})`
    );
  });

  let shuttingDown = false;
  async function handleSignal(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[shutdown] Received ${signal}, closing HTTP server and database pools...`);

    const forceTimer = setTimeout(() => {
      console.error('[shutdown] Timed out waiting for connections to drain.');
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    await new Promise((resolve) => server.close(() => resolve()));
    await shutdown();
    clearTimeout(forceTimer);
    process.exit(0);
  }

  process.on('SIGTERM', () => handleSignal('SIGTERM'));
  process.on('SIGINT', () => handleSignal('SIGINT'));
}

start();

