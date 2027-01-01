import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

const options = {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false
  }
};

export const supabaseAdmin = createClient(
  env.SUPABASE_URL,
  env.SUPABASE_SECRET_KEY,
  options
);

export function createAuthClient() {
  return createClient(
    env.SUPABASE_URL,
    env.SUPABASE_PUBLISHABLE_KEY,
    options
  );
}

export async function checkDatabaseConnection() {
  const { data, error } = await supabaseAdmin
    .from('studio_settings')
    .select('id')
    .eq('id', 1)
    .single();

  if (error) {
    throw new Error(
      `Supabase connection failed: ${error.message}`
    );
  }

  return Boolean(data);
}