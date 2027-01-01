import { z } from 'zod';

const date = z.string().date();

const time = z.string().regex(
  /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/,
  'Invalid time format'
);

const status = z.enum([
  'Pending',
  'Confirmed',
  'In Progress',
  'Completed',
  'Cancelled'
]);

const eventFields = z.object({
  label: z.string().trim().min(1).max(150),

  event_date: date,

  start_time: time.nullable(),

  end_time: time.nullable(),

  location: z.string().trim().max(500),

  status,

  notes: z.string().trim().max(5000),

  details: z.record(z.string(), z.unknown())
}).strict();

export const createBookingEventSchema = eventFields.extend({
  start_time: eventFields.shape.start_time.default(null),

  end_time: eventFields.shape.end_time.default(null),

  location: eventFields.shape.location.default(''),

  status: status.default('Pending'),

  notes: eventFields.shape.notes.default(''),

  details: eventFields.shape.details.default({})
});

export const updateBookingEventSchema = eventFields
  .partial()
  .refine(
    data => Object.keys(data).length > 0,
    {
      message: 'Provide at least one field to update'
    }
  );

export const eventStatusSchema = z.object({
  status
}).strict();

export const eventListSchema = z.object({
  booking_id: z.string().trim().min(1).max(100).optional(),

  from: date.optional(),

  to: date.optional(),

  status: status.optional(),

  page: z.coerce.number().int().min(1).max(100000).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(50)
}).refine(
  data => !data.from || !data.to || data.from <= data.to,
  {
    message: 'Invalid date range'
  }
);