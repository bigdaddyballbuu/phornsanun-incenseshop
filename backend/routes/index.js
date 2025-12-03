const router = require('express').Router();

// Basic routes
router.use('/auth', require('./auth'));
router.use('/categories', require('./categories'));
router.use('/customers', require('./customers'));
router.use('/employees', require('./employees'));
router.use('/products', require('./products'));
router.use('/sales', require('./sales'));
router.use('/stock-in', require('./stock-in'));
router.use('/reports', require('./reports'));
router.use('/upload', require('./upload'));

module.exports = router;
