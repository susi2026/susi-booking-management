import app from './app.js';

import {
  env,
  r2Configured
} from './config/env.js';

import {
  checkDatabaseConnection
} from './database/supabase.js';

async function startServer() {
  try {
    console.log('Starting SUSI Studio Backend...');

    await checkDatabaseConnection();

    console.log('Supabase database connected successfully');

    console.log(
      r2Configured
        ? 'Cloudflare R2 credentials configured'
        : 'Cloudflare R2 postponed'
    );

    const server = app.listen(env.PORT, '127.0.0.1', () => {
      console.log('----------------------------------------');
      console.log('SUSI Photography Studio Backend');
      console.log(`Environment: ${env.NODE_ENV}`);
      console.log(`Server: http://127.0.0.1:${env.PORT}`);
      console.log(`API: http://127.0.0.1:${env.PORT}${env.API_PREFIX}`);
      console.log('----------------------------------------');
    });

    server.on('error', error => {
      console.error('Server error:', error.message);
      process.exit(1);
    });

    function shutdown(signal) {
      console.log(`${signal} received. Shutting down...`);

      const timeout = setTimeout(() => {
        process.exit(1);
      }, 10000);

      timeout.unref();

      server.close(() => {
        clearTimeout(timeout);
        process.exit(0);
      });
    }

    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));

  } catch (error) {
    console.error('Backend startup failed:', error.message);
    process.exit(1);
  }
}

startServer();