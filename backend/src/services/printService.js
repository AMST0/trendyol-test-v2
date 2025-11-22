const axios = require('axios');
const { db } = require('../db/database');
const logger = require('../utils/logger');

class PrintService {
  constructor() {
    this.printNodeApiKey = process.env.PRINTNODE_API_KEY;
    this.defaultPrinterId = process.env.PRINTER_ID;
    this.printNodeBaseUrl = 'https://api.printnode.com';
    this.retryAttempts = 3;
    this.retryDelay = 2000;

    // Create axios instance for PrintNode
    if (this.printNodeApiKey) {
      this.printNodeApi = axios.create({
        baseURL: this.printNodeBaseUrl,
        timeout: 30000,
        headers: {
          'Authorization': `Basic ${Buffer.from(this.printNodeApiKey + ':').toString('base64')}`,
          'Content-Type': 'application/json'
        }
      });
      logger.info('PrintNode API configured');
    } else {
      logger.warn('PrintNode API key not configured');
    }
  }

  // Get available printers from PrintNode
  async getPrinters() {
    if (!this.printNodeApi) {
      throw new Error('PrintNode API not configured');
    }

    try {
      const response = await this.printNodeApi.get('/printers');
      const printers = response.data;
      
      logger.info(`Retrieved ${printers.length} printers from PrintNode`);
      return printers;
    } catch (error) {
      logger.error('Failed to get printers from PrintNode:', error.message);
      throw error;
    }
  }

  // Test printer connectivity
  async testPrinter(printerId = null) {
    const targetPrinterId = printerId || this.defaultPrinterId;
    
    if (!targetPrinterId) {
      throw new Error('No printer ID specified');
    }

    try {
      const testLabel = this.generateTestLabel();
      await this.printLabel(testLabel, targetPrinterId);
      return { success: true, message: 'Test print sent successfully' };
    } catch (error) {
      logger.error('Printer test failed:', error.message);
      return { success: false, message: error.message };
    }
  }

  // Generate ZPL label for order
  generateZPLLabel(order) {
    if (!order || !order.orderNumber) {
      throw new Error('Invalid order data for label generation');
    }

    const zpl = `
^XA
^MMT
^PW812
^LL0203
^LS0
^FT41,42^A0N,28,28^FH\\^FDSipariş No: ${order.orderNumber}^FS
^FT41,80^A0N,20,20^FH\\^FDTarih: ${new Date(order.orderDate).toLocaleDateString('tr-TR')}^FS
^FT41,110^A0N,20,20^FH\\^FDMüşteri: ${order.customer?.firstName || ''} ${order.customer?.lastName || ''}^FS
${order.lines?.map((line, index) => 
  `^FT41,${140 + (index * 25)}^A0N,18,18^FH\\^FD${line.productName} (${line.quantity} adet)^FS`
).join('') || ''}
^FT41,${160 + (order.lines?.length || 0) * 25}^A0N,16,16^FH\\^FDToplam: ${order.totalAmount || 0} ${order.currencyCode || 'TRY'}^FS
^FT41,${185 + (order.lines?.length || 0) * 25}^A0N,14,14^FH\\^FDYazdırma: ${new Date().toLocaleString('tr-TR')}^FS
^XZ`;

    return zpl.trim();
  }

  // Generate test label
  generateTestLabel() {
    const zpl = `
^XA
^MMT
^PW812
^LL0203
^LS0
^FT41,42^A0N,28,28^FH\\^FDTEST LABEL^FS
^FT41,80^A0N,20,20^FH\\^FDTarih: ${new Date().toLocaleDateString('tr-TR')}^FS
^FT41,110^A0N,20,20^FH\\^FDPrinter Test^FS
^FT41,140^A0N,16,16^FH\\^FDTrendyol Otomasyon Sistemi^FS
^FT41,165^A0N,14,14^FH\\^FDYazdırma: ${new Date().toLocaleString('tr-TR')}^FS
^XZ`;

    return zpl.trim();
  }

