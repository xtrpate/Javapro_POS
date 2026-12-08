const { withTransaction } = require('../config/db');
const categoryRepository = require('../repositories/categoryRepository');
const productRepository = require('../repositories/productRepository');
const { recordAudit } = require('./audit');

function notFound(entity) {
  return Object.assign(new Error(`${entity} not found`), { status: 404, code: 'NOT_FOUND' });
}
function publicCategory(row) {
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description,
    isActive: Boolean(row.is_active),
    ...(row.product_count !== undefined ? { productCount: Number(row.product_count) } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function publicProduct(row) {
  return {
    id: Number(row.id),
    categoryId: row.category_id == null ? null : Number(row.category_id),
    categoryName: row.category_name || null,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    description: row.description,
    unit: row.unit,
    costPrice: String(row.cost_price),
    sellingPrice: String(row.selling_price),
    stockQuantity: Number(row.stock_quantity),
    reorderLevel: Number(row.reorder_level),
    imageUrl: row.image_url,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function productInputFromRow(row) {
  return {
    categoryId: row.category_id == null ? null : Number(row.category_id),
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    description: row.description,
    unit: row.unit,
    costPrice: String(row.cost_price),
    sellingPrice: String(row.selling_price),
    reorderLevel: Number(row.reorder_level),
    imageUrl: row.image_url,
  };
}
async function listCategories(query) {
  const result = await categoryRepository.list({
    search: query.search,
    active:
      query.is_active === undefined
        ? -1
        : Number(query.is_active === '1' || query.is_active === 'true'),
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return {
    items: result.rows.map(publicCategory),
    page: query.page,
    limit: query.limit,
    total: result.total,
  };
}
async function getCategory(id) {
  const row = await categoryRepository.findById(id);
  if (!row) throw notFound('Category');
  return publicCategory(row);
}
async function createCategory(input, actorId, req) {
  return withTransaction(async (connection) => {
    const id = await categoryRepository.insert(input, connection);
    const created = publicCategory(await categoryRepository.findById(id, connection));
    await recordAudit({
      userId: actorId,
      action: 'category.created',
      entityType: 'category',
      entityId: id,
      newValues: created,
      description: 'Category created',
      req,
      connection,
    });
    return created;
  });
}
async function updateCategory(id, input, actorId, req) {
  return withTransaction(async (connection) => {
    const row = await categoryRepository.findById(id, connection, true);
    if (!row) throw notFound('Category');
    const previous = publicCategory(row);
    const next = {
      name: input.name ?? row.name,
      description: input.description === undefined ? row.description : input.description,
    };
    await categoryRepository.update(id, next, connection);
    const updated = publicCategory(await categoryRepository.findById(id, connection));
    await recordAudit({
      userId: actorId,
      action: 'category.updated',
      entityType: 'category',
      entityId: id,
      oldValues: previous,
      newValues: updated,
      description: 'Category updated',
      req,
      connection,
    });
    return updated;
  });
}
async function setCategoryStatus(id, isActive, actorId, req) {
  return withTransaction(async (connection) => {
    const row = await categoryRepository.findById(id, connection, true);
    if (!row) throw notFound('Category');
    const previous = publicCategory(row);
    await categoryRepository.updateStatus(id, isActive, connection);
    const updated = publicCategory(await categoryRepository.findById(id, connection));
    await recordAudit({
      userId: actorId,
      action: 'category.status_changed',
      entityType: 'category',
      entityId: id,
      oldValues: previous,
      newValues: updated,
      description: isActive ? 'Category activated' : 'Category deactivated',
      req,
      connection,
    });
    return updated;
  });
}

async function listProducts(query) {
  const result = await productRepository.list({
    search: query.search,
    active:
      query.is_active === undefined
        ? -1
        : Number(query.is_active === '1' || query.is_active === 'true'),
    categoryId: query.categoryId,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return {
    items: result.rows.map(publicProduct),
    page: query.page,
    limit: query.limit,
    total: result.total,
  };
}
async function getProduct(id) {
  const row = await productRepository.findById(id);
  if (!row) throw notFound('Product');
  return publicProduct(row);
}
async function createProduct(input, actorId, req) {
  return withTransaction(async (connection) => {
    const id = await productRepository.insert(input, connection);
    const created = publicProduct(await productRepository.findById(id, connection));
    await recordAudit({
      userId: actorId,
      action: 'product.created',
      entityType: 'product',
      entityId: id,
      newValues: created,
      description: 'Product created',
      req,
      connection,
    });
    return created;
  });
}
async function updateProduct(id, input, actorId, req) {
  return withTransaction(async (connection) => {
    const row = await productRepository.findById(id, connection, true);
    if (!row) throw notFound('Product');
    const previous = publicProduct(row);
    const next = { ...productInputFromRow(row), ...input };
    await productRepository.update(id, next, connection);
    const updated = publicProduct(await productRepository.findById(id, connection));
    await recordAudit({
      userId: actorId,
      action: 'product.updated',
      entityType: 'product',
      entityId: id,
      oldValues: previous,
      newValues: updated,
      description: 'Product updated',
      req,
      connection,
    });
    return updated;
  });
}
async function setProductStatus(id, isActive, actorId, req) {
  return withTransaction(async (connection) => {
    const row = await productRepository.findById(id, connection, true);
    if (!row) throw notFound('Product');
    const previous = publicProduct(row);
    await productRepository.updateStatus(id, isActive, connection);
    const updated = publicProduct(await productRepository.findById(id, connection));
    await recordAudit({
      userId: actorId,
      action: 'product.status_changed',
      entityType: 'product',
      entityId: id,
      oldValues: previous,
      newValues: updated,
      description: isActive ? 'Product activated' : 'Product deactivated',
      req,
      connection,
    });
    return updated;
  });
}

module.exports = {
  listCategories,
  getCategory,
  createCategory,
  updateCategory,
  setCategoryStatus,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  setProductStatus,
};
