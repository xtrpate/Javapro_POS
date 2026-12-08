const path = require('node:path');
const fs = require('node:fs');

const migrationFile = path.resolve(__dirname, '../../database/migrations/001_initial_schema.sql');

function splitDefinitions(body) {
  const parts = [];
  let start = 0;
  let depth = 0;
  let quote = null;
  for (let index = 0; index < body.length; index += 1) {
    const character = body[index];
    if (quote) {
      if (character === quote && body[index - 1] !== '\\') quote = null;
      continue;
    }
    if (character === "'" || character === '"' || character === '`') quote = character;
    else if (character === '(') depth += 1;
    else if (character === ')') depth -= 1;
    else if (character === ',' && depth === 0) {
      parts.push(body.slice(start, index).trim());
      start = index + 1;
    }
  }
  const last = body.slice(start).trim();
  if (last) parts.push(last);
  return parts;
}

function normalize(value) {
  return String(value ?? '')
    .toLowerCase()
    .replaceAll('`', '')
    .replace(/\s+/g, '')
    .replace(/^\((.*)\)$/, '$1');
}

function normalizeDefault(value) {
  if (value == null) return null;
  let normalized = String(value).trim();
  if (normalized.startsWith("'") && normalized.endsWith("'"))
    normalized = normalized.slice(1, -1).replaceAll("''", "'");
  return normalize(normalized);
}

