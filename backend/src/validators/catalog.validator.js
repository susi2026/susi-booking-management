import { z } from 'zod';

// OCCASIONS
const occasionFields = z.object({
  name: z.string().trim().min(1).max(150),
  is_wedding: z.boolean(),
  is_active: z.boolean()
}).strict();

export const createOccasionSchema = occasionFields.extend({
  is_wedding: z.boolean().default(false),
  is_active: z.boolean().default(true)
});

export const updateOccasionSchema = occasionFields
  .partial()
  .refine(data => Object.keys(data).length > 0);

// PACKAGES
const packageFields = z.object({
  occasion_id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(150),
  price: z.number().min(0).max(999999999999.99),
  description: z.string().trim().max(5000),
  details: z.record(z.string(), z.unknown()),
  is_active: z.boolean()
}).strict();

export const createPackageSchema = packageFields.extend({
  price: packageFields.shape.price.default(0),
  description: packageFields.shape.description.default(''),
  details: packageFields.shape.details.default({}),
  is_active: packageFields.shape.is_active.default(true)
});

export const updatePackageSchema = packageFields
  .partial()
  .refine(data => Object.keys(data).length > 0);

// ALBUMS
const albumFields = z.object({
  name: z.string().trim().min(1).max(150),
  size: z.string().trim().max(100),
  sheets: z.string().trim().max(100),
  finish: z.string().trim().max(150)
}).strict();

export const createAlbumSchema = albumFields.extend({
  size: albumFields.shape.size.default(''),
  sheets: albumFields.shape.sheets.default(''),
  finish: albumFields.shape.finish.default('')
});

export const updateAlbumSchema = albumFields
  .partial()
  .refine(data => Object.keys(data).length > 0);