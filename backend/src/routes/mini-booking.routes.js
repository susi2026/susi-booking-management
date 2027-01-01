import { Router } from 'express';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  validate
} from '../validators/auth.validator.js';

import {
  createMiniBookingSchema,
  updateMiniBookingSchema,
  miniBookingStatusSchema
} from '../validators/mini-booking.validator.js';

import {
  createMiniBooking,
  getMiniBookings,
  getMiniBooking,
  updateMiniBooking,
  updateMiniBookingStatus,
  cancelMiniBooking
} from '../controllers/mini-booking.controller.js';

const router = Router();

const manage = authorize('admin', 'manager');

router.use(authenticate);

router.use(
  authorize('admin', 'manager', 'staff')
);

router.get('/', getMiniBookings);

router.get('/:id', getMiniBooking);

router.post(
  '/',
  manage,
  validate(createMiniBookingSchema),
  createMiniBooking
);

router.patch(
  '/:id',
  manage,
  validate(updateMiniBookingSchema),
  updateMiniBooking
);

router.patch(
  '/:id/status',
  manage,
  validate(miniBookingStatusSchema),
  updateMiniBookingStatus
);

router.post(
  '/:id/cancel',
  manage,
  cancelMiniBooking
);

export default router;