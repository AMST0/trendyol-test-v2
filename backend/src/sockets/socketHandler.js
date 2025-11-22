const { db } = require('../db/database');
const logger = require('../utils/logger');

class SocketHandler {
  constructor() {
    this.connectedClients = new Map();
    this.io = null;
  }

  setupSockets(io) {
    this.io = io;
    
    io.on('connection', (socket) => {
      logger.info(`Client connected: ${socket.id}`);
      
      // Store client info
      this.connectedClients.set(socket.id, {
        id: socket.id,
        connectedAt: new Date(),
        userId: null,
        isAuthenticated: false
      });

      // Handle authentication
      socket.on('authenticate', async (data) => {
        try {
          // Verify JWT token if provided
          const { token, userId } = data;
          
          // Update client info
          const clientInfo = this.connectedClients.get(socket.id);
          if (clientInfo) {
            clientInfo.userId = userId;
            clientInfo.isAuthenticated = true;
            this.connectedClients.set(socket.id, clientInfo);
          }

          socket.emit('authenticated', { 
            success: true, 
            userId: userId,
            message: 'Authentication successful' 
          });
          
          logger.info(`Client authenticated: ${socket.id} (User: ${userId})`);
        } catch (error) {
          socket.emit('authenticated', { 
            success: false, 
            message: 'Authentication failed' 
          });
          
          logger.error(`Authentication failed for ${socket.id}:`, error.message);
        }
      });

      // Handle order processing requests
      socket.on('processOrder', async (data) => {
        try {
          const { orderId, action } = data;
          
          if (action === 'approve') {
            // Handle order approval
            await this.handleOrderApproval(orderId, socket);
          } else if (action === 'print') {
            // Handle label printing
            await this.handleLabelPrint(orderId, socket);
          }
        } catch (error) {
          socket.emit('orderProcessError', {
            orderId: data.orderId,
            error: error.message
          });
          
          logger.error(`Order processing error for ${socket.id}:`, error.message);
        }
      });

      // Handle request for pending orders
      socket.on('requestPendingOrders', async () => {
        try {
          const pendingOrders = await db.getOrders('pending');
          socket.emit('pendingOrders', pendingOrders);
        } catch (error) {
          socket.emit('error', { message: 'Failed to fetch pending orders' });
          logger.error(`Failed to send pending orders to ${socket.id}:`, error.message);
        }
      });

      // Handle request for stats
      socket.on('requestStats', async () => {
        try {
          const stats = await db.getStats();
          socket.emit('statsUpdate', stats);
        } catch (error) {
          socket.emit('error', { message: 'Failed to fetch stats' });
          logger.error(`Failed to send stats to ${socket.id}:`, error.message);
        }
      });

      // Handle disconnection
      socket.on('disconnect', (reason) => {
        logger.info(`Client disconnected: ${socket.id} (Reason: ${reason})`);
        this.connectedClients.delete(socket.id);
      });

      // Handle errors
      socket.on('error', (error) => {
        logger.error(`Socket error for ${socket.id}:`, error);
      });

      // Send initial data
      this.sendInitialData(socket);
    });

    logger.info('Socket.io handlers setup complete');
  }

  async sendInitialData(socket) {
    try {
      // Send pending orders count
      const pendingOrders = await db.getOrders('pending');
      socket.emit('pendingOrdersCount', pendingOrders.length);

      // Send stats
      const stats = await db.getStats();
      socket.emit('statsUpdate', stats);

      // Send connection status
      socket.emit('connectionStatus', {
        connected: true,
        serverTime: new Date().toISOString()
      });
    } catch (error) {
      logger.error('Failed to send initial data:', error.message);
    }
  }

  async handleOrderApproval(orderId, socket) {
    try {
      const order = await db.getOrderById(orderId);
      if (!order) {
        throw new Error('Order not found');
      }

      // Update order status
      const updatedOrder = await db.updateOrder(orderId, {
        status: 'processed',
        processedBy: this.getClientUserId(socket.id),
        processedAt: new Date().toISOString()
      });

      // Log the action
      await db.createLog({
        userId: this.getClientUserId(socket.id),
        orderId: orderId,
        action: 'order_approved',
        details: {
          orderNumber: order.orderNumber,
          processedAt: new Date().toISOString()
        }
      });

      // Notify all clients about the order update
      this.io.emit('orderUpdated', {
        orderId: orderId,
        order: updatedOrder,
        action: 'approved',
        message: `Sipariş ${order.orderNumber} onaylandı`
      });

      // Send success response to requesting client
      socket.emit('orderProcessed', {
        orderId: orderId,
        action: 'approved',
        success: true,
        message: 'Sipariş başarıyla onaylandı'
      });

      // Update stats for all clients
      const stats = await db.getStats();
      this.io.emit('statsUpdate', stats);

      logger.info(`Order ${order.orderNumber} approved by ${socket.id}`);
    } catch (error) {
      logger.error(`Order approval failed for ${orderId}:`, error.message);
      throw error;
    }
  }

