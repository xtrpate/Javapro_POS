const expectedTables = [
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
const expectedForeignKeys = [
  ['users', 'role_id', 'roles', 'id'],
  ['products', 'category_id', 'categories', 'id'],
  ['sales', 'user_id', 'users', 'id'],
  ['sale_items', 'sale_id', 'sales', 'id'],
  ['sale_items', 'product_id', 'products', 'id'],
  ['payments', 'sale_id', 'sales', 'id'],
  ['stock_movements', 'product_id', 'products', 'id'],
  ['stock_movements', 'user_id', 'users', 'id'],
  ['stock_movements', 'sale_id', 'sales', 'id'],
  ['audit_logs', 'user_id', 'users', 'id'],
];

function report(label, value) {
  console.log(`${label}: ${value}`);
}

async function main() {
  const { pool } = require('../src/config/db');
  let failed = false;
  try {
    const [[server]] = await pool.query(
      'SELECT VERSION() AS version, @@version_comment AS product, DATABASE() AS database_name',
    );
    report('Connection', 'OK');
    report('Server type', server.product);
    report('Server version', server.version);
    report('Selected database', server.database_name);

    const [tables] = await pool.query(
      `SELECT TABLE_NAME AS name, ENGINE AS engine, TABLE_COLLATION AS collation_name
       FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY TABLE_NAME`,
    );
    const tableNames = tables.map((table) => table.name);
    const missing = expectedTables.filter((name) => !tableNames.includes(name));
    const unexpected = tableNames.filter(
      (name) => !expectedTables.includes(name) && !['schema_migrations', 'sessions'].includes(name),
    );
    report('Expected application tables', expectedTables.length);
    report(
      'Actual application tables found',
      `${tableNames.filter((name) => expectedTables.includes(name)).length}: ${tableNames.filter((name) => expectedTables.includes(name)).join(', ') || 'none'}`,
    );
    report('Missing tables', missing.join(', ') || 'none');
    report('Unexpected tables', unexpected.join(', ') || 'none');
    report(
      'Table engine/collation',
      tables.map((table) => `${table.name}=${table.engine}/${table.collation_name}`).join('; ') ||
        'none',
    );
    if (missing.length) failed = true;

    const [foreignKeys] = await pool.query(
      `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name,
              REFERENCED_TABLE_NAME AS referenced_table, REFERENCED_COLUMN_NAME AS referenced_column
       FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL`,
    );
    const fkSet = new Set(
      foreignKeys.map((fk) =>
        [fk.table_name, fk.column_name, fk.referenced_table, fk.referenced_column].join(':'),
      ),
    );
    const missingFks = expectedForeignKeys.filter((fk) => !fkSet.has(fk.join(':')));
    report('Expected foreign key relationships', expectedForeignKeys.length);
    report(
      'Missing foreign key relationships',
      missingFks.map((fk) => fk.join('.')).join(', ') || 'none',
    );
    if (missingFks.length) failed = true;

    let roleNames = [];
    if (tableNames.includes('roles')) {
      const [roles] = await pool.query(
        "SELECT name FROM roles WHERE name IN ('admin', 'cashier') ORDER BY name",
      );
      roleNames = roles.map((role) => role.name);
    }
    const rolesValid = ['admin', 'cashier'].every((name) => roleNames.includes(name));
    report(
      'Required roles (admin, cashier)',
      rolesValid ? 'present' : `missing; found ${roleNames.join(', ') || 'none'}`,
    );
    if (!rolesValid) failed = true;

    const { compareSchema } = require('./schema-validator');
    const comparison = await compareSchema(pool);
    if (comparison.differences.length) {
      report('Full schema comparison', 'FAILED');
      for (const difference of comparison.differences) console.log(`  - ${difference}`);
      failed = true;
    } else {
      report('Full schema comparison', 'matches the checked-in initial migration');
    }

    const [migrationTable] = await pool.query(
      `SELECT COUNT(*) AS found FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'schema_migrations'`,
    );
    report(
      'Migration status',
      Number(migrationTable[0].found) > 0
        ? 'metadata table present; run db:status for details'
        : 'not baselined (metadata table absent)',
    );
    report('Schema verification', failed ? 'FAILED' : 'passed');
    if (failed) process.exitCode = 1;
  } catch (error) {
    report('Connection', 'FAILED');
    report('Safe error', error.code || 'DATABASE_CHECK_FAILED');
    process.exitCode = 1;
  } finally {
    const { pool } = require('../src/config/db');
    await pool.end();
  }
}

main();
