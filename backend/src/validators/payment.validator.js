import { z } from 'zod';

export const paymentTypeSchema = z.enum([
  'booking',
  'mini'
]);

export const createPaymentSchema = z.object({
  request_id: z.string().uuid(),

  amount: z.number()
    .positive()
    .max(999999999999.99)
    .multipleOf(0.01),

  payment_date: z.string().date().optional(),

  payment_method: z.enum([
    'Cash',
    'Card',
    'Bank Transfer',
    'Cheque',
    'Online Payment'
  ]),

  reference: z.string()
    .trim()
    .max(150)
    .default(''),

  notes: z.string()
    .trim()
    .max(5000)
    .default('')
}).strict();

export const paymentListSchema = z.object({
  from: z.string().date().optional(),

  to: z.string().date().optional(),

  payment_method: z.enum([
    'Cash',
    'Card',
    'Bank Transfer',
    'Cheque',
    'Online Payment'
  ]).optional(),

  page: z.coerce.number()
    .int()
    .min(1)
    .max(100000)
    .default(1),

  limit: z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(20)
}).refine(
  data => !data.from || !data.to || data.from <= data.to,
  {
    message: 'Invalid date range'
  }
);