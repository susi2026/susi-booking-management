import { z } from 'zod';

const money = z.number()
  .min(0)
  .max(999999999999.99)
  .multipleOf(0.01);

const miniEventFields = z.object({
  name: z.string().trim().min(1).max(150),

  description: z.string().trim().max(5000),

  price: money,

  items: z.array(
    z.union([
      z.string().trim().min(1).max(500),
      z.record(z.string(), z.unknown())
    ])
  ).max(100),

  details: z.record(z.string(), z.unknown()),

  is_active: z.boolean()
}).strict();

export const createMiniEventSchema = miniEventFields.extend({
  description: miniEventFields.shape.description.default(''),

  price: money.default(0),

  items: miniEventFields.shape.items.default([]),

  details: miniEventFields.shape.details.default({}),

  is_active: z.boolean().default(true)
});

export const updateMiniEventSchema = miniEventFields
  .partial()
  .refine(
    data => Object.keys(data).length > 0,
    {
      message: 'Provide at least one field to update'
    }
  );