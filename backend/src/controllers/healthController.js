const { checkDatabase } = require('../config/db');

function health(_request, response) {
  response.json({ success: true, message: 'Javapro POS API is running' });
}

async function readiness(_request, response, next) {
  try {
    await checkDatabase();
    response.json({ success: true, database: 'connected' });
  } catch {
    next(
      Object.assign(new Error('Database is unavailable'), {
        status: 503,
        code: 'DATABASE_UNAVAILABLE',
      }),
    );
  }
}

module.exports = { health, readiness };
