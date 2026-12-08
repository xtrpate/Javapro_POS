const catalog = require('../services/catalogService');
const validators = require('../validators/catalog');

function invalid(res, message = 'Invalid request') {
  return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message } });
}
function handleError(error, res, next, duplicateMessage) {
  if (error.code === 'ER_DUP_ENTRY')
    return res
      .status(409)
      .json({ success: false, error: { code: 'DUPLICATE_RESOURCE', message: duplicateMessage } });
  next(error);
}
function categoryQuery(req, res, next) {
  const parsed = validators.categoryListQuery.safeParse(req.query);
  if (!parsed.success) return invalid(res, 'Invalid category filters');
  catalog
    .listCategories(parsed.data)
    .then((categories) => res.json({ success: true, data: categories }))
    .catch(next);
}
function getCategory(req, res, next) {
  const parsed = validators.idParams.safeParse(req.params);
  if (!parsed.success) return invalid(res, 'Invalid category identifier');
  catalog
    .getCategory(parsed.data.id)
    .then((category) => res.json({ success: true, data: { category } }))
    .catch(next);
}
function createCategory(req, res, next) {
  const parsed = validators.categoryCreate.safeParse(req.body);
  if (!parsed.success) return invalid(res, 'Invalid category details');
  catalog
    .createCategory(parsed.data, req.user.id, req)
    .then((category) => res.status(201).json({ success: true, data: { category } }))
    .catch((error) => handleError(error, res, next, 'A category with that name already exists'));
}
function updateCategory(req, res, next) {
  const params = validators.idParams.safeParse(req.params),
    body = validators.categoryUpdate.safeParse(req.body);
  if (!params.success || !body.success) return invalid(res, 'Invalid category update');
  catalog
    .updateCategory(params.data.id, body.data, req.user.id, req)
    .then((category) => res.json({ success: true, data: { category } }))
    .catch((error) => handleError(error, res, next, 'A category with that name already exists'));
}
function setCategoryStatus(req, res, next) {
  const params = validators.idParams.safeParse(req.params),
    body = validators.categoryStatus.safeParse(req.body);
  if (!params.success || !body.success) return invalid(res, 'Invalid category status');
  catalog
    .setCategoryStatus(params.data.id, body.data.isActive, req.user.id, req)
    .then((category) => res.json({ success: true, data: { category } }))
    .catch(next);
}

function productQuery(req, res, next) {
  const parsed = validators.productListQuery.safeParse(req.query);
  if (!parsed.success) return invalid(res, 'Invalid product filters');
  catalog
    .listProducts(parsed.data)
    .then((products) => res.json({ success: true, data: products }))
    .catch(next);
}
function getProduct(req, res, next) {
  const parsed = validators.idParams.safeParse(req.params);
  if (!parsed.success) return invalid(res, 'Invalid product identifier');
  catalog
    .getProduct(parsed.data.id)
    .then((product) => res.json({ success: true, data: { product } }))
    .catch(next);
}
function createProduct(req, res, next) {
  const parsed = validators.productCreate.safeParse(req.body);
  if (!parsed.success) return invalid(res, 'Invalid product details');
  catalog
    .createProduct(parsed.data, req.user.id, req)
    .then((product) => res.status(201).json({ success: true, data: { product } }))
    .catch((error) =>
      handleError(error, res, next, 'A product with that SKU or barcode already exists'),
    );
}
function updateProduct(req, res, next) {
  const params = validators.idParams.safeParse(req.params),
    body = validators.productUpdate.safeParse(req.body);
  if (!params.success || !body.success) return invalid(res, 'Invalid product update');
  catalog
    .updateProduct(params.data.id, body.data, req.user.id, req)
    .then((product) => res.json({ success: true, data: { product } }))
    .catch((error) =>
      handleError(error, res, next, 'A product with that SKU or barcode already exists'),
    );
}
function setProductStatus(req, res, next) {
  const params = validators.idParams.safeParse(req.params),
    body = validators.productStatus.safeParse(req.body);
  if (!params.success || !body.success) return invalid(res, 'Invalid product status');
  catalog
    .setProductStatus(params.data.id, body.data.isActive, req.user.id, req)
    .then((product) => res.json({ success: true, data: { product } }))
    .catch(next);
}

module.exports = {
  categoryQuery,
  getCategory,
  createCategory,
  updateCategory,
  setCategoryStatus,
  productQuery,
  getProduct,
  createProduct,
  updateProduct,
  setProductStatus,
};
