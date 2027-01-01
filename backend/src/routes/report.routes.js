import { Router } from 'express';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  getDashboard,
  getFinancialReport,
  getBookingReport,
  getPaymentReport,
  getOutstandingReport,
  getCalendarReport
} from '../controllers/report.controller.js';

const router = Router();

const manage = authorize('admin', 'manager');

router.use(authenticate);

router.use(
  authorize('admin', 'manager', 'staff')
);

router.get(
  '/dashboard',
  manage,
  getDashboard
);

router.get(
  '/financial',
  manage,
  getFinancialReport
);

router.get(
  '/bookings',
  manage,
  getBookingReport
);

router.get(
  '/payments',
  manage,
  getPaymentReport
);

router.get(
  '/outstanding',
  manage,
  getOutstandingReport
);

router.get(
  '/calendar',
  getCalendarReport
);

export default router;