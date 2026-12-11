import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

// Load .env.local / .env for scripts (Next.js loads them automatically for the app).
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);

export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