  async handleLabelPrint(orderId, socket) {
    try {
      const { printService } = require('../services/printService');
      
      const result = await printService.reprintLabel(orderId);
      
      // Notify client
      socket.emit('labelPrinted', {
        orderId: orderId,
        success: true,
        jobId: result.jobId,
        message: 'Etiket başarıyla yazdırıldı'
      });

      logger.info(`Label reprinted for order ${orderId} by ${socket.id}`);
    } catch (error) {
      socket.emit('labelPrintError', {
        orderId: orderId,
        error: error.message
      });
      
      logger.error(`Label print failed for ${orderId}:`, error.message);
      throw error;
    }
  }

  // Broadcast new order to all connected clients
  async broadcastNewOrder(order) {
    if (!this.io) return;

    this.io.emit('newOrderReceived', {
      order: order,
      message: 'Yeni sipariş alındı!',
      timestamp: new Date().toISOString()
    });

    // Update stats for all clients
    const stats = await db.getStats();
    this.io.emit('statsUpdate', stats);

    logger.info(`Broadcasted new order: ${order.orderNumber}`);
  }

  // Broadcast order update to all connected clients
  async broadcastOrderUpdate(order, action = 'updated') {
    if (!this.io) return;

    this.io.emit('orderUpdated', {
      order: order,
      action: action,
      message: `Sipariş ${order.orderNumber} ${action === 'approved' ? 'onaylandı' : 'güncellendi'}`,
      timestamp: new Date().toISOString()
    });

    // Update stats for all clients
    const stats = await db.getStats();
    this.io.emit('statsUpdate', stats);

    logger.info(`Broadcasted order update: ${order.orderNumber} (${action})`);
  }

  // Send notification to all connected clients
  broadcastNotification(type, message, data = {}) {
    if (!this.io) return;

    this.io.emit('notification', {
      type: type, // 'success', 'error', 'warning', 'info'
      message: message,
      data: data,
      timestamp: new Date().toISOString()
    });

    logger.info(`Broadcasted notification: ${type} - ${message}`);
  }

  // Send system status update
  broadcastSystemStatus(status) {
    if (!this.io) return;

    this.io.emit('systemStatus', {
      ...status,
      timestamp: new Date().toISOString()
    });

    logger.info('Broadcasted system status update');
  }

  // Get client user ID
  getClientUserId(socketId) {
    const clientInfo = this.connectedClients.get(socketId);
    return clientInfo?.userId || null;
  }

  // Get connected clients count
  getConnectedClientsCount() {
    return this.connectedClients.size;
  }

  // Get connected clients info
  getConnectedClients() {
    return Array.from(this.connectedClients.values());
  }

  // Send message to specific client
  sendToClient(socketId, event, data) {
    if (!this.io) return;

    const socket = this.io.sockets.sockets.get(socketId);
    if (socket) {
      socket.emit(event, data);
      logger.debug(`Sent ${event} to client ${socketId}`);
    } else {
      logger.warn(`Client ${socketId} not found`);
    }
  }

  // Broadcast to authenticated clients only
  broadcastToAuthenticated(event, data) {
    if (!this.io) return;

    const authenticatedClients = Array.from(this.connectedClients.entries())
      .filter(([_, clientInfo]) => clientInfo.isAuthenticated);

    authenticatedClients.forEach(([socketId, _]) => {
      this.sendToClient(socketId, event, data);
    });

    logger.debug(`Broadcasted ${event} to ${authenticatedClients.length} authenticated clients`);
  }
}

// Singleton instance
const socketHandler = new SocketHandler();

// Export setup function
const setupSockets = (io) => {
  socketHandler.setupSockets(io);
  return socketHandler;
};

module.exports = {
  socketHandler,
  setupSockets
};