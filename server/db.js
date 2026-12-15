import { createClient } from "@supabase/supabase-js";

/**
 * Creates a server-only Supabase client.
 *
 * Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the Hostinger
 * Web App environment. Never expose the service-role key to the desktop
 * renderer, browser, or public API responses.
 *
 * This client is separate from the existing pg-based PostgreSQL migration
 * runner, which continues to use DATABASE_URL.
 */
export function createSupabaseAdminClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
