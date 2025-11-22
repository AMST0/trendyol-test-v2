const fs = require('fs-extra');
const path = require('path');
const logger = require('../utils/logger');

class Database {
  constructor() {
    this.dbPath = process.env.DB_PATH || path.join(__dirname, 'data.json');
    this.data = null;
  }

  async initialize() {
    try {
      // Ensure directory exists
      await fs.ensureDir(path.dirname(this.dbPath));
      
      // Check if file exists, if not create with default data
      const fileExists = await fs.pathExists(this.dbPath);
      if (!fileExists) {
        const defaultData = {
          orders: [],
          users: [
            {
              id: 1,
              name: "Admin",
              email: "admin@example.com",
              passwordHash: "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy", // password: admin123
              role: "admin",
              createdAt: new Date().toISOString()
            }
          ],
          logs: [],
          settings: {
            pollingInterval: 10000,
            enablePolling: true,
            enableWebhook: true,
            autoPrintLabels: true,
            printerSettings: {
              defaultPrinter: "",
              labelFormat: "ZPL"
            }
          }
        };
        await fs.writeJson(this.dbPath, defaultData, { spaces: 2 });
        logger.info('Database file created with default data');
      }
      
      // Load data
      this.data = await fs.readJson(this.dbPath);
      logger.info('Database loaded successfully');
    } catch (error) {
      logger.error('Failed to initialize database:', error);
      throw error;
    }
  }

  async save() {
    try {
      await fs.writeJson(this.dbPath, this.data, { spaces: 2 });
      logger.debug('Database saved successfully');
    } catch (error) {
      logger.error('Failed to save database:', error);
      throw error;
    }
  }

  // Orders methods
  async getOrders(status = null) {
    if (status) {
      return this.data.orders.filter(order => order.status === status);
    }
    return this.data.orders;
  }

  async getOrderById(id) {
    return this.data.orders.find(order => order.id === id);
  }

  async getOrderByNumber(orderNumber) {
    return this.data.orders.find(order => order.orderNumber === orderNumber);
  }

  async createOrder(orderData) {
    const order = {
      id: this.generateId('orders'),
      ...orderData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      printed: false,
      processedBy: null
    };
    
    this.data.orders.push(order);
    await this.save();
    
    logger.info('Order created:', { orderId: order.id, orderNumber: order.orderNumber });
    return order;
  }

  async updateOrder(id, updates) {
    const orderIndex = this.data.orders.findIndex(order => order.id === id);
    if (orderIndex === -1) {
      throw new Error('Order not found');
    }

    this.data.orders[orderIndex] = {
      ...this.data.orders[orderIndex],
      ...updates,
      updatedAt: new Date().toISOString()
    };

    await this.save();
    
    logger.info('Order updated:', { orderId: id, updates });
    return this.data.orders[orderIndex];
  }

  async deleteOrder(id) {
    const orderIndex = this.data.orders.findIndex(order => order.id === id);
    if (orderIndex === -1) {
      throw new Error('Order not found');
    }

    const deletedOrder = this.data.orders.splice(orderIndex, 1)[0];
    await this.save();
    
    logger.info('Order deleted:', { orderId: id });
    return deletedOrder;
  }

  // Users methods
  async getUsers() {
    return this.data.users;
  }

  async getUserById(id) {
    return this.data.users.find(user => user.id === id);
  }

  async getUserByEmail(email) {
    return this.data.users.find(user => user.email === email);
  }

  async createUser(userData) {
    const user = {
      id: this.generateId('users'),
      ...userData,
      createdAt: new Date().toISOString()
    };
    
    this.data.users.push(user);
    await this.save();
    
    logger.info('User created:', { userId: user.id, email: user.email });
    return user;
  }

  // Logs methods
  async getLogs(limit = 100) {
    return this.data.logs
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, limit);
  }

  async createLog(logData) {
    const log = {
      id: this.generateId('logs'),
      ...logData,
      timestamp: new Date().toISOString()
    };
    
    this.data.logs.push(log);
    
    // Keep only last 1000 logs to prevent file from growing too large
    if (this.data.logs.length > 1000) {
      this.data.logs = this.data.logs.slice(-1000);
    }
    
    await this.save();
    return log;
  }

  // Settings methods
  async getSettings() {
    return this.data.settings;
  }

  async updateSettings(updates) {
    this.data.settings = {
      ...this.data.settings,
      ...updates
    };
    await this.save();
    
    logger.info('Settings updated:', updates);
    return this.data.settings;
  }

  // Statistics methods
  async getStats() {
    const now = new Date();
    const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const pendingOrders = this.data.orders.filter(order => 
      order.status === 'Created' || order.status === 'pending'
    ).length;

    const processedOrders = this.data.orders.filter(order => 
      order.status === 'processed' || order.status === 'Approved'
    ).length;

    const todayOrders = this.data.orders.filter(order => 
      new Date(order.createdAt) >= today
    ).length;

    const last7DaysOrders = this.data.orders.filter(order => 
      new Date(order.createdAt) >= last7Days
    ).length;

    return {
      pending: pendingOrders,
      processed: processedOrders,
      today: todayOrders,
      last7Days: last7DaysOrders,
      total: this.data.orders.length
    };
  }

  // Utility methods
  generateId(collection) {
    const items = this.data[collection] || [];
    return items.length > 0 ? Math.max(...items.map(item => item.id)) + 1 : 1;
  }

  // Backup methods
  async createBackup() {
    const backupPath = this.dbPath.replace('.json', `_backup_${Date.now()}.json`);
    await fs.copy(this.dbPath, backupPath);
    logger.info('Database backup created:', backupPath);
    return backupPath;
  }
}

// Singleton instance
const db = new Database();

// Export methods
const initializeDatabase = async () => {
  await db.initialize();
};

module.exports = {
  initializeDatabase,
  db
};