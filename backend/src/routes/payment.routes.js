import { Router } from 'express';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  validate
} from '../validators/auth.validator.js';

import {
  createPaymentSchema
} from '../validators/payment.validator.js';

import {
  createPayment,
  getPayments,
  getPayment,
  getBalance,
  getReceipt
} from '../controllers/payment.controller.js';

const router = Router();

const manage = authorize('admin', 'manager');

router.use(authenticate);

router.use(
  authorize('admin', 'manager', 'staff')
);

router.get(
  '/:type',
  getPayments
);

router.get(
  '/:type/booking/:bookingId',
  getPayments
);

router.get(
  '/:type/booking/:bookingId/balance',
  getBalance
);

router.post(
  '/:type/booking/:bookingId',
  manage,
  validate(createPaymentSchema),
  createPayment
);

router.get(
  '/:type/:id/receipt',
  getReceipt
);

router.get(
  '/:type/:id',
  getPayment
);

export default router;