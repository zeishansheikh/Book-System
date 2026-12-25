export function createHealthController({ sequelize, pgPool }) {
  async function health(_req, res) {
    return res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        uptimeSeconds: Math.round(process.uptime()),
      },
    });
  }

  async function ready(req, res) {
    try {
      await sequelize.authenticate();
      await pgPool.query('SELECT 1');
      return res.status(200).json({
        success: true,
        data: {
          status: 'ready',
          database: 'connected',
        },
      });
    } catch (err) {
      return res.status(503).json({
        success: false,
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database connection is unavailable.',
        },
        requestId: req.id,
      });
    }
  }

  return { health, ready };
}

