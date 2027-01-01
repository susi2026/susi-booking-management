import { z } from 'zod';

export const updateSettingsSchema = z.object({
  name: z.string().trim().min(1).max(150),

  email: z.union([
    z.string().trim().email(),
    z.literal('')
  ]).nullable(),

  phone: z.string().trim().max(30).nullable(),

  address: z.string().trim().max(1000).nullable()

}).strict().partial().refine(
  data => Object.keys(data).length > 0,
  {
    message: 'Provide at least one setting'
  }
);

export const createStaffSchema = z.object({
  full_name: z.string().trim().min(1).max(150),

  email: z.string().trim().email().toLowerCase(),

  password: z.string()
    .min(12)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/)
    .regex(/[^A-Za-z0-9]/),

  role: z.enum([
    'manager',
    'staff'
  ]).default('staff')

}).strict();

export const updateStaffSchema = z.object({
  full_name: z.string().trim().min(1).max(150),

  role: z.enum([
    'manager',
    'staff'
  ]),

  is_active: z.boolean()

}).strict().partial().refine(
  data => Object.keys(data).length > 0,
  {
    message: 'Provide at least one field'
  }
);

export const managementListSchema = z.object({
  page: z.coerce.number()
    .int().min(1).max(100000).default(1),

  limit: z.coerce.number()
    .int().min(1).max(100).default(20),

  action: z.string().trim().max(100).optional(),

  entity_type: z.string().trim().max(100).optional()

});