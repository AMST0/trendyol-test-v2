const express = require('express');
const { authenticateApiKey, verifyWebhookSignature } = require('../middleware/auth');
const { trendyolWebhook } = require('../controllers/webhookController');

const router = express.Router();

router.post('/trendyol', authenticateApiKey, verifyWebhookSignature, trendyolWebhook);

module.exports = router;