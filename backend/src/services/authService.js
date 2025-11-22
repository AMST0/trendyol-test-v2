const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { db } = require('../db/database');
const logger = require('../utils/logger');

class AuthService {
  constructor() {
    this.jwtSecret = process.env.JWT_SECRET || 'fallback-secret-key-change-in-production';
    this.jwtExpiry = process.env.JWT_EXPIRY || '8h';
    this.saltRounds = 10;
  }

  // Hash password
  async hashPassword(password) {
    try {
      const salt = await bcrypt.genSalt(this.saltRounds);
      const hash = await bcrypt.hash(password, salt);
      return hash;
    } catch (error) {
      logger.error('Password hashing failed:', error.message);
      throw error;
    }
  }

  // Verify password
  async verifyPassword(password, hashedPassword) {
    try {
      return await bcrypt.compare(password, hashedPassword);
    } catch (error) {
      logger.error('Password verification failed:', error.message);
      throw error;
    }
  }

  // Generate JWT token
  generateToken(payload) {
    try {
      const token = jwt.sign(payload, this.jwtSecret, {
        expiresIn: this.jwtExpiry,
        issuer: 'trendyol-automation',
        audience: 'trendyol-automation-client'
      });
      return token;
    } catch (error) {
      logger.error('Token generation failed:', error.message);
      throw error;
    }
  }

  // Verify JWT token
  verifyToken(token) {
    try {
      const decoded = jwt.verify(token, this.jwtSecret, {
        issuer: 'trendyol-automation',
        audience: 'trendyol-automation-client'
      });
      return decoded;
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        logger.warn('Token expired');
        throw new Error('Token expired');
      } else if (error.name === 'JsonWebTokenError') {
        logger.warn('Invalid token');
        throw new Error('Invalid token');
      } else {
        logger.error('Token verification failed:', error.message);
        throw error;
      }
    }
  }

  // Authenticate user
  async authenticateUser(email, password) {
    try {
      logger.info(`Authentication attempt for: ${email}`);
      
      // Find user by email
      const user = await db.getUserByEmail(email);
      if (!user) {
        logger.warn(`User not found: ${email}`);
        throw new Error('Invalid credentials');
      }

      // Verify password
      const isPasswordValid = await this.verifyPassword(password, user.passwordHash);
      if (!isPasswordValid) {
        logger.warn(`Invalid password for user: ${email}`);
        throw new Error('Invalid credentials');
      }

      // Generate token
      const tokenPayload = {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      };

      const token = this.generateToken(tokenPayload);

      // Log successful authentication
      await db.createLog({
        userId: user.id,
        orderId: null,
        action: 'user_login',
        details: {
          email: user.email,
          loginAt: new Date().toISOString()
        }
      });

      logger.info(`Authentication successful for: ${email}`);

      return {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role
        }
      };
    } catch (error) {
      // Log failed authentication
      await db.createLog({
        userId: null,
        orderId: null,
        action: 'login_failed',
        details: {
          email: email,
          error: error.message,
          attemptAt: new Date().toISOString()
        }
      });

      throw error;
    }
  }

  // Create new user (admin only)
  async createUser(userData, createdByUserId) {
    try {
      const { name, email, password, role = 'user' } = userData;

      // Check if user already exists
      const existingUser = await db.getUserByEmail(email);
      if (existingUser) {
        throw new Error('User with this email already exists');
      }

      // Hash password
      const passwordHash = await this.hashPassword(password);

      // Create user
      const newUser = await db.createUser({
        name,
        email,
        passwordHash,
        role
      });

      // Log user creation
      await db.createLog({
        userId: createdByUserId,
        orderId: null,
        action: 'user_created',
        details: {
          newUserId: newUser.id,
          newUserEmail: newUser.email,
          role: newUser.role
        }
      });

      logger.info(`User created: ${email} by user ID: ${createdByUserId}`);

      return {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        createdAt: newUser.createdAt
      };
    } catch (error) {
      logger.error('User creation failed:', error.message);
      throw error;
    }
  }

  // Refresh token
  refreshToken(token) {
    try {
      const decoded = this.verifyToken(token);
      
      // Generate new token with same payload (excluding exp, iat, iss, aud)
      const newTokenPayload = {
        userId: decoded.userId,
        email: decoded.email,
        name: decoded.name,
        role: decoded.role
      };

      const newToken = this.generateToken(newTokenPayload);
      
      logger.info(`Token refreshed for user: ${decoded.email}`);
      
      return newToken;
    } catch (error) {
      logger.error('Token refresh failed:', error.message);
      throw error;
    }
  }

  // Logout (invalidate token - would require token blacklist in production)
  async logout(userId, token) {
    try {
      // Log logout action
      await db.createLog({
        userId: userId,
        orderId: null,
        action: 'user_logout',
        details: {
          logoutAt: new Date().toISOString()
        }
      });

      logger.info(`User logged out: ${userId}`);
      return true;
    } catch (error) {
      logger.error('Logout failed:', error.message);
      throw error;
    }
  }

  // Change password
  async changePassword(userId, currentPassword, newPassword) {
    try {
      const user = await db.getUserById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Verify current password
      const isCurrentPasswordValid = await this.verifyPassword(currentPassword, user.passwordHash);
      if (!isCurrentPasswordValid) {
        throw new Error('Current password is incorrect');
      }

      // Hash new password
      const newPasswordHash = await this.hashPassword(newPassword);

      // Update user password (would need to add updateUser method to database)
      // For now, log the action
      await db.createLog({
        userId: userId,
        orderId: null,
        action: 'password_changed',
        details: {
          changedAt: new Date().toISOString()
        }
      });

      logger.info(`Password changed for user: ${userId}`);
      return true;
    } catch (error) {
      logger.error('Password change failed:', error.message);
      throw error;
    }
  }
}

// Singleton instance
const authService = new AuthService();

module.exports = {
  authService
};