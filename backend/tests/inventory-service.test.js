const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');

const dbPath = require.resolve('../src/config/db');
const repositoryPath = require.resolve('../src/repositories/inventoryRepository');
const auditPath = require.resolve('../src/services/audit');
const originals = new Map(
  [dbPath, repositoryPath, auditPath].map((path) => [path, require.cache[path]]),
);

let product;
let movements;
let audits;
let auditFails;
let locked;
let nextId;
let idempotencySupport;
const fakeRepository = {
  async list(args) {
    return { rows: [], total: 0, args };
  },
  async findProduct(id, _connection, lock) {
    if (lock) locked = true;
    return String(product.id) === String(id) ? { ...product } : null;
  },
  async listMovements() {
    return { rows: [], total: 0 };
  },
  async findMovementByKey(key) {
    return movements.find((movement) => movement.idempotency_key === key) || null;
  },
  async hasIdempotencySupport() {
    return idempotencySupport;
  },
  async updateStock(_id, stock) {
    product.stock_quantity = stock;
  },
  async insertMovement(row) {
    const movement = {
      id: nextId++,
      product_id: row.productId,
      user_id: row.userId,
      movement_type: row.movementType,
      quantity_change: row.delta,
      previous_stock: row.previousStock,
      new_stock: row.newStock,
      reference_number: row.referenceNumber,
      reason: row.reason,
      idempotency_key: row.idempotencyKey,
    };
    movements.push(movement);
    return movement.id;
  },
};
const fakeDb = {
  pool: {},
  async withTransaction(callback) {
    const beforeProduct = { ...product };
    const beforeMovements = movements.length;
    const beforeAudits = audits.length;
    try {
      return await callback({});
    } catch (error) {
      product = beforeProduct;
      movements.length = beforeMovements;
      audits.length = beforeAudits;
      throw error;
    }
  },
};
const fakeAudit = {
  async recordAudit(event) {
    if (auditFails) throw new Error('audit insert failed');
    audits.push(event);
  },
};
function mockModule(file, exports) {
  const mock = new Module(file);
  mock.filename = file;
  mock.loaded = true;
  mock.exports = exports;
  require.cache[file] = mock;
}
mockModule(dbPath, fakeDb);
mockModule(repositoryPath, fakeRepository);
mockModule(auditPath, fakeAudit);
const service = require('../src/services/inventoryService');
const validator = require('../src/validators/inventory');

function reset(stock = 0) {
  product = {
    id: 7,
    category_id: 2,
    category_name: 'Pumps',
    sku: 'P-7',
    barcode: null,
    name: 'Pump',
    unit: 'piece',
    stock_quantity: stock,
    reorder_level: 5,
    is_active: 1,
  };
  movements = [];
  audits = [];
  auditFails = false;
  locked = false;
  nextId = 1;
  idempotencySupport = true;
}
function request(overrides = {}) {
  return {
    productId: 7,
    movementType: 'stock_in',
    quantity: 10,
    reason: 'Verified receipt',
    referenceNumber: 'R-1',
    idempotencyKey: 'request-key-0001',
    ...overrides,
  };
}
function actorRequest() {
  return { get: () => 'inventory-test', ip: '127.0.0.1' };
}

test('stock-in locks the product, writes a consistent movement, and records the audit event', async () => {
  reset(20);
  const result = await service.createAdjustment(request(), 3, actorRequest());
  assert.equal(locked, true);
  assert.equal(product.stock_quantity, 30);
  assert.equal(result.movement.previousStock, 20);
  assert.equal(result.movement.quantityChange, 10);
  assert.equal(result.movement.newStock, 30);
  assert.equal(movements.length, 1);
  assert.equal(audits[0].action, 'STOCK_IN');
  assert.ok(audits[0].connection);
});

test('opening stock is recorded once and rejects a product that already has stock', async () => {
  reset();
  const result = await service.createAdjustment(
    request({ movementType: 'opening_stock', quantity: 20 }),
    3,
    actorRequest(),
  );
  assert.equal(result.movement.newStock, 20);
  await assert.rejects(
    service.createAdjustment(
      request({ movementType: 'opening_stock', quantity: 1, idempotencyKey: 'request-key-0002' }),
      3,
      actorRequest(),
    ),
    { code: 'OPENING_STOCK_EXISTS' },
  );
  assert.equal(movements.length, 1);
});

