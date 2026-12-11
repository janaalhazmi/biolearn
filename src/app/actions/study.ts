"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActiveUser } from "@/lib/auth/session";
import { aiEnabled } from "@/lib/ai/client";
import { generateSlideExplanation } from "@/lib/ai/slides";
import { hashKey, rateLimit } from "@/lib/rate-limit";

const slideId = z.string().regex(/^[a-z0-9]+-\d{3}$/);
const lectureId = z.string().regex(/^[a-z0-9]+-l\d+$/);

export async function setSlideComplete(id: string, complete: boolean) {
  const session = await getActiveUser();
  if (!session || !slideId.safeParse(id).success) return { error: "Unauthorized" };
  const { supabase, user } = session;
  if (complete) {
    // lecture_id comes from the DB, not the client.
    const { data: slide } = await supabase.from("slides").select("lecture_id").eq("id", id).single();
    if (!slide) return { error: "Slide not found" };
    const { error } = await supabase.from("slide_progress").upsert({ user_id: user.id, slide_id: id, lecture_id: slide.lecture_id }, { onConflict: "user_id,slide_id", ignoreDuplicates: true });
    if (error) return { error: "Could not save progress" };
  } else {
    await supabase.from("slide_progress").delete().eq("user_id", user.id).eq("slide_id", id);
  }
  return { ok: true };
}

export async function completeLecture(id: string) {
  const session = await getActiveUser();
  if (!session || !lectureId.safeParse(id).success) return { error: "Unauthorized" };
  const { supabase, user } = session;
  const { data: slides } = await supabase.from("slides").select("id").eq("lecture_id", id);
  if (slides?.length) {
    await supabase.from("slide_progress").upsert(slides.map((s) => ({ user_id: user.id, slide_id: s.id, lecture_id: id })), { onConflict: "user_id,slide_id", ignoreDuplicates: true });
  }
  revalidatePath(`/lectures/${id}`);
  return { ok: true };
}

export async function toggleBookmark(id: string, on: boolean) {
  const session = await getActiveUser();
  if (!session || !slideId.safeParse(id).success) return { error: "Unauthorized" };
  const { supabase, user } = session;
  if (on) await supabase.from("bookmarks").upsert({ user_id: user.id, slide_id: id }, { onConflict: "user_id,slide_id" });
  else await supabase.from("bookmarks").delete().eq("user_id", user.id).eq("slide_id", id);
  return { ok: true };
}

const studySchema = z.object({
  seconds: z.number().int().min(5).max(600),
  lectureId: lectureId.nullable(),
  activity: z.enum(["reading", "listening", "flashcards", "exam", "assistant"]),
});

export async function logStudyTime(input: z.infer<typeof studySchema>) {
  const session = await getActiveUser();
  const parsed = studySchema.safeParse(input);
  if (!session || !parsed.success) return;
  const limit = await rateLimit(hashKey("study", session.user.id), { max: 90, windowSeconds: 3600 });
  if (!limit.allowed) return;
  await session.supabase.from("study_sessions").insert({
    user_id: session.user.id,
    lecture_id: parsed.data.lectureId,
    activity: parsed.data.activity,
    seconds: parsed.data.seconds,
  });
}

export async function requestExplanation(id: string) {
  const session = await getActiveUser();
  if (!session || !slideId.safeParse(id).success) return { error: "Unauthorized" };
  if (!aiEnabled()) return { error: "AI explanations aren't configured on this server yet." };
  const limit = await rateLimit(hashKey("explain", session.user.id), { max: 40, windowSeconds: 3600 });
  if (!limit.allowed) return { error: "You've requested many explanations — please wait a little." };
  try {
    await generateSlideExplanation(id);
    return { ok: true };
  } catch (e) {
    console.error("explain failed", e instanceof Error ? e.message : e);
    return { error: "We couldn't generate this explanation right now. Please try again." };
  }
}
