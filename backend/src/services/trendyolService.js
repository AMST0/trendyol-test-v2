const axios = require('axios');
const cron = require('node-cron');
const { db } = require('../db/database');
const logger = require('../utils/logger');

class TrendyolService {
  constructor() {
    this.baseURL = process.env.TRENDYOL_API_URL;
    this.supplierId = process.env.SUPPLIER_ID;
    this.username = process.env.USERNAME;
    this.password = process.env.PASSWORD;
    this.token = process.env.TRENDYOL_TOKEN;
    this.pollInterval = parseInt(process.env.POLL_INTERVAL) || 10000;
    this.pollingActive = false;
    this.pollingTask = null;
    this.io = null;

    // Create axios instance
    this.api = axios.create({
      baseURL: `${this.baseURL}/${this.supplierId}`,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Trendyol-Order-Automation/1.0'
      }
    });

    // Setup auth
    this.setupAuth();
  }

  setupAuth() {
    if (this.username && this.password) {
      const basicAuth = Buffer.from(`${this.username}:${this.password}`).toString('base64');
      this.api.defaults.headers.common['Authorization'] = `Basic ${basicAuth}`;
      logger.info('Trendyol API: Basic auth configured');
    } else if (this.token) {
      this.api.defaults.headers.common['Authorization'] = `Bearer ${this.token}`;
      logger.info('Trendyol API: Bearer token configured');
    } else {
      logger.warn('Trendyol API: No authentication configured');
    }
  }

  setSocketIO(io) {
    this.io = io;
  }

  async getPendingOrders(size = 50) {
    try {
      logger.debug('Fetching pending orders from Trendyol API');
      
      const response = await this.api.get('/orders', {
        params: {
          status: 'Created',
          size: size,
          page: 0
        }
      });

      const orders = response.data?.content || response.data || [];
      logger.info(`Retrieved ${orders.length} pending orders from Trendyol`);
      
      return orders;
    } catch (error) {
      logger.error('Failed to fetch pending orders:', {
        message: error.message,
        status: error.response?.status,
        data: error.response?.data
      });
      
      // Log to database
      await db.createLog({
        userId: null,
        orderId: null,
        action: 'fetch_orders_error',
        details: {
          error: error.message,
          status: error.response?.status
        }
      });
      
      throw error;
    }
  }

  async getOrderDetails(orderNumber) {
    try {
      logger.debug(`Fetching order details for: ${orderNumber}`);
      
      const response = await this.api.get(`/orders/${orderNumber}`);
      const orderDetails = response.data;
      
      logger.info(`Retrieved order details for: ${orderNumber}`);
      return orderDetails;
    } catch (error) {
      logger.error(`Failed to fetch order details for ${orderNumber}:`, {
        message: error.message,
        status: error.response?.status
      });
      throw error;
    }
  }

  async updateOrderStatus(orderNumber, status = 'Approved') {
    try {
      logger.debug(`Updating order ${orderNumber} status to: ${status}`);
      
      const response = await this.api.put(`/orders/${orderNumber}/status`, {
        status: status
      });

      logger.info(`Order ${orderNumber} status updated to: ${status}`);
      return response.data;
    } catch (error) {
      logger.error(`Failed to update order ${orderNumber} status:`, {
        message: error.message,
        status: error.response?.status
      });
      throw error;
    }
  }

  transformTrendyolOrder(trendyolOrder) {
    // Transform Trendyol order format to our internal format
    return {
      orderNumber: trendyolOrder.orderNumber,
      orderDate: trendyolOrder.orderDate,
      status: 'pending',
      lines: trendyolOrder.lines?.map(line => ({
        productName: line.productName,
        quantity: line.quantity,
        productCode: line.productCode,
        barcode: line.barcode,
        price: line.price,
        currencyCode: line.currencyCode
      })) || [],
      customer: {
        firstName: trendyolOrder.customerFirstName,
        lastName: trendyolOrder.customerLastName,
        email: trendyolOrder.customerEmail,
        address: {
          fullAddress: trendyolOrder.invoiceAddress?.fullAddress,
          city: trendyolOrder.invoiceAddress?.city,
          district: trendyolOrder.invoiceAddress?.district,
          postalCode: trendyolOrder.invoiceAddress?.postalCode
        }
      },
      shipping: {
        method: trendyolOrder.shipmentMethod,
        address: trendyolOrder.shipmentAddress
      },
      totalAmount: trendyolOrder.totalPrice,
      currencyCode: trendyolOrder.currencyCode,
      trendyolOrderId: trendyolOrder.id,
      cargoTrackingNumber: trendyolOrder.cargoTrackingNumber,
      estimatedDeliveryDate: trendyolOrder.estimatedDeliveryDate
    };
  }

  async processNewOrders() {
    try {
      const trendyolOrders = await this.getPendingOrders();
      const processedCount = 0;
      
      for (const trendyolOrder of trendyolOrders) {
        // Check if order already exists
        const existingOrder = await db.getOrderByNumber(trendyolOrder.orderNumber);
        
        if (!existingOrder) {
          // Transform and create new order
          const orderData = this.transformTrendyolOrder(trendyolOrder);
          const newOrder = await db.createOrder(orderData);
          
          // Emit to frontend
          if (this.io) {
            this.io.emit('newOrderReceived', {
              order: newOrder,
              message: 'Yeni sipariş alındı!'
            });
          }
          
          // Log the action
          await db.createLog({
            userId: null,
            orderId: newOrder.id,
            action: 'order_received',
            details: {
              orderNumber: newOrder.orderNumber,
              source: 'polling'
            }
          });
          
          logger.info(`New order processed: ${newOrder.orderNumber}`);
        }
      }
      
      return processedCount;
    } catch (error) {
      logger.error('Error processing new orders:', error);
      throw error;
    }
  }

  async startPolling(io) {
    if (this.pollingActive) {
      logger.warn('Polling is already active');
      return;
    }

    this.setSocketIO(io);
    this.pollingActive = true;
    
    logger.info(`Starting Trendyol polling every ${this.pollInterval}ms`);
    
    // Run immediately
    this.processNewOrders().catch(error => {
      logger.error('Initial polling failed:', error);
    });
    
    // Schedule recurring task
    this.pollingTask = cron.schedule(`*/${Math.floor(this.pollInterval / 1000)} * * * * *`, async () => {
      if (!this.pollingActive) return;
      
      try {
        await this.processNewOrders();
        logger.debug('Polling cycle completed successfully');
      } catch (error) {
        logger.error('Polling cycle failed:', error);
      }
    }, {
      scheduled: true
    });
  }

  stopPolling() {
    if (!this.pollingActive) {
      logger.warn('Polling is not active');
      return;
    }

    this.pollingActive = false;
    
    if (this.pollingTask) {
      this.pollingTask.destroy();
      this.pollingTask = null;
    }
    
    logger.info('Trendyol polling stopped');
  }

  isPollingActive() {
    return this.pollingActive;
  }

  // Test connection to Trendyol API
  async testConnection() {
    try {
      const response = await this.api.get('/orders', {
        params: { size: 1, page: 0 }
      });
      
      logger.info('Trendyol API connection test successful');
      return {
        success: true,
        status: response.status,
        message: 'Connection successful'
      };
    } catch (error) {
      logger.error('Trendyol API connection test failed:', {
        message: error.message,
        status: error.response?.status
      });
      
      return {
        success: false,
        status: error.response?.status || 500,
        message: error.message
      };
    }
  }

  // Mock data generator for testing
  generateMockOrder() {
    const orderNumber = `TY${Date.now()}`;
    return {
      orderNumber,
      orderDate: new Date().toISOString(),
      id: Math.floor(Math.random() * 1000000),
      customerFirstName: 'Test',
      customerLastName: 'Customer',
      customerEmail: 'test@example.com',
      totalPrice: 99.99,
      currencyCode: 'TRY',
      lines: [
        {
          productName: 'Test Product',
          quantity: 1,
          productCode: 'TEST001',
          barcode: '1234567890123',
          price: 99.99,
          currencyCode: 'TRY'
        }
      ],
      invoiceAddress: {
        fullAddress: 'Test Address, Test District, Test City',
        city: 'İstanbul',
        district: 'Kadıköy',
        postalCode: '34000'
      },
      shipmentAddress: {
        fullAddress: 'Test Address, Test District, Test City',
        city: 'İstanbul',
        district: 'Kadıköy',
        postalCode: '34000'
      },
      shipmentMethod: 'Standard Kargo'
    };
  }
}

// Singleton instance
const trendyolService = new TrendyolService();

// Export functions
const startPolling = (io) => {
  if (process.env.ENABLE_POLLING === 'true') {
    trendyolService.startPolling(io);
  }
};

const stopPolling = () => {
  trendyolService.stopPolling();
};

module.exports = {
  trendyolService,
  startPolling,
  stopPolling
};