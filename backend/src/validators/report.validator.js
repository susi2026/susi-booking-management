import { z } from 'zod';

const date = z.string().date();

export const reportFilterSchema = z.object({
  from: date.optional(),

  to: date.optional(),

  booking_type: z.enum([
    'booking',
    'mini'
  ]).optional(),

  status: z.enum([
    'Pending',
    'Confirmed',
    'In Progress',
    'Completed',
    'Cancelled'
  ]).optional(),

  payment_status: z.enum([
    'Unpaid',
    'Partially paid',
    'Fully paid'
  ]).optional(),

  payment_method: z.enum([
    'Cash',
    'Card',
    'Bank Transfer',
    'Cheque',
    'Online Payment'
  ]).optional(),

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

export const financialReportSchema = z.object({
  from: date,
  to: date
}).refine(
  data => data.from <= data.to,
  {
    message: 'Invalid date range'
  }
);