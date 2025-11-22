const { db } = require('../db/database');
const logger = require('../utils/logger');
const { trendyolService } = require('../services/trendyolService');
const { printService } = require('../services/printService');

// GET /api/orders/pending
async function getPendingOrders(req, res) {
  try {
    const pending = await db.getOrders('pending');
    res.json({ success: true, data: pending });
  } catch (error) {
    logger.error('Failed to get pending orders:', error.message);
    res.status(500).json({ error: 'Internal Server Error', message: 'Failed to get pending orders' });
  }
}

// GET /api/orders/:id
async function getOrderById(req, res) {
  try {
    const id = parseInt(req.params.id);
    const order = await db.getOrderById(id);
    if (!order) {
      return res.status(404).json({ error: 'Not Found', message: 'Order not found' });
    }
    res.json({ success: true, data: order });
  } catch (error) {
    logger.error('Failed to get order by id:', error.message);
    res.status(500).json({ error: 'Internal Server Error', message: 'Failed to get order' });
  }
}

// POST /api/orders/approve/:id
async function approveOrder(req, res) {
  const io = req.io;
  const user = req.user;
  try {
    const id = parseInt(req.params.id);
    const order = await db.getOrderById(id);
    if (!order) {
      return res.status(404).json({ error: 'Not Found', message: 'Order not found' });
    }

    // Update local DB state first
    const updated = await db.updateOrder(id, {
      status: 'processed',
      processedBy: user?.id || null,
      processedAt: new Date().toISOString()
    });

    // Log
    await db.createLog({
      userId: user?.id || null,
      orderId: id,
      action: 'order_approved',
      details: { orderNumber: order.orderNumber }
    });

    // Optional: update Trendyol
    if (process.env.UPDATE_TRENDYOL_ON_APPROVE === 'true') {
      try {
        await trendyolService.updateOrderStatus(order.orderNumber, 'Approved');
      } catch (e) {
        logger.warn('Trendyol status update failed (continuing): ' + e.message);
      }
    }

    // Notify clients
    if (io) io.emit('orderUpdated', { order: updated, action: 'approved' });

    // Auto print
    try {
      if (process.env.AUTO_PRINT_ON_APPROVE !== 'false') {
        await printService.autoPrintLabel(updated);
      }
    } catch (e) {
      logger.warn('Auto print failed: ' + e.message);
    }

    res.json({ success: true, data: updated });
  } catch (error) {
    logger.error('Failed to approve order:', error.message);
    res.status(500).json({ error: 'Internal Server Error', message: 'Failed to approve order' });
  }
}

// POST /api/orders/print/:id
async function printOrderLabel(req, res) {
  try {
    const id = parseInt(req.params.id);
    const order = await db.getOrderById(id);
    if (!order) {
      return res.status(404).json({ error: 'Not Found', message: 'Order not found' });
    }

    const result = await printService.reprintLabel(id);
    res.json({ success: true, data: result });
  } catch (error) {
    logger.error('Failed to print label:', error.message);
    res.status(500).json({ error: 'Internal Server Error', message: 'Failed to print label' });
  }
}

module.exports = {
  getPendingOrders,
  getOrderById,
  approveOrder,
  printOrderLabel
};