test('stock-out and manual decrease reject insufficient stock without writing movement or audit rows', async () => {
  reset(5);
  await assert.rejects(
    service.createAdjustment(
      request({ movementType: 'stock_out', quantity: 6 }),
      3,
      actorRequest(),
    ),
    { code: 'INSUFFICIENT_STOCK' },
  );
  await assert.rejects(
    service.createAdjustment(
      request({
        movementType: 'adjustment',
        direction: 'decrease',
        quantity: 6,
        idempotencyKey: 'request-key-0002',
      }),
      3,
      actorRequest(),
    ),
    { code: 'INSUFFICIENT_STOCK' },
  );
  assert.equal(product.stock_quantity, 5);
  assert.equal(movements.length, 0);
  assert.equal(audits.length, 0);
});

test('stock-out and directed manual adjustment preserve signed quantity snapshots', async () => {
  reset(20);
  const removed = await service.createAdjustment(
    request({ movementType: 'stock_out', quantity: 5 }),
    3,
    actorRequest(),
  );
  const corrected = await service.createAdjustment(
    request({
      movementType: 'adjustment',
      direction: 'decrease',
      quantity: 2,
      idempotencyKey: 'request-key-0002',
    }),
    3,
    actorRequest(),
  );
  assert.equal(removed.movement.quantityChange, -5);
  assert.equal(removed.movement.newStock, 15);
  assert.equal(corrected.movement.quantityChange, -2);
  assert.equal(corrected.movement.previousStock, 15);
  assert.equal(corrected.movement.newStock, 13);
  assert.equal(product.stock_quantity, 13);
});

test('adjustment rejects a nonexistent product', async () => {
  reset();
  await assert.rejects(service.createAdjustment(request({ productId: 999 }), 3, actorRequest()), {
    code: 'NOT_FOUND',
    status: 404,
  });
  assert.equal(movements.length, 0);
});

test('adjustment is clearly unavailable while idempotency migration is pending', async () => {
  reset();
  idempotencySupport = false;
  await assert.rejects(service.createAdjustment(request(), 3, actorRequest()), {
    code: 'INVENTORY_MIGRATION_REQUIRED',
    status: 503,
  });
  assert.equal(movements.length, 0);
  assert.equal(product.stock_quantity, 0);
});

test('manual adjustment requires explicit direction and requests reject decimal, zero, reserved and negative amounts', () => {
  const base = {
    productId: 7,
    movementType: 'adjustment',
    quantity: 3,
    reason: 'Count correction',
    idempotencyKey: 'request-key-0001',
  };
  assert.equal(validator.adjustment.safeParse(base).success, false);
  assert.equal(validator.adjustment.safeParse({ ...base, direction: 'increase' }).success, true);
  for (const quantity of [0, -1, 1.5, '2'])
    assert.equal(
      validator.adjustment.safeParse({ ...base, direction: 'increase', quantity }).success,
      false,
    );
  assert.equal(
    validator.adjustment.safeParse({ ...base, direction: 'increase', movementType: 'sale' })
      .success,
    false,
  );
  assert.equal(
    validator.adjustment.safeParse({ ...base, direction: 'increase', reason: '  ' }).success,
    false,
  );
});

test('same idempotency key replays matching operation and conflicts for another operation', async () => {
  reset(10);
  const first = await service.createAdjustment(request(), 3, actorRequest());
  const replay = await service.createAdjustment(request(), 3, actorRequest());
  assert.equal(first.duplicate, false);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.movement.id, first.movement.id);
  assert.equal(product.stock_quantity, 20);
  assert.equal(movements.length, 1);
  await assert.rejects(service.createAdjustment(request({ quantity: 9 }), 3, actorRequest()), {
    code: 'IDEMPOTENCY_CONFLICT',
  });
  assert.equal(product.stock_quantity, 20);
});

test('audit failure rolls back product stock and inserted movement', async () => {
  reset(10);
  auditFails = true;
  await assert.rejects(
    service.createAdjustment(request(), 3, actorRequest()),
    /audit insert failed/,
  );
  assert.equal(product.stock_quantity, 10);
  assert.equal(movements.length, 0);
  assert.equal(audits.length, 0);
});

test('stock status classification and paged listing serializers are consistent', async () => {
  reset(0);
  const out = service.toProduct(product);
  assert.equal(out.stockStatus, 'OUT_OF_STOCK');
  assert.equal(service.toProduct({ ...product, stock_quantity: 5 }).stockStatus, 'LOW_STOCK');
  assert.equal(service.toProduct({ ...product, stock_quantity: 6 }).stockStatus, 'IN_STOCK');
  const result = await service.listInventory({
    page: 2,
    limit: 10,
    search: 'pump',
    categoryId: 2,
    status: 'LOW_STOCK',
  });
  assert.equal(result.page, 2);
  assert.equal(result.limit, 10);
});

test.after(() => {
  for (const [file, original] of originals) {
    if (original) require.cache[file] = original;
    else delete require.cache[file];
  }
});
