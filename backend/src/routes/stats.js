const express = require('express');
const { authenticateToken, logAuthenticatedRequest } = require('../middleware/auth');
const { getStats } = require('../controllers/statsController');

const router = express.Router();

router.get('/', authenticateToken, logAuthenticatedRequest, getStats);

module.exports = router;