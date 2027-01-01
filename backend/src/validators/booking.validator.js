import { z } from 'zod';

const id = z.string().trim().min(1).max(100);

const date = z.string().date();

const time = z.string().regex(
  /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/,
  'Invalid time'
);

const jsonObject = z.record(
  z.string(),
  z.unknown()
);

const eventSchema = z.object({
  label: z.string().trim().min(1).max(150),

  event_date: date,

  start_time: time.nullable().default(null),

  end_time: time.nullable().default(null),

  location: z.string().trim().max(500).default(''),

  notes: z.string().trim().max(5000).default(''),

  details: jsonObject.default({})
}).strict();

export const createBookingSchema = z.object({
  customer_id: id,

  occasion_id: id,

  package_id: id,

  album_id: id.nullable().default(null),

  booking_date: date.optional(),

  event_date: date,

  location: z.string().trim().max(500).default(''),

  additional_charges: z.number()
    .min(0)
    .max(999999999999.99)
    .multipleOf(0.01)
    .default(0),

  discount: z.number()
    .min(0)
    .max(999999999999.99)
    .multipleOf(0.01)
    .default(0),

  notes: z.string().trim().max(5000).default(''),

  contract_terms: jsonObject.default({}),

  details: jsonObject.default({}),

  events: z.array(eventSchema).max(50).default([])
}).strict();

export const updateBookingSchema = z.object({
  event_date: date,

  location: z.string().trim().max(500),

  notes: z.string().trim().max(5000),

  contract_terms: jsonObject,

  details: jsonObject
})
  .strict()
  .partial()
  .refine(
    data => Object.keys(data).length > 0,
    { message: 'Provide at least one field to update' }
  );

export const bookingStatusSchema = z.object({
  status: z.enum([
    'Pending',
    'Confirmed',
    'In Progress',
    'Completed',
    'Cancelled'
  ])
}).strict();

export const bookingListSchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(20),

  customer_id: id.optional(),

  occasion_id: id.optional(),

  status: z.enum([
    'Pending',
    'Confirmed',
    'In Progress',
    'Completed',
    'Cancelled'
  ]).optional(),

  search: z.string().trim().max(100).default('')
});