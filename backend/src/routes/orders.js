const express = require('express');
const { authenticateToken, logAuthenticatedRequest } = require('../middleware/auth');
const { getPendingOrders, getOrderById, approveOrder, printOrderLabel } = require('../controllers/ordersController');

const router = express.Router();

router.get('/pending', authenticateToken, logAuthenticatedRequest, getPendingOrders);
router.get('/:id', authenticateToken, logAuthenticatedRequest, getOrderById);
router.post('/approve/:id', authenticateToken, logAuthenticatedRequest, approveOrder);
router.post('/print/:id', authenticateToken, logAuthenticatedRequest, printOrderLabel);

module.exports = router;