function parseSchema(sql) {
  const tables = new Map();
  const expression =
    /CREATE TABLE\s+`([^`]+)`\s*\(([\s\S]*?)\)\s*ENGINE=([A-Za-z0-9_]+)\s+DEFAULT CHARSET=([A-Za-z0-9_]+)\s+COLLATE=([A-Za-z0-9_]+)/gi;
  for (const match of sql.matchAll(expression)) {
    const [, tableName, body, engine, charset, collation] = match;
    const table = {
      engine,
      charset,
      collation,
      columns: new Map(),
      indexes: new Map(),
      foreignKeys: new Map(),
      checks: [],
    };
    for (const definition of splitDefinitions(body)) {
      let columnMatch = definition.match(
        /^`([^`]+)`\s+([a-z]+(?:\s*\([^)]*\))?(?:\s+unsigned)?)([\s\S]*)$/i,
      );
      if (columnMatch) {
        const [, name, type, rest] = columnMatch;
        const defaultMatch = rest.match(
          /\bDEFAULT\s+('(?:''|[^'])*'|current_timestamp(?:\(\d*\))?|null|[+-]?\d+(?:\.\d+)?)/i,
        );
        const charsetMatch = rest.match(/\bCHARACTER SET\s+([a-z0-9_]+)/i);
        const collationMatch = rest.match(/\bCOLLATE\s+([a-z0-9_]+)/i);
        table.columns.set(name, {
          type: normalize(type),
          nullable: !/\bNOT NULL\b/i.test(rest),
          default: defaultMatch ? normalizeDefault(defaultMatch[1]) : null,
          autoIncrement: /\bAUTO_INCREMENT\b/i.test(rest),
          onUpdate: (rest.match(/\bON UPDATE\s+([a-z_]+(?:\(\d*\))?)/i) || [])[1] || null,
          charset: charsetMatch?.[1]?.toLowerCase() || null,
          collation: collationMatch?.[1]?.toLowerCase() || null,
        });
        for (const check of rest.matchAll(/CHECK\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/gi))
          table.checks.push(normalize(check[1]));
        continue;
      }

      const primary = definition.match(/^PRIMARY KEY\s*\(([^)]+)\)/i);
      const index = definition.match(/^(UNIQUE\s+)?KEY\s+`([^`]+)`\s*\(([^)]+)\)/i);
      if (primary || index) {
        const name = primary ? 'PRIMARY' : index[2];
        const columnText = primary ? primary[1] : index[3];
        const columns = [...columnText.matchAll(/`([^`]+)`/g)].map((item) => item[1]);
        table.indexes.set(name, { unique: Boolean(primary || index[1]), columns });
        continue;
      }

      const foreignKey = definition.match(
        /^CONSTRAINT\s+`([^`]+)`\s+FOREIGN KEY\s*\(`([^`]+)`\)\s+REFERENCES\s+`([^`]+)`\s*\(`([^`]+)`\)([\s\S]*)/i,
      );
      if (foreignKey) {
        table.foreignKeys.set(foreignKey[1], {
          column: foreignKey[2],
          referencedTable: foreignKey[3],
          referencedColumn: foreignKey[4],
          deleteRule:
            (foreignKey[5].match(/ON DELETE\s+(CASCADE|SET NULL|RESTRICT|NO ACTION)/i) ||
              [])[1]?.toUpperCase() || 'RESTRICT',
          updateRule:
            (foreignKey[5].match(/ON UPDATE\s+(CASCADE|SET NULL|RESTRICT|NO ACTION)/i) ||
              [])[1]?.toUpperCase() || 'RESTRICT',
        });
        continue;
      }
      const check =
        definition.match(/^CONSTRAINT\s+`[^`]+`\s+CHECK\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/i) ||
        definition.match(/^CHECK\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/i);
      if (check) table.checks.push(normalize(check[1]));
    }
    tables.set(tableName, table);
  }
  return tables;
}

async function compareSchema(connection) {
  const sql = fs.readFileSync(migrationFile, 'utf8');
  const expectedTables = parseSchema(sql);
  // The initial schema remains immutable. Apply known additive migration metadata
  // to the expected model only after that migration is recorded as applied.
  const [ledger] = await connection.query(
    `SELECT COUNT(*) AS found FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'schema_migrations'`,
  );
  if (Number(ledger[0]?.found) > 0) {
    const [applied] = await connection.query(
      'SELECT filename FROM schema_migrations WHERE filename=?',
      ['003_inventory_idempotency.sql'],
    );
    if (applied.length) {
      const movements = expectedTables.get('stock_movements');
      movements.columns.set('idempotency_key', {
        type: 'varchar(100)',
        nullable: true,
        default: null,
        autoIncrement: false,
        onUpdate: null,
        charset: null,
        collation: null,
      });
      movements.indexes.set('uq_stock_movements_idempotency_key', {
        unique: true,
        columns: ['idempotency_key'],
      });
    }
  }
  const differences = [];
  const [actualTables] = await connection.query(
    `SELECT TABLE_NAME AS name, ENGINE AS engine, TABLE_COLLATION AS collation_name
     FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
       AND TABLE_NAME NOT IN ('schema_migrations', 'sessions')`,
  );
  const actualNames = new Set(actualTables.map((table) => table.name));
  for (const name of expectedTables.keys())
    if (!actualNames.has(name)) differences.push(`Missing table ${name}`);
  for (const table of actualTables)
    if (!expectedTables.has(table.name)) differences.push(`Unexpected table ${table.name}`);

  for (const [name, expected] of expectedTables) {
    if (!actualNames.has(name)) continue;
    const actualTable = actualTables.find((table) => table.name === name);
    if (normalize(actualTable.engine) !== normalize(expected.engine))
      differences.push(`${name}: engine expected ${expected.engine}, found ${actualTable.engine}`);
    if (normalize(actualTable.collation_name) !== normalize(expected.collation))
      differences.push(
        `${name}: collation expected ${expected.charset}_${expected.collation}, found ${actualTable.collation_name}`,
      );

    const [columns] = await connection.query(
      `SELECT COLUMN_NAME AS name, COLUMN_TYPE AS type, IS_NULLABLE AS nullable,
              COLUMN_DEFAULT AS default_value, EXTRA AS extra, CHARACTER_SET_NAME AS charset_name,
              COLLATION_NAME AS collation_name
       FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`,
      [name],
    );
    const actualColumns = new Map(columns.map((column) => [column.name, column]));
    for (const [columnName, columnSpec] of expected.columns) {
      const actual = actualColumns.get(columnName);
      if (!actual) {
        differences.push(`${name}.${columnName}: missing column`);
        continue;
      }
      if (normalize(actual.type) !== columnSpec.type)
        differences.push(
          `${name}.${columnName}: type expected ${columnSpec.type}, found ${actual.type}`,
        );
      if ((actual.nullable === 'YES') !== columnSpec.nullable)
        differences.push(`${name}.${columnName}: nullability differs`);
      if (normalizeDefault(actual.default_value) !== columnSpec.default)
        differences.push(`${name}.${columnName}: default differs`);
      if (
        Boolean(actual.extra.toLowerCase().includes('auto_increment')) !== columnSpec.autoIncrement
      )
        differences.push(`${name}.${columnName}: auto-increment differs`);
      const update = (actual.extra.match(/on update ([a-z_]+(?:\(\d*\))?)/i) || [])[1] || null;
      if (normalize(update) !== normalize(columnSpec.onUpdate))
        differences.push(`${name}.${columnName}: ON UPDATE differs`);
      if (columnSpec.charset && actual.charset_name?.toLowerCase() !== columnSpec.charset)
        differences.push(`${name}.${columnName}: character set differs`);
      if (columnSpec.collation && actual.collation_name?.toLowerCase() !== columnSpec.collation)
        differences.push(`${name}.${columnName}: collation differs`);
    }
    for (const columnName of actualColumns.keys())
      if (!expected.columns.has(columnName))
        differences.push(`${name}.${columnName}: unexpected column`);

    const [indexes] = await connection.query(
      `SELECT INDEX_NAME AS name, NON_UNIQUE AS non_unique, SEQ_IN_INDEX AS sequence_number,
              COLUMN_NAME AS column_name
       FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
       ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
      [name],
    );
    const actualIndexes = new Map();
    for (const index of indexes) {
      if (!actualIndexes.has(index.name))
        actualIndexes.set(index.name, { unique: Number(index.non_unique) === 0, columns: [] });
      actualIndexes.get(index.name).columns.push(index.column_name);
    }
    for (const [indexName, spec] of expected.indexes) {
      const actual = actualIndexes.get(indexName);
      if (
        !actual ||
        actual.unique !== spec.unique ||
        actual.columns.join(',') !== spec.columns.join(',')
      )
        differences.push(`${name}: index ${indexName} differs or is missing`);
    }
    for (const indexName of actualIndexes.keys())
      if (!expected.indexes.has(indexName))
        differences.push(`${name}: unexpected index ${indexName}`);

    const [foreignKeys] = await connection.query(
      `SELECT k.CONSTRAINT_NAME AS name, k.COLUMN_NAME AS column_name,
              k.REFERENCED_TABLE_NAME AS referenced_table, k.REFERENCED_COLUMN_NAME AS referenced_column,
              r.DELETE_RULE AS delete_rule, r.UPDATE_RULE AS update_rule
       FROM information_schema.KEY_COLUMN_USAGE k
       JOIN information_schema.REFERENTIAL_CONSTRAINTS r
        ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME
       WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME = ? AND k.REFERENCED_TABLE_NAME IS NOT NULL`,
      [name],
    );
    const actualForeignKeys = new Map(foreignKeys.map((fk) => [fk.name, fk]));
    for (const [fkName, spec] of expected.foreignKeys) {
      const actual = actualForeignKeys.get(fkName);
      if (
        !actual ||
        actual.column_name !== spec.column ||
        actual.referenced_table !== spec.referencedTable ||
        actual.referenced_column !== spec.referencedColumn ||
        actual.delete_rule !== spec.deleteRule ||
        actual.update_rule !== spec.updateRule
      )
        differences.push(`${name}: foreign key ${fkName} differs or is missing`);
    }
    for (const fkName of actualForeignKeys.keys())
      if (!expected.foreignKeys.has(fkName))
        differences.push(`${name}: unexpected foreign key ${fkName}`);

    const [checks] = await connection.query(
      `SELECT cc.CHECK_CLAUSE AS clause FROM information_schema.CHECK_CONSTRAINTS cc
       JOIN information_schema.TABLE_CONSTRAINTS tc
         ON tc.CONSTRAINT_SCHEMA=cc.CONSTRAINT_SCHEMA AND tc.TABLE_NAME=cc.TABLE_NAME
          AND tc.CONSTRAINT_NAME=cc.CONSTRAINT_NAME
       WHERE tc.TABLE_SCHEMA = DATABASE() AND tc.TABLE_NAME = ? AND tc.CONSTRAINT_TYPE = 'CHECK'`,
      [name],
    );
    const expectedChecks = [...expected.checks].sort();
    const actualChecks = checks.map((check) => normalize(check.clause)).sort();
    if (expectedChecks.join('|') !== actualChecks.join('|'))
      differences.push(
        `${name}: CHECK constraints differ (expected ${expectedChecks.length}, found ${actualChecks.length})`,
      );
  }
  return { expectedTableNames: [...expectedTables.keys()], differences };
}

module.exports = { compareSchema, parseSchema };
