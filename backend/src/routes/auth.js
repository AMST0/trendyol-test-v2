const express = require('express');
const { authService } = require('../services/authService');
const { authRateLimit, authenticateToken, logAuthenticatedRequest } = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();

// Apply rate limiting to all auth routes
router.use(authRateLimit);

// Login endpoint
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Email and password are required'
      });
    }

    // Authenticate user
    const result = await authService.authenticateUser(email, password);

    res.json({
      success: true,
      message: 'Login successful',
      token: result.token,
      user: result.user
    });

  } catch (error) {
    logger.error('Login failed:', {
      email: req.body.email,
      error: error.message,
      ip: req.ip
    });

    res.status(401).json({
      error: 'Unauthorized',
      message: error.message
    });
  }
});

// Refresh token endpoint
router.post('/refresh', async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Token is required'
      });
    }

    const newToken = authService.refreshToken(token);

    res.json({
      success: true,
      message: 'Token refreshed successfully',
      token: newToken
    });

  } catch (error) {
    logger.error('Token refresh failed:', {
      error: error.message,
      ip: req.ip
    });

    res.status(401).json({
      error: 'Unauthorized',
      message: error.message
    });
  }
});

// Logout endpoint
router.post('/logout', authenticateToken, logAuthenticatedRequest, async (req, res) => {
  try {
    const token = req.headers['authorization']?.split(' ')[1];
    
    await authService.logout(req.user.id, token);

    res.json({
      success: true,
      message: 'Logout successful'
    });

  } catch (error) {
    logger.error('Logout failed:', {
      userId: req.user?.id,
      error: error.message,
      ip: req.ip
    });

    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Logout failed'
    });
  }
});

// Get current user info
router.get('/me', authenticateToken, logAuthenticatedRequest, (req, res) => {
  res.json({
    success: true,
    user: req.user
  });
});

// Verify token endpoint
router.post('/verify', async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Token is required'
      });
    }

    const decoded = authService.verifyToken(token);

    res.json({
      success: true,
      message: 'Token is valid',
      decoded: {
        userId: decoded.userId,
        email: decoded.email,
        name: decoded.name,
        role: decoded.role,
        exp: decoded.exp,
        iat: decoded.iat
      }
    });

  } catch (error) {
    res.status(401).json({
      error: 'Unauthorized',
      message: error.message
    });
  }
});

// Change password
router.post('/change-password', authenticateToken, logAuthenticatedRequest, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Current password and new password are required'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'New password must be at least 6 characters long'
      });
    }

    await authService.changePassword(req.user.id, currentPassword, newPassword);

    res.json({
      success: true,
      message: 'Password changed successfully'
    });

  } catch (error) {
    logger.error('Password change failed:', {
      userId: req.user?.id,
      error: error.message,
      ip: req.ip
    });

    if (error.message === 'Current password is incorrect') {
      return res.status(400).json({
        error: 'Bad Request',
        message: error.message
      });
    }

    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Password change failed'
    });
  }
});

module.exports = router;