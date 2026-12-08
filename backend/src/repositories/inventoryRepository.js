const { pool } = require('../config/db');

const PRODUCT_FIELDS = `p.id,p.category_id,p.sku,p.barcode,p.name,p.unit,p.stock_quantity,p.reorder_level,p.is_active,p.updated_at,c.name AS category_name`;
function stockStatusSql(alias = 'p') {
  return `CASE WHEN ${alias}.stock_quantity=0 THEN 'OUT_OF_STOCK' WHEN ${alias}.stock_quantity<=${alias}.reorder_level THEN 'LOW_STOCK' ELSE 'IN_STOCK' END`;
}
async function list({ search, categoryId, status, active, limit, offset }, executor = pool) {
  const where = [
    '(? = "" OR p.sku LIKE ? OR p.barcode LIKE ? OR p.name LIKE ?)',
    '(? = 0 OR p.category_id = ?)',
    '(? < 0 OR p.is_active = ?)',
    `(? = '' OR ${stockStatusSql()} = ?)`,
  ];
  const params = [
    search,
    `%${search}%`,
    `%${search}%`,
    `%${search}%`,
    categoryId || 0,
    categoryId || 0,
    active,
    active,
    status || '',
    status || '',
  ];
  const clause = where.join(' AND ');
  const [counts] = await executor.execute(
    `SELECT COUNT(*) AS total FROM products p WHERE ${clause}`,
    params,
  );
  const [rows] = await executor.execute(
    `SELECT ${PRODUCT_FIELDS},${stockStatusSql()} AS stock_status FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE ${clause} ORDER BY p.name,p.id LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return { rows, total: Number(counts[0].total) };
}
async function findProduct(id, executor = pool, lock = false) {
  const [rows] = await executor.execute(
    `SELECT ${PRODUCT_FIELDS} FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.id=?${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  return rows[0] || null;
}
async function listMovements(filters, executor = pool) {
  const clauses = [
    '(? = 0 OR sm.product_id=?)',
    '(? = "" OR sm.movement_type=?)',
    '(? = 0 OR sm.user_id=?)',
    '(? = "" OR sm.created_at >= ?)',
    '(? = "" OR sm.created_at <= ?)',
  ];
  const toSqlDate = (value, endOfDay = false) => {
    if (!value) return '';
    if (value.length === 10) return `${value} ${endOfDay ? '23:59:59' : '00:00:00'}`;
    return value.replace('T', ' ').replace(/Z$/, '');
  };
  const from = toSqlDate(filters.from);
  const to = toSqlDate(filters.to, true);
  const params = [
    filters.productId || 0,
    filters.productId || 0,
    filters.movementType || '',
    filters.movementType || '',
    filters.userId || 0,
    filters.userId || 0,
    from,
    from,
    to,
    to,
  ];
  const where = clauses.join(' AND ');
  const [counts] = await executor.execute(
    `SELECT COUNT(*) AS total FROM stock_movements sm WHERE ${where}`,
    params,
  );
  const [rows] = await executor.execute(
    `SELECT sm.id,sm.product_id,sm.user_id,sm.movement_type,sm.quantity_change,sm.previous_stock,sm.new_stock,sm.reference_number,sm.reason,sm.created_at,p.sku,p.name AS product_name,u.username
     FROM stock_movements sm JOIN products p ON p.id=sm.product_id JOIN users u ON u.id=sm.user_id WHERE ${where} ORDER BY sm.created_at DESC,sm.id DESC LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset],
  );
  return { rows, total: Number(counts[0].total) };
}
async function findMovementByKey(key, executor = pool) {
  const [rows] = await executor.execute(
    'SELECT * FROM stock_movements WHERE idempotency_key=? LIMIT 1',
    [key],
  );
  return rows[0] || null;
}
async function hasIdempotencySupport(executor = pool) {
  const [rows] = await executor.execute(
    `SELECT COUNT(*) AS found FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='stock_movements' AND COLUMN_NAME='idempotency_key'`,
  );
  return Number(rows[0]?.found) === 1;
}
async function insertMovement(movement, executor) {
  const [result] = await executor.execute(
    `INSERT INTO stock_movements (product_id,user_id,movement_type,quantity_change,previous_stock,new_stock,reference_number,reason,idempotency_key)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      movement.productId,
      movement.userId,
      movement.movementType,
      movement.delta,
      movement.previousStock,
      movement.newStock,
      movement.referenceNumber,
      movement.reason,
      movement.idempotencyKey,
    ],
  );
  return result.insertId;
}
async function updateStock(productId, stock, executor) {
  await executor.execute('UPDATE products SET stock_quantity=? WHERE id=?', [stock, productId]);
}
module.exports = {
  list,
  findProduct,
  listMovements,
  findMovementByKey,
  hasIdempotencySupport,
  insertMovement,
  updateStock,
  stockStatusSql,
};
