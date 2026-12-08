const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const migrationDirectory = path.resolve(__dirname, '../../database/migrations');
const migrationTable = 'schema_migrations';
const lockName = 'javapro_pos:migrations';
const businessTables = [
  'roles',
  'users',
  'categories',
  'products',
  'sales',
  'sale_items',
  'payments',
  'stock_movements',
  'audit_logs',
];

function listMigrations() {
  return fs
    .readdirSync(migrationDirectory)
    .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
    .sort((left, right) => left.localeCompare(right, 'en', { numeric: true }));
}

function checksum(contents) {
  return crypto.createHash('sha256').update(contents).digest('hex');
}

async function createMigrationConnection() {
  const config = require('../src/config/env');
  const user = process.env.DB_MIGRATION_USER;
  const password = process.env.DB_MIGRATION_PASSWORD;
  if (!user || !password)
    throw new Error('Set DB_MIGRATION_USER and DB_MIGRATION_PASSWORD for migration commands.');
  const mysql = require('mysql2/promise');
  return mysql.createConnection({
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
}

async function readApplied(connection) {
  const [tables] = await connection.query(
    `SELECT COUNT(*) AS found FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [migrationTable],
  );
  if (Number(tables[0].found) === 0) return new Map();
  const [rows] = await connection.query(`SELECT filename, checksum FROM ${migrationTable}`);
  return new Map(rows.map((row) => [row.filename, row.checksum]));
}

async function main() {
  const command = process.argv[2] || 'status';
  if (!['status', 'migrate', 'baseline'].includes(command))
    throw new Error('Usage: migrate.js <status|migrate|baseline>');
  const files = listMigrations();
  const sources = new Map(
    files.map((name) => [name, fs.readFileSync(path.join(migrationDirectory, name), 'utf8')]),
  );
  let connection;
  let lockAcquired = false;
  try {
    connection = await createMigrationConnection();
    const applied = await readApplied(connection);
    for (const [name, contents] of sources) {
      if (applied.has(name) && applied.get(name) !== checksum(contents)) {
        throw new Error(
          `Applied migration checksum mismatch: ${name}. Restore the applied file or create a corrective migration.`,
        );
      }
    }
    const pending = files.filter((name) => !applied.has(name));
    if (command === 'status') {
      console.log(`Applied migrations: ${applied.size}`);
      for (const name of applied.keys()) console.log(`  applied ${name}`);
      console.log(`Pending migrations: ${pending.length}`);
      for (const name of pending) console.log(`  pending ${name}`);
      if (!files.length)
        console.log(
          'No migration SQL files found. The initial schema is pending a verified structure export.',
        );
      return;
    }

    if (command === 'baseline') {
      const [[lock]] = await connection.query('SELECT GET_LOCK(?, 10) AS acquired', [lockName]);
      if (lock.acquired !== 1) throw new Error('Could not acquire the database migration lock.');
      lockAcquired = true;
      const initial = '001_initial_schema.sql';
      if (!sources.has(initial))
        throw new Error('Initial migration file is missing. No metadata was written.');
      if (applied.size)
        throw new Error(
          'Migration metadata already exists. Use db:status; refusing to baseline over existing history.',
        );
      const { compareSchema } = require('./schema-validator');
      const comparison = await compareSchema(connection);
      if (comparison.differences.length) {
        console.error('Schema drift detected; no migration metadata was written:');
        for (const difference of comparison.differences) console.error(`  - ${difference}`);
        throw new Error(
          'Existing schema does not match 001_initial_schema.sql. Review a corrective migration; no tables were changed.',
        );
      }
      const [roles] = await connection.query(
        "SELECT name FROM roles WHERE name IN ('admin', 'cashier')",
      );
      const roleNames = new Set(roles.map((role) => role.name));
      if (!roleNames.has('admin') || !roleNames.has('cashier'))
        throw new Error(
          'Both default roles must exist before baselining. No metadata was written.',
        );
      const [tables] = await connection.query(
        `SELECT COUNT(*) AS found FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [migrationTable],
      );
      if (Number(tables[0].found) > 0)
        throw new Error(
          'schema_migrations exists without a recognized initial baseline. Inspect it manually; no changes were made.',
        );
      await connection.query(
        `CREATE TABLE ${migrationTable} (
          filename VARCHAR(255) NOT NULL PRIMARY KEY,
          checksum CHAR(64) NOT NULL,
          executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`,
      );
      await connection.query(`INSERT INTO ${migrationTable} (filename, checksum) VALUES (?, ?)`, [
        initial,
        checksum(sources.get(initial)),
      ]);
      console.log(`Baselined ${initial}; schema comparison and role verification passed.`);
      return;
    }

    if (!files.length)
      throw new Error('No verified SQL migrations exist. Refusing to change the database.');
    const [[lock]] = await connection.query('SELECT GET_LOCK(?, 10) AS acquired', [lockName]);
    if (lock.acquired !== 1) throw new Error('Could not acquire the database migration lock.');
    lockAcquired = true;
    const [[existing]] = await connection.query(
      `SELECT COUNT(*) AS found FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
       AND TABLE_NAME IN (${businessTables.map(() => '?').join(',')})`,
      businessTables,
    );
    const [[allTables]] = await connection.query(
      `SELECT COUNT(*) AS found FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> ?`,
      [migrationTable],
    );
    const current = await readApplied(connection);
    const initialPending =
      files.includes('001_initial_schema.sql') && !current.has('001_initial_schema.sql');
    if (initialPending && existing.found) {
      const { compareSchema } = require('./schema-validator');
      const comparison = await compareSchema(connection);
      if (comparison.differences.length) {
        console.error('Existing application tables differ from the pending initial migration:');
        for (const difference of comparison.differences) console.error(`  - ${difference}`);
        throw new Error(
          'Refusing to apply 001_initial_schema.sql over existing tables. Review the differences; no tables were changed.',
        );
      }
      throw new Error(
        'Existing schema matches the initial migration. Run the explicit db:baseline command to register it; no schema changes were made.',
      );
    }
    if (initialPending && allTables.found)
      throw new Error(
        'Database contains tables but not the expected application schema. Refusing to migrate an unknown schema.',
      );
    await connection.query(
      `CREATE TABLE IF NOT EXISTS ${migrationTable} (
        filename VARCHAR(255) NOT NULL PRIMARY KEY,
        checksum CHAR(64) NOT NULL,
        executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`,
    );
    const refreshed = await readApplied(connection);
    for (const name of files) {
      if (refreshed.has(name)) continue;
      const contents = sources.get(name);
      try {
        await connection.query(contents);
        await connection.query(`INSERT INTO ${migrationTable} (filename, checksum) VALUES (?, ?)`, [
          name,
          checksum(contents),
        ]);
        console.log(`Applied ${name}`);
      } catch (error) {
        throw new Error(
          `Migration failed: ${name} (${error.code || 'SQL_ERROR'}). MySQL/MariaDB DDL may have partially applied; inspect the database before continuing.`,
          { cause: error },
        );
      }
    }
  } finally {
    if (connection && lockAcquired) {
      try {
        await connection.query('SELECT RELEASE_LOCK(?)', [lockName]);
      } catch {
        /* closing releases advisory locks */
      }
    }
    if (connection) await connection.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
