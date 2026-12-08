const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { csrfSynchronisedProtection } = require('../config/session');
const controller = require('../controllers/catalogController');

const router = express.Router();
router.use(authenticate, authorize('admin'));
router.get('/', controller.categoryQuery);
router.get('/:id', controller.getCategory);
router.post('/', csrfSynchronisedProtection, controller.createCategory);
router.patch('/:id', csrfSynchronisedProtection, controller.updateCategory);
router.patch('/:id/status', csrfSynchronisedProtection, controller.setCategoryStatus);
module.exports = router;
