const service = require('../services/inventoryService');
const validators = require('../validators/inventory');

function invalid(res, message = 'Invalid inventory request') {
  return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message } });
}
function run(action, res, next, status = 200) {
  action()
    .then((data) => res.status(status).json({ success: true, data }))
    .catch(next);
}
function query(req, res, next, schema, action) {
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) return invalid(res, 'Invalid inventory filters');
  run(() => action(parsed.data), res, next);
}
function productId(req, res) {
  const parsed = validators.idParams.safeParse(req.params);
  if (!parsed.success) {
    invalid(res, 'Invalid product identifier');
    return null;
  }
  return parsed.data.id;
}
module.exports = {
  list: (req, res, next) => query(req, res, next, validators.inventoryQuery, service.listInventory),
  lowStock: (req, res, next) =>
    query(req, res, next, validators.inventoryQuery, (data) =>
      service.listStatus('LOW_STOCK', data),
    ),
  outOfStock: (req, res, next) =>
    query(req, res, next, validators.inventoryQuery, (data) =>
      service.listStatus('OUT_OF_STOCK', data),
    ),
  movements: (req, res, next) =>
    query(req, res, next, validators.movementQuery, service.getMovements),
  product: (req, res, next) => {
    const id = productId(req, res);
    if (id) run(() => service.getInventoryProduct(id), res, next);
  },
  productMovements: (req, res, next) => {
    const id = productId(req, res);
    if (id)
      query(req, res, next, validators.movementQuery, (data) =>
        service.getProductMovements(id, data),
      );
  },
  adjust: (req, res, next) => {
    const parsed = validators.adjustment.safeParse(req.body);
    if (!parsed.success) return invalid(res, 'Invalid stock adjustment details');
    run(() => service.createAdjustment(parsed.data, req.user.id, req), res, next, 201);
  },
};
