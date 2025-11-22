const { db } = require('../db/database');
const { printService } = require('../services/printService');
const { trendyolService } = require('../services/trendyolService');
const logger = require('../utils/logger');

// POST /webhook/trendyol
async function trendyolWebhook(req, res) {
  try {
    let payload;
    try {
      payload = JSON.parse(req.body.toString('utf8'));
    } catch (e) {
      return res.status(400).json({ error: 'Bad Request', message: 'Invalid JSON body' });
    }

    // Transform payload to internal order
    const transformed = trendyolService.transformTrendyolOrder(payload);

    // Save to DB if not exists
    const existing = await db.getOrderByNumber(transformed.orderNumber);
    let order;
    if (!existing) {
      order = await db.createOrder(transformed);
    } else {
      order = existing;
    }

    // Broadcast to clients
    if (req.io) {
      req.io.emit('newOrderReceived', { order, message: 'Yeni sipariş alındı (webhook)!' });
    }

    // Auto print if enabled
    try {
      if (process.env.AUTO_PRINT_ON_WEBHOOK !== 'false') {
        await printService.autoPrintLabel(order);
      }
    } catch (e) {
      logger.warn('Auto print on webhook failed: ' + e.message);
    }

    // Log webhook received
    await db.createLog({
      userId: null,
      orderId: order.id,
      action: 'webhook_received',
      details: { source: 'trendyol', raw: payload.orderNumber || null }
    });

    // If webhook received, optionally stop polling
    if (process.env.STOP_POLLING_ON_WEBHOOK === 'true') {
      const { stopPolling } = require('../services/trendyolService');
      stopPolling();
    }

    res.json({ success: true });
  } catch (error) {
    logger.error('Webhook processing failed:', error.message);
    await db.createLog({ userId: null, orderId: null, action: 'webhook_failed', details: { error: error.message } });
    res.status(500).json({ error: 'Internal Server Error', message: 'Webhook processing failed' });
  }
}

module.exports = { trendyolWebhook };