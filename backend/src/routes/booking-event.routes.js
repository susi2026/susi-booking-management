import { Router } from 'express';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  validate
} from '../validators/auth.validator.js';

import {
  createBookingEventSchema,
  updateBookingEventSchema,
  eventStatusSchema
} from '../validators/booking-event.validator.js';

import {
  getEvents,
  getEvent,
  createEvent,
  updateEvent,
  updateEventStatus,
  cancelEvent
} from '../controllers/booking-event.controller.js';

const router = Router();

const manage = authorize('admin', 'manager');

router.use(authenticate);

router.use(
  authorize('admin', 'manager', 'staff')
);

router.get('/', getEvents);

router.get('/:id', getEvent);

router.post(
  '/booking/:bookingId',
  manage,
  validate(createBookingEventSchema),
  createEvent
);

router.patch(
  '/:id',
  manage,
  validate(updateBookingEventSchema),
  updateEvent
);

router.patch(
  '/:id/status',
  manage,
  validate(eventStatusSchema),
  updateEventStatus
);

router.post(
  '/:id/cancel',
  manage,
  cancelEvent
);

export default router;