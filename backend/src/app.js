import storageRoutes from './routes/storage.routes.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';

import { env } from './config/env.js';


import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import customerRoutes from './routes/customer.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import bookingEventRoutes from './routes/booking-event.routes.js';
import miniBookingRoutes from './routes/mini-booking.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import reportRoutes from './routes/report.routes.js';
import managementRoutes from './routes/management.routes.js';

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

const allowedOrigins = env.CORS_ORIGIN
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.use(pinoHttp({
  redact: [
    'req.headers.authorization',
    'req.headers.cookie',
    'res.headers["set-cookie"]'
  ]
}));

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

app.use(express.json({ limit: '1mb' }));

app.use(express.urlencoded({
  extended: false,
  limit: '1mb'
}));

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

app.get(env.API_PREFIX, (req, res) => {
  return res.json({
    success: true,
    data: {
      name: 'SUSI Photography Studio API',
      version: '1.0.0'
    }
  });
});

app.use(
  `${env.API_PREFIX}/health`,
  healthRoutes
);
app.use(
  `${env.API_PREFIX}/auth`,
  authRoutes
);
app.use(
  `${env.API_PREFIX}/customers`,
  customerRoutes
);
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
  `${env.API_PREFIX}/bookings`,
  bookingRoutes
);
app.use(
  `${env.API_PREFIX}/booking-events`,
  bookingEventRoutes
);
app.use(
  `${env.API_PREFIX}/mini-events`,
  miniEventRoutes
);

app.use(
  `${env.API_PREFIX}/mini-bookings`,
  miniBookingRoutes
);
app.use(
  `${env.API_PREFIX}/payments`,
  paymentRoutes
);
app.use(
  `${env.API_PREFIX}/reports`,
  reportRoutes
);
app.use(
  `${env.API_PREFIX}/management`,
  managementRoutes
);
app.use(`${env.API_PREFIX}/storage`, storageRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;