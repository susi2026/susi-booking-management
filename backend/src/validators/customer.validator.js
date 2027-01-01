import { z } from 'zod';

const customerFields = z.object({
  name: z.string().trim().min(1).max(150),

  phone: z.string().trim().max(30),

  whatsapp: z.string().trim().max(30),

  email: z.union([
    z.string().trim().email().max(254),
    z.literal('')
  ]),

  address: z.string().trim().max(1000)
}).strict();

export const createCustomerSchema = customerFields.extend({
  phone: customerFields.shape.phone.default(''),
  whatsapp: customerFields.shape.whatsapp.default(''),
  email: customerFields.shape.email.default(''),
  address: customerFields.shape.address.default('')
});

export const updateCustomerSchema = customerFields
  .partial()
  .refine(
    data => Object.keys(data).length > 0,
    {
      message: 'Provide at least one field to update'
    }
  );

export const customerListSchema = z.object({
  search: z.string().trim().max(100).default(''),

  page: z.coerce.number().int().min(1).max(100000).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(20)
});