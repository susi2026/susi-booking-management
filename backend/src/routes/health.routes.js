import { Router } from 'express';

import {
  checkDatabaseConnection
} from '../database/supabase.js';

import {
  r2Configured
} from '../config/env.js';

const router = Router();

router.get('/live', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'SUSI Studio API is running',
    timestamp: new Date().toISOString()
  });
});

router.get('/ready', async (req, res) => {
  try {
    const database = await checkDatabaseConnection();

    return res.status(database ? 200 : 503).json({
      success: database,
      message: database
        ? 'Service is ready'
        : 'Database unavailable',
      services: {
        database: database
          ? 'connected'
          : 'disconnected',

        storage: r2Configured
          ? 'configured'
          : 'not configured'
      }
    });
  } catch (error) {
    req.log?.error({ err: error }, 'Database health check failed');

    return res.status(503).json({
      success: false,
      message: 'Service is not ready',
      services: {
        database: 'disconnected',
        storage: r2Configured
          ? 'configured'
          : 'not configured'
      }
    });
  }
});

export default router;