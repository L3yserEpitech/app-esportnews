import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

let client: SupabaseClient | null = null;

// Created on first use: createClient throws without a URL, and building the
// pages must not depend on the Supabase variables (Vercel previews have none).
export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    if (!client) {
      if (!supabaseUrl || !supabaseAnonKey) console.error('Missing Supabase environment variables');
      client = createClient(supabaseUrl, supabaseAnonKey);
    }
    return Reflect.get(client, prop);
  },
});
