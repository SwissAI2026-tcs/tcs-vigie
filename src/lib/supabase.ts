import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && anonKey);

// When the backend env vars are absent the app must still boot: Line-1
// on-device checks never need Supabase. Any cloud call through this client
// throws a catchable 'supabase_not_configured' error on first use instead of
// crashing the whole bundle at module load.
const deny: unknown = new Proxy(function () {}, {
  get: () => deny,
  apply: () => {
    throw new Error('supabase_not_configured');
  },
});

export const supabase: SupabaseClient = supabaseConfigured
  ? createClient(url as string, anonKey as string, {
      auth: { persistSession: false },
    })
  : (deny as SupabaseClient);
