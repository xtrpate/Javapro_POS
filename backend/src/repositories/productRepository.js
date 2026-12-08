const { pool } = require('../config/db');

const SELECT_FIELDS = `p.id,p.category_id,p.sku,p.barcode,p.name,p.description,p.unit,p.cost_price,p.selling_price,
  p.stock_quantity,p.reorder_level,p.image_url,p.is_active,p.created_at,p.updated_at,c.name AS category_name`;
function buildFilters({ search, active, categoryId }) {
  const clauses = [
    '(? = "" OR p.sku LIKE ? OR p.barcode LIKE ? OR p.name LIKE ? OR p.description LIKE ?)',
    '(? < 0 OR p.is_active = ?)',
  ];
  const params = [
    search,
    `%${search}%`,
    `%${search}%`,
    `%${search}%`,
    `%${search}%`,
    active,
    active,
  ];
  clauses.push('(? = 0 OR p.category_id = ?)');
  params.push(categoryId || 0, categoryId || 0);
  return { where: clauses.join(' AND '), params };
}
async function list({ search, active, categoryId, limit, offset }, executor = pool) {
  const { where, params } = buildFilters({ search, active, categoryId });
  const [countRows] = await executor.execute(
    `SELECT COUNT(*) AS total FROM products p WHERE ${where}`,
    params,
  );
  const [rows] = await executor.execute(
    `SELECT ${SELECT_FIELDS} FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE ${where} ORDER BY p.name,p.id LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return { rows, total: Number(countRows[0].total) };
}
async function findById(id, executor = pool, lock = false) {
  const [rows] = await executor.execute(
    `SELECT ${SELECT_FIELDS} FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.id=?${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  return rows[0] || null;
}
async function ensureCategory(categoryId, executor) {
  if (categoryId === null) return;
  const [rows] = await executor.execute('SELECT id FROM categories WHERE id=?', [categoryId]);
  if (!rows.length)
    throw Object.assign(new Error('Category not found'), { status: 400, code: 'INVALID_CATEGORY' });
}
async function insert(input, executor) {
  await ensureCategory(input.categoryId, executor);
  const [result] = await executor.execute(
    `INSERT INTO products (category_id,sku,barcode,name,description,unit,cost_price,selling_price,reorder_level,image_url,is_active)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [
      input.categoryId,
      input.sku,
      input.barcode,
      input.name,
      input.description,
      input.unit,
      input.costPrice,
      input.sellingPrice,
      input.reorderLevel,
      input.imageUrl,
      input.isActive,
    ],
  );
  return result.insertId;
}
async function update(id, input, executor) {
  await ensureCategory(input.categoryId, executor);
  await executor.execute(
    `UPDATE products SET category_id=?,sku=?,barcode=?,name=?,description=?,unit=?,cost_price=?,selling_price=?,reorder_level=?,image_url=? WHERE id=?`,
    [
      input.categoryId,
      input.sku,
      input.barcode,
      input.name,
      input.description,
      input.unit,
      input.costPrice,
      input.sellingPrice,
      input.reorderLevel,
      input.imageUrl,
      id,
    ],
  );
}
async function updateStatus(id, isActive, executor) {
  await executor.execute('UPDATE products SET is_active=? WHERE id=?', [isActive, id]);
}

module.exports = { list, findById, insert, update, updateStatus };
