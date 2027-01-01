import { Router } from 'express';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  validate
} from '../validators/auth.validator.js';

import {
  createBookingSchema,
  updateBookingSchema,
  bookingStatusSchema
} from '../validators/booking.validator.js';

import {
  createBooking,
  getBookings,
  getBooking,
  updateBooking,
  updateBookingStatus
} from '../controllers/booking.controller.js';

const router = Router();

router.use(authenticate);

router.use(
  authorize('admin', 'manager', 'staff')
);

router.get('/', getBookings);

router.get('/:id', getBooking);

router.post(
  '/',
  authorize('admin', 'manager'),
  validate(createBookingSchema),
  createBooking
);

router.patch(
  '/:id',
  authorize('admin', 'manager'),
  validate(updateBookingSchema),
  updateBooking
);

router.patch(
  '/:id/status',
  authorize('admin', 'manager'),
  validate(bookingStatusSchema),
  updateBookingStatus
);

export default router;