  // Print label via PrintNode
  async printLabel(zplContent, printerId = null, orderId = null) {
    const targetPrinterId = printerId || this.defaultPrinterId;
    
    if (!targetPrinterId) {
      throw new Error('No printer ID specified');
    }

    if (!this.printNodeApi) {
      throw new Error('PrintNode API not configured');
    }

    const printJob = {
      printerId: parseInt(targetPrinterId),
      title: orderId ? `Order ${orderId}` : 'Test Print',
      contentType: 'raw_base64',
      content: Buffer.from(zplContent).toString('base64'),
      source: 'Trendyol Automation'
    };

    let lastError = null;
    
    // Retry mechanism
    for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
      try {
        logger.info(`Print attempt ${attempt}/${this.retryAttempts} for ${orderId ? 'order ' + orderId : 'test'}`);
        
        const response = await this.printNodeApi.post('/printjobs', printJob);
        
        if (response.data && response.data.length > 0) {
          const jobId = response.data[0];
          logger.info(`Print job submitted successfully: ${jobId}`);
          
          // Log successful print
          if (orderId) {
            await db.createLog({
              userId: null,
              orderId: orderId,
              action: 'label_printed',
              details: {
                printerId: targetPrinterId,
                jobId: jobId,
                attempt: attempt
              }
            });

            // Update order printed status
            await db.updateOrder(orderId, { printed: true });
          }
          
          return {
            success: true,
            jobId: jobId,
            message: 'Label printed successfully',
            attempt: attempt
          };
        } else {
          throw new Error('No job ID returned from PrintNode');
        }
      } catch (error) {
        lastError = error;
        logger.error(`Print attempt ${attempt} failed:`, {
          message: error.message,
          status: error.response?.status,
          data: error.response?.data
        });

        // Wait before retry (except on last attempt)
        if (attempt < this.retryAttempts) {
          await this.delay(this.retryDelay);
        }
      }
    }

    // All attempts failed
    logger.error('All print attempts failed:', lastError.message);
    
    // Log failed print
    if (orderId) {
      await db.createLog({
        userId: null,
        orderId: orderId,
        action: 'label_print_failed',
        details: {
          printerId: targetPrinterId,
          error: lastError.message,
          attempts: this.retryAttempts
        }
      });
    }

    throw new Error(`Print failed after ${this.retryAttempts} attempts: ${lastError.message}`);
  }

  // Auto print label for order
  async autoPrintLabel(order) {
    try {
      logger.info(`Auto-printing label for order: ${order.orderNumber}`);
      
      const zplContent = this.generateZPLLabel(order);
      const result = await this.printLabel(zplContent, null, order.id);
      
      logger.info(`Auto-print successful for order: ${order.orderNumber}`);
      return result;
    } catch (error) {
      logger.error(`Auto-print failed for order ${order.orderNumber}:`, error.message);
      throw error;
    }
  }

  // Manual print (reprint) label for order
  async reprintLabel(orderId) {
    try {
      const order = await db.getOrderById(orderId);
      if (!order) {
        throw new Error('Order not found');
      }

      logger.info(`Reprinting label for order: ${order.orderNumber}`);
      
      const zplContent = this.generateZPLLabel(order);
      const result = await this.printLabel(zplContent, null, orderId);
      
      // Log reprint action
      await db.createLog({
        userId: null, // TODO: Get from request context
        orderId: orderId,
        action: 'label_reprinted',
        details: {
          orderNumber: order.orderNumber,
          jobId: result.jobId
        }
      });
      
      logger.info(`Reprint successful for order: ${order.orderNumber}`);
      return result;
    } catch (error) {
      logger.error(`Reprint failed for order ID ${orderId}:`, error.message);
      throw error;
    }
  }

  // QZ Tray alternative (for local printing)
  generateQZTrayCommand(order) {
    const zplContent = this.generateZPLLabel(order);
    
    return {
      type: 'print',
      printer: this.defaultPrinterId || 'Default Printer',
      data: [{
        type: 'raw',
        format: 'plain',
        data: zplContent
      }]
    };
  }

  // Get print history for order
  async getPrintHistory(orderId) {
    try {
      const logs = await db.getLogs();
      const printLogs = logs.filter(log => 
        log.orderId === orderId && 
        (log.action === 'label_printed' || log.action === 'label_reprinted' || log.action === 'label_print_failed')
      );
      
      return printLogs;
    } catch (error) {
      logger.error(`Failed to get print history for order ${orderId}:`, error.message);
      throw error;
    }
  }

  // Utility function for delays
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Get print service status
  getStatus() {
    return {
      configured: !!this.printNodeApi,
      apiKey: !!this.printNodeApiKey,
      defaultPrinter: this.defaultPrinterId,
      retryAttempts: this.retryAttempts,
      retryDelay: this.retryDelay
    };
  }

  // Update printer settings
  updateSettings(settings) {
    if (settings.defaultPrinterId) {
      this.defaultPrinterId = settings.defaultPrinterId;
    }
    if (settings.retryAttempts) {
      this.retryAttempts = settings.retryAttempts;
    }
    if (settings.retryDelay) {
      this.retryDelay = settings.retryDelay;
    }
    
    logger.info('Print service settings updated:', settings);
  }
}

// Singleton instance
const printService = new PrintService();

module.exports = {
  printService
};