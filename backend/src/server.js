const config = require('./config/env');
const app = require('./app');
const { pool } = require('./config/db');
const { sessionStore } = require('./config/session');

const server = app.listen(config.port, () => {
  console.log(`Javapro POS API listening on port ${config.port}`);
});

server.on('error', (error) => {
  console.error(`Unable to start HTTP server: ${error.code || error.message}`);
  process.exitCode = 1;
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; shutting down gracefully`);
  const forceExit = setTimeout(() => process.exit(1), 10000);
  forceExit.unref();
  server.close(async (error) => {
    try {
      sessionStore.close();
      await pool.end();
      if (error) throw error;
      process.exitCode = 0;
    } catch (closeError) {
      console.error(`Shutdown error: ${closeError.message}`);
      process.exitCode = 1;
    } finally {
      clearTimeout(forceExit);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
