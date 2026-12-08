const { pool } = require('../config/db');

async function list({ search, active, limit, offset }, executor = pool) {
  const filters = [
    '(? = "" OR c.name LIKE ? OR c.description LIKE ?)',
    '(? < 0 OR c.is_active = ?)',
  ];
  const params = [search, `%${search}%`, `%${search}%`, active, active];
  const [countRows] = await executor.execute(
    `SELECT COUNT(*) AS total FROM categories c WHERE ${filters.join(' AND ')}`,
    params,
  );
  const [rows] = await executor.execute(
    `SELECT c.id,c.name,c.description,c.is_active,c.created_at,c.updated_at,COUNT(p.id) AS product_count
     FROM categories c LEFT JOIN products p ON p.category_id=c.id
     WHERE ${filters.join(' AND ')} GROUP BY c.id ORDER BY c.name,c.id LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return { rows, total: Number(countRows[0].total) };
}
async function findById(id, executor = pool, lock = false) {
  const [rows] = await executor.execute(
    `SELECT id,name,description,is_active,created_at,updated_at FROM categories WHERE id=?${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  return rows[0] || null;
}
async function insert(input, executor) {
  const [result] = await executor.execute(
    'INSERT INTO categories (name,description,is_active) VALUES (?,?,?)',
    [input.name, input.description, input.isActive],
  );
  return result.insertId;
}
async function update(id, input, executor) {
  await executor.execute('UPDATE categories SET name=?,description=? WHERE id=?', [
    input.name,
    input.description,
    id,
  ]);
}
async function updateStatus(id, isActive, executor) {
  await executor.execute('UPDATE categories SET is_active=? WHERE id=?', [isActive, id]);
}

module.exports = { list, findById, insert, update, updateStatus };
