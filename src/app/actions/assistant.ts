"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";

export async function deleteThreadAction(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("threadId"));
  if (!id.success) return;
  const { supabase, user } = await requireUser();
  // RLS: students may only delete their own messages.
  await supabase.from("assistant_messages").delete().eq("user_id", user.id).eq("thread_id", id.data);
  redirect("/assistant?new=1");
}
