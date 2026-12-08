const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { csrfSynchronisedProtection } = require('../config/session');
const controller = require('../controllers/inventoryController');

const router = express.Router();
router.use(authenticate, authorize('admin'));
router.get('/', controller.list);
router.get('/low-stock', controller.lowStock);
router.get('/out-of-stock', controller.outOfStock);
router.get('/movements', controller.movements);
router.get('/products/:id/movements', controller.productMovements);
router.get('/products/:id', controller.product);
router.post('/adjustments', csrfSynchronisedProtection, controller.adjust);
module.exports = router;
