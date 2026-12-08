const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { csrfSynchronisedProtection } = require('../config/session');
const controller = require('../controllers/catalogController');

const router = express.Router();
router.use(authenticate, authorize('admin'));
router.get('/', controller.productQuery);
router.get('/:id', controller.getProduct);
router.post('/', csrfSynchronisedProtection, controller.createProduct);
router.patch('/:id', csrfSynchronisedProtection, controller.updateProduct);
router.patch('/:id/status', csrfSynchronisedProtection, controller.setProductStatus);
module.exports = router;
