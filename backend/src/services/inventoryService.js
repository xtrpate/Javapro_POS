const { withTransaction, pool } = require('../config/db');
const repository = require('../repositories/inventoryRepository');
const { recordAudit } = require('./audit');

const UINT_MAX = 4294967295;
const MAX_DELTA = 2147483647;
function fail(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}
function toProduct(row) {
  const quantity = Number(row.stock_quantity);
  const reorderLevel = Number(row.reorder_level);
  return {
    id: Number(row.id),
    categoryId: row.category_id == null ? null : Number(row.category_id),
    categoryName: row.category_name || null,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    unit: row.unit,
    stockQuantity: quantity,
    reorderLevel,
    isActive: Boolean(row.is_active),
    stockStatus:
      quantity === 0 ? 'OUT_OF_STOCK' : quantity <= reorderLevel ? 'LOW_STOCK' : 'IN_STOCK',
    updatedAt: row.updated_at,
  };
}
function toMovement(row) {
  return {
    id: String(row.id),
    productId: Number(row.product_id),
    userId: Number(row.user_id),
    movementType: row.movement_type,
    quantityChange: Number(row.quantity_change),
    previousStock: Number(row.previous_stock),
    newStock: Number(row.new_stock),
    referenceNumber: row.reference_number,
    reason: row.reason,
    createdAt: row.created_at,
    ...(row.sku ? { sku: row.sku, productName: row.product_name } : {}),
    ...(row.username ? { username: row.username } : {}),
  };
}
function pageResult(result, query) {
  return {
    items: result.rows.map(toProduct),
    page: query.page,
    limit: query.limit,
    total: result.total,
  };
}
async function listInventory(query) {
  const active =
    query.is_active === undefined
      ? 1
      : Number(query.is_active === '1' || query.is_active === 'true');
  const result = await repository.list({
    ...query,
    active,
    offset: (query.page - 1) * query.limit,
  });
  return pageResult(result, query);
}
async function listStatus(status, query) {
  const active =
    query.is_active === undefined
      ? 1
      : Number(query.is_active === '1' || query.is_active === 'true');
  const result = await repository.list({
    ...query,
    status,
    active,
    offset: (query.page - 1) * query.limit,
  });
  return pageResult(result, query);
}
async function getInventoryProduct(id) {
  const row = await repository.findProduct(id);
  if (!row) throw fail(404, 'NOT_FOUND', 'Product not found');
  return toProduct(row);
}
async function getMovements(query) {
  const result = await repository.listMovements({
    ...query,
    offset: (query.page - 1) * query.limit,
  });
  return {
    items: result.rows.map(toMovement),
    page: query.page,
    limit: query.limit,
    total: result.total,
  };
}
async function getProductMovements(productId, query) {
  const product = await repository.findProduct(productId);
  if (!product) throw fail(404, 'NOT_FOUND', 'Product not found');
  const result = await repository.listMovements({
    ...query,
    productId,
    offset: (query.page - 1) * query.limit,
  });
  return {
    product: toProduct(product),
    items: result.rows.map(toMovement),
    page: query.page,
    limit: query.limit,
    total: result.total,
  };
}
function sameRequest(movement, input, actorId) {
  const delta =
    (input.movementType === 'adjustment' && input.direction === 'decrease') ||
    input.movementType === 'stock_out'
      ? -input.quantity
      : input.quantity;
  return (
    Number(movement.product_id) === input.productId &&
    Number(movement.user_id) === Number(actorId) &&
    movement.movement_type === input.movementType &&
    Number(movement.quantity_change) === delta &&
    movement.reason === input.reason &&
    (movement.reference_number || null) === (input.referenceNumber || null)
  );
}
async function applyAdjustment(connection, input, actorId, req) {
  const duplicate = await repository.findMovementByKey(input.idempotencyKey, connection);
  if (duplicate) {
    if (!sameRequest(duplicate, input, actorId))
      throw fail(
        409,
        'IDEMPOTENCY_CONFLICT',
        'This idempotency key was already used for a different request',
      );
    return { movement: toMovement(duplicate), duplicate: true };
  }
  const product = await repository.findProduct(input.productId, connection, true);
  if (!product) throw fail(404, 'NOT_FOUND', 'Product not found');
  const previous = Number(product.stock_quantity);
  if (input.movementType === 'opening_stock' && previous !== 0)
    throw fail(
      409,
      'OPENING_STOCK_EXISTS',
      'Opening stock can only be recorded when current stock is zero',
    );
  const negative =
    input.movementType === 'stock_out' ||
    (input.movementType === 'adjustment' && input.direction === 'decrease');
  const delta = negative ? -input.quantity : input.quantity;
  const next = previous + delta;
  if (next < 0) throw fail(409, 'INSUFFICIENT_STOCK', 'The operation would make stock negative');
  if (next > UINT_MAX || Math.abs(delta) > MAX_DELTA)
    throw fail(422, 'STOCK_LIMIT', 'The resulting stock exceeds the supported quantity range');
  await repository.updateStock(product.id, next, connection);
  const movementId = await repository.insertMovement(
    {
      productId: product.id,
      userId: actorId,
      movementType: input.movementType,
      delta,
      previousStock: previous,
      newStock: next,
      referenceNumber: input.referenceNumber || null,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey,
    },
    connection,
  );
  const action =
    input.movementType === 'opening_stock'
      ? 'OPENING_STOCK_RECORDED'
      : input.movementType === 'stock_in'
        ? 'STOCK_IN'
        : input.movementType === 'stock_out'
          ? 'STOCK_OUT'
          : 'STOCK_ADJUSTED';
  await recordAudit({
    userId: actorId,
    action,
    entityType: 'product',
    entityId: product.id,
    oldValues: { stockQuantity: previous },
    newValues: {
      movementId: String(movementId),
      movementType: input.movementType,
      quantityChange: delta,
      previousStock: previous,
      newStock: next,
      reason: input.reason,
    },
    description: `${action.replaceAll('_', ' ').toLowerCase()} for ${product.sku}`,
    req,
    connection,
  });
  return {
    movement: {
      id: String(movementId),
      productId: Number(product.id),
      userId: Number(actorId),
      movementType: input.movementType,
      quantityChange: delta,
      previousStock: previous,
      newStock: next,
      referenceNumber: input.referenceNumber || null,
      reason: input.reason,
    },
    duplicate: false,
  };
}
async function createAdjustment(input, actorId, req) {
  try {
    if (!(await repository.hasIdempotencySupport()))
      throw fail(
        503,
        'INVENTORY_MIGRATION_REQUIRED',
        'Inventory adjustments are unavailable until the reviewed inventory migration is applied',
      );
    return await withTransaction((connection) => applyAdjustment(connection, input, actorId, req));
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    const existing = await repository.findMovementByKey(input.idempotencyKey, pool);
    if (existing && sameRequest(existing, input, actorId))
      return { movement: toMovement(existing), duplicate: true };
    if (existing)
      throw fail(
        409,
        'IDEMPOTENCY_CONFLICT',
        'This idempotency key was already used for a different request',
      );
    throw error;
  }
}
module.exports = {
  listInventory,
  listStatus,
  getInventoryProduct,
  getMovements,
  getProductMovements,
  createAdjustment,
  applyAdjustment,
  toProduct,
  toMovement,
};
