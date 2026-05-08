import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/**
 * Server Component / Route Handler 内で使う Supabase クライアント。
 * 認証なし運用なので anon key で全員共通(セッション保持なし)。
 */
export function getSupabaseServerClient() {
  return createClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
