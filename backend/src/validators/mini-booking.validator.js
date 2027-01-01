import { z } from 'zod';

const id = z.string().trim().min(1).max(100);

const date = z.string().date();

const time = z.string().regex(
  /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/,
  'Invalid time'
);

const status = z.enum([
  'Pending',
  'Confirmed',
  'In Progress',
  'Completed',
  'Cancelled'
]);

const jsonObject = z.record(
  z.string(),
  z.unknown()
);

const scheduleFields = z.object({
  event_date: date,

  start_time: time.nullable(),

  end_time: time.nullable(),

  location: z.string().trim().max(500),

  notes: z.string().trim().max(5000),

  details: jsonObject
}).strict();

export const createMiniBookingSchema = scheduleFields.extend({
  customer_id: id,

  mini_event_id: id,

  start_time: time.nullable().default(null),

  end_time: time.nullable().default(null),

  location: z.string().trim().max(500).default(''),

  notes: z.string().trim().max(5000).default(''),

  details: jsonObject.default({}),

  additional_charges: z.number()
    .min(0)
    .max(999999999999.99)
    .multipleOf(0.01)
    .default(0),

  discount: z.number()
    .min(0)
    .max(999999999999.99)
    .multipleOf(0.01)
    .default(0)
});

export const updateMiniBookingSchema = scheduleFields
  .partial()
  .refine(
    data => Object.keys(data).length > 0,
    {
      message: 'Provide at least one field to update'
    }
  );

export const miniBookingStatusSchema = z.object({
  status
}).strict();

export const miniBookingListSchema = z.object({
  customer_id: id.optional(),

  mini_event_id: id.optional(),

  status: status.optional(),

  from: date.optional(),

  to: date.optional(),

  search: z.string().trim().max(100).default(''),

  page: z.coerce.number()
    .int().min(1).max(100000).default(1),

  limit: z.coerce.number()
    .int().min(1).max(100).default(20)
}).refine(
  data => !data.from || !data.to || data.from <= data.to,
  {
    message: 'Invalid date range'
  }
);