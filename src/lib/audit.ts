import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function logAdminAction(actorId: string, action: string, target?: string, details: Record<string, unknown> = {}) {
  await createAdminClient().from("admin_audit_log").insert({ actor_id: actorId, action, target, details });
}
