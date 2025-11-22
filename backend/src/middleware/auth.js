const { authService } = require('../services/authService');
const { db } = require('../db/database');
const logger = require('../utils/logger');

// JWT Authentication Middleware
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Access token is required'
      });
    }

    // Verify token
    const decoded = authService.verifyToken(token);
    
    // Get user from database
    const user = await db.getUserById(decoded.userId);
    if (!user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User not found'
      });
    }

    // Add user info to request
    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };

    next();
  } catch (error) {
    logger.warn('Token authentication failed:', {
      error: error.message,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });

    return res.status(403).json({
      error: 'Forbidden',
      message: error.message
    });
  }
};

// Role-based Authorization Middleware
const requireRole = (requiredRole) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required'
      });
    }

    if (req.user.role !== requiredRole && req.user.role !== 'admin') {
      logger.warn('Insufficient permissions:', {
        userId: req.user.id,
        userRole: req.user.role,
        requiredRole: requiredRole,
        endpoint: req.path
      });

      return res.status(403).json({
        error: 'Forbidden',
        message: 'Insufficient permissions'
      });
    }

    next();
  };
};

// Admin only middleware
const requireAdmin = requireRole('admin');

// Optional authentication (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = authService.verifyToken(token);
      const user = await db.getUserById(decoded.userId);
      
      if (user) {
        req.user = {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role
        };
      }
    }
  } catch (error) {
    // Silently fail for optional auth
    logger.debug('Optional auth failed:', error.message);
  }

  next();
};

// API Key Authentication (for webhooks)
const authenticateApiKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  const expectedApiKey = process.env.API_KEY;

  if (!expectedApiKey) {
    // If no API key is configured, skip authentication
    return next();
  }

  if (!apiKey || apiKey !== expectedApiKey) {
    logger.warn('API key authentication failed:', {
      providedKey: apiKey ? 'provided' : 'missing',
      ip: req.ip,
      endpoint: req.path
    });

    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Valid API key is required'
    });
  }

  next();
};

// Rate limiting for authentication endpoints
const authRateLimit = require('express-rate-limit')({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 requests per windowMs
  message: {
    error: 'Too Many Requests',
    message: 'Too many authentication attempts, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Webhook signature verification (for Trendyol webhooks)
const verifyWebhookSignature = (req, res, next) => {
  const signature = req.headers['x-signature'];
  const webhookSecret = process.env.WEBHOOK_SECRET;

  if (!webhookSecret) {
    // If no webhook secret is configured, skip verification
    return next();
  }

  if (!signature) {
    logger.warn('Webhook signature missing:', {
      ip: req.ip,
      endpoint: req.path
    });

    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Webhook signature is required'
    });
  }

  try {
    const crypto = require('crypto');
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(req.body)
      .digest('hex');

    if (signature !== expectedSignature) {
      logger.warn('Invalid webhook signature:', {
        ip: req.ip,
        endpoint: req.path
      });

      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid webhook signature'
      });
    }

    next();
  } catch (error) {
    logger.error('Webhook signature verification failed:', error.message);
    
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Signature verification failed'
    });
  }
};

// Logging middleware for authenticated requests
const logAuthenticatedRequest = (req, res, next) => {
  if (req.user) {
    logger.info('Authenticated request:', {
      userId: req.user.id,
      method: req.method,
      path: req.path,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
  }
  next();
};

module.exports = {
  authenticateToken,
  requireRole,
  requireAdmin,
  optionalAuth,
  authenticateApiKey,
  authRateLimit,
  verifyWebhookSignature,
  logAuthenticatedRequest
};