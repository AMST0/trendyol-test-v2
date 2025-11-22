const { db } = require('../db/database');

async function getStats(req, res) {
  try {
    const stats = await db.getStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error', message: 'Failed to get stats' });
  }
}

module.exports = { getStats };