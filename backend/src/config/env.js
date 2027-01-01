import dotenv from 'dotenv';
import { z } from 'zod';

if (!process.env.CLOUDFLARE_WORKER) {
  dotenv.config();
}

const schema = z.object({
  NODE_ENV: z.enum([
    'development',
    'production',
    'test'
  ]).default('development'),

  PORT: z.coerce.number().int().min(1).max(65535).default(4100),

  API_PREFIX: z.string().default('/api/v1'),

  SUPABASE_URL: z.string().url(),

  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),

  SUPABASE_SECRET_KEY: z.string().min(1),

  CORS_ORIGIN: z.string().default(
    'http://127.0.0.1:4173,http://localhost:4173'
  ),

  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_BUCKET_NAME: z.string().default('susi-studio-storage')
});

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error(
    'Invalid environment configuration:',
    result.error.issues.map(issue => ({
      field: issue.path.join('.'),
      message: issue.message
    }))
  );

  throw new Error(
  'Invalid environment configuration: ' +
  result.error.issues
    .map(issue => issue.path.join('.'))
    .join(', ')
);
}

export const env = result.data;

export const r2Configured = Boolean(
  env.R2_ACCOUNT_ID &&
  env.R2_ACCESS_KEY_ID &&
  env.R2_SECRET_ACCESS_KEY &&
  env.R2_BUCKET_NAME
);