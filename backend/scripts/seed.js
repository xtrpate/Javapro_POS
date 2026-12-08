const fs = require('node:fs');
const path = require('node:path');

const seedDirectory = path.resolve(__dirname, '../../database/seeds');

async function main() {
  const files = fs
    .readdirSync(seedDirectory)
    .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
    .sort((left, right) => left.localeCompare(right, 'en', { numeric: true }));
  if (!files.length)
    throw new Error('No verified seed SQL files exist. Refusing to change the database.');

  const config = require('../src/config/env');
  const user = process.env.DB_MIGRATION_USER;
  const password = process.env.DB_MIGRATION_PASSWORD;
  if (!user || !password)
    throw new Error('Set DB_MIGRATION_USER and DB_MIGRATION_PASSWORD for seed commands.');
  const mysql = require('mysql2/promise');
  const connection = await mysql.createConnection({
    host: config.database.host,
    port: config.database.port,
    user,
    password,
    database: config.database.name,
    connectTimeout: 10000,
    charset: 'utf8mb4',
    timezone: 'Z',
    multipleStatements: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    decimalNumbers: false,
  });
  try {
    for (const name of files) {
      const sql = fs.readFileSync(path.join(seedDirectory, name), 'utf8');
      if (!/\bINSERT\s+IGNORE\b|\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/i.test(sql)) {
        throw new Error(`Seed is not visibly idempotent: ${name}. Refusing to run it.`);
      }
      await connection.query(sql);
      console.log(`Applied seed ${name}`);
    }
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
