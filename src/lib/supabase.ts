import { measuredFetch } from './apiMetrics';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  supabaseUrl !== 'https://your-project.supabase.co' &&
  !supabaseUrl.includes('placeholder')
);

// Create real client if keys exist, else lightweight placeholder
export const supabase = isSupabaseConfigured 
  ? createClient(supabaseUrl, supabaseAnonKey, { global: { fetch: measuredFetch } })
  : (null as any);
