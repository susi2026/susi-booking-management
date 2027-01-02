
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';

import { env } from './config/env.js';

import storageRoutes from './routes/storage.routes.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import customerRoutes from './routes/customer.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import bookingEventRoutes from './routes/booking-event.routes.js';
import miniBookingRoutes from './routes/mini-booking.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import reportRoutes from './routes/report.routes.js';
import managementRoutes from './routes/management.routes.js';
import teamRoutes from './routes/team.routes.js';

import {
  notFound,
  errorHandler
} from './middleware/error-handler.js';

import {
  occasionRoutes,
  packageRoutes,
  albumRoutes,
  miniEventRoutes
} from './routes/catalog.routes.js';

const app = express();

app.disable('x-powered-by');

// --------------------------------------------------
// REQUEST LOGGING
// --------------------------------------------------

app.use((req, res, next) => {
  const startTime = Date.now();

  res.on('finish', () => {
    console.log(JSON.stringify({
      type: 'http_request',
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      responseTime: Date.now() - startTime,
      timestamp: new Date().toISOString()
    }));
  });

  next();
});

// --------------------------------------------------
// CORS CONFIGURATION
// --------------------------------------------------

const allowedOrigins = env.CORS_ORIGIN
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

// --------------------------------------------------
// SECURITY MIDDLEWARE
// --------------------------------------------------

app.use(helmet());

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    const error = new Error('Origin not allowed by CORS');
    error.statusCode = 403;

    return callback(error);
  },

  methods: [
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS'
  ],

  allowedHeaders: [
    'Content-Type',
    'Authorization'
  ]
}));

// --------------------------------------------------
// BODY PARSING
// --------------------------------------------------

app.use(express.json({
  limit: '1mb'
}));

app.use(express.urlencoded({
  extended: false,
  limit: '1mb'
}));

// --------------------------------------------------
// RATE LIMITING
// --------------------------------------------------

app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,

  message: {
    success: false,
    message: 'Too many requests. Please try again later.'
  }
}));

// --------------------------------------------------
// API ROOT
// --------------------------------------------------

app.get(env.API_PREFIX, (req, res) => {
  return res.json({
    success: true,
    data: {
      name: 'SUSI Photography Studio API',
      version: '1.0.0'
    }
  });
});

// --------------------------------------------------
// HEALTH ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/health`,
  healthRoutes
);

// --------------------------------------------------
// AUTHENTICATION ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/auth`,
  authRoutes
);

// --------------------------------------------------
// CUSTOMER ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/customers`,
  customerRoutes
);

// --------------------------------------------------
// CATALOG ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/occasions`,
  occasionRoutes
);

app.use(
  `${env.API_PREFIX}/packages`,
  packageRoutes
);

app.use(
  `${env.API_PREFIX}/albums`,
  albumRoutes
);

app.use(
  `${env.API_PREFIX}/mini-events`,
  miniEventRoutes
);

// --------------------------------------------------
// BOOKING ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/bookings`,
  bookingRoutes
);

app.use(
  `${env.API_PREFIX}/booking-events`,
  bookingEventRoutes
);

app.use(
  `${env.API_PREFIX}/mini-bookings`,
  miniBookingRoutes
);

// --------------------------------------------------
// PAYMENT ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/payments`,
  paymentRoutes
);

// --------------------------------------------------
// REPORT ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/reports`,
  reportRoutes
);

// --------------------------------------------------
// MANAGEMENT ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/management`,
  managementRoutes
);

// --------------------------------------------------
// STORAGE ROUTES
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/storage`,
  storageRoutes
);

// --------------------------------------------------
// ERROR HANDLING
// --------------------------------------------------

app.use(
  `${env.API_PREFIX}/team`,
  teamRoutes
);

app.use(notFound);

// Handle team scheduling conflicts from booking routes.
app.use((error, req, res, next) => {
  if (error?.code === '23P01') {
    return res.status(409).json({
      success: false,
      message:
        'One or more assigned team members are already ' +
        'booked during the selected time.'
    });
  }

  if (
    error?.code === 'P0001' &&
    error.message?.startsWith('Team:')
  ) {
    return res.status(409).json({
      success: false,
      message: error.message.replace(/^Team:\s*/, '')
    });
  }

  return next(error);
});

app.use(errorHandler);

// --------------------------------------------------
// EXPORT APPLICATION
// --------------------------------------------------

export default app;
