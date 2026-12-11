import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getClientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export function hashKey(...parts: string[]) {
  return createHash("sha256")
    .update(`${process.env.RATE_LIMIT_SALT ?? ""}:${parts.join(":").toLowerCase()}`)
    .digest("hex")
    .slice(0, 40);
}

/**
 * DB-backed sliding window (works across serverless instances).
 * `record: false` lets callers check without counting (e.g. only count failures).
 */
export async function rateLimit(
  key: string,
  { max, windowSeconds, record = true }: { max: number; windowSeconds: number; record?: boolean },
) {
  const db = createAdminClient();
  const since = new Date(Date.now() - windowSeconds * 1000).toISOString();
  const { count } = await db
    .from("rate_limit_hits")
    .select("id", { count: "exact", head: true })
    .eq("key", key)
    .gte("created_at", since);
  const used = count ?? 0;
  if (used >= max) return { allowed: false, remaining: 0 };
  if (record) await db.from("rate_limit_hits").insert({ key });
  return { allowed: true, remaining: max - used - (record ? 1 : 0) };
}

export async function recordHit(key: string) {
  await createAdminClient().from("rate_limit_hits").insert({ key });
}

export async function clearHits(key: string) {
  await createAdminClient().from("rate_limit_hits").delete().eq("key", key);
}
