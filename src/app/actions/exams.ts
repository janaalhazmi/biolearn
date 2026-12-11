"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getActiveUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAnswer, createAttempt, saveAnswer, submitAttempt, toPublic, type ExamConfig } from "@/lib/exam/service";
import { gradeDeterministic } from "@/lib/exam/grading";
import { DIFFICULTIES, QUESTION_TYPES } from "@/lib/ai/schemas";
import { aiEnabled } from "@/lib/ai/client";
import { generateQuestions } from "@/lib/ai/questions";
import { hashKey, rateLimit } from "@/lib/rate-limit";
import { MODE_META, type FullQuestion } from "@/lib/exam/types";

const uuid = z.string().uuid();
const lectureId = z.string().regex(/^[a-z0-9]+-l\d+$/);
const courseId = z.string().regex(/^[a-z0-9-]{2,40}$/);
// Responses: option id, boolean, free text, or label map — bounded in size.
const responseSchema = z.union([
  z.string().max(8000),
  z.boolean(),
  z.record(z.string().max(8), z.string().max(200)),
  z.null(),
]);

const examSchema = z.object({
  mode: z.enum(["practice", "exam", "challenge", "weakness", "final"]),
  courseId: courseId.optional(),
  lectureIds: z.array(lectureId).max(60).optional(),
  topic: z.string().max(120).optional(),
  types: z.array(z.enum(QUESTION_TYPES)).min(1),
  difficulties: z.array(z.enum(DIFFICULTIES)),
  count: z.number().int().min(1).max(100),
  durationMinutes: z.number().int().min(1).max(240).nullable(),
});

export async function createExamAction(input: ExamConfig): Promise<{ error: string } | never> {
  const session = await getActiveUser();
  if (!session) return { error: "Please sign in again." };
  const parsed = examSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid exam settings." };
  const limit = await rateLimit(hashKey("exam-create", session.user.id), { max: 40, windowSeconds: 3600 });
  if (!limit.allowed) return { error: "You've started many exams recently. Please wait a few minutes." };

  const cfg = parsed.data;
  const { data: course } = cfg.courseId ? await session.supabase.from("courses").select("code").eq("id", cfg.courseId).maybeSingle() : { data: null };
  const { data: lectures } = cfg.lectureIds?.length
    ? await session.supabase.from("lectures").select("number, title, courses(code)").in("id", cfg.lectureIds)
    : { data: null };
  const scope = lectures?.length === 1
    ? `${(lectures[0].courses as unknown as { code: string }).code} L${lectures[0].number}: ${lectures[0].title}`
    : lectures?.length ? `${lectures.length} lectures` : course ? course.code : "All courses";
  const title = `${MODE_META[cfg.mode].label} · ${scope}`;

  const result = await createAttempt(session.user.id, cfg, title.slice(0, 160));
  if ("error" in result) return { error: result.error! };
  redirect(`/exams/${result.id}`);
}

/** Start an administrator-published exam. The config is read server-side, never from the client. */
export async function startPublishedExamAction(form: FormData) {
  const id = uuid.safeParse(form.get("examId"));
  const session = await getActiveUser();
  if (!session || !id.success) redirect("/exams");
  const { data: exam } = await session.supabase.from("published_exams").select("id, title, config").eq("id", id.data).eq("published", true).maybeSingle();
  if (!exam) redirect("/exams");
  const cfg = examSchema.safeParse(exam.config);
  if (!cfg.success) redirect("/exams?error=exam-config");
  const limit = await rateLimit(hashKey("exam-create", session.user.id), { max: 40, windowSeconds: 3600 });
  if (!limit.allowed) redirect("/exams?error=rate");
  const result = await createAttempt(session.user.id, cfg.data, exam.title, exam.id);
  if ("error" in result) redirect("/exams?error=no-questions");
  redirect(`/exams/${result.id}`);
}

export async function saveAnswerAction(attemptId: string, questionId: string, response: unknown, flagged: boolean) {
  const session = await getActiveUser();
  if (!session) return { error: "Session expired" };
  const p = z.object({ a: uuid, q: uuid, r: responseSchema, f: z.boolean() }).safeParse({ a: attemptId, q: questionId, r: response ?? null, f: flagged });
  if (!p.success) return { error: "Invalid answer" };
  return saveAnswer(session.user.id, p.data.a, p.data.q, p.data.r, p.data.f);
}

export async function checkAnswerAction(attemptId: string, questionId: string, response: unknown) {
  const session = await getActiveUser();
  if (!session) return { error: "Session expired" };
  const p = z.object({ a: uuid, q: uuid, r: responseSchema }).safeParse({ a: attemptId, q: questionId, r: response ?? null });
  if (!p.success) return { error: "Invalid answer" };
  const limit = await rateLimit(hashKey("check", session.user.id), { max: 400, windowSeconds: 3600 });
  if (!limit.allowed) return { error: "Too many requests" };
  return checkAnswer(session.user.id, p.data.a, p.data.q, p.data.r);
}

export async function submitExamAction(attemptId: string) {
  const session = await getActiveUser();
  if (!session || !uuid.safeParse(attemptId).success) return { error: "Session expired" };
  const res = await submitAttempt(session.user.id, attemptId);
  if ("error" in res) return { error: res.error };
  redirect(`/exams/${attemptId}/results`);
}

/** Quick knowledge check on a slide: one random question sourced from that slide. */
export async function getQuickCheck(slideId: string, exclude: string[] = []) {
  const session = await getActiveUser();
  if (!session || !/^[a-z0-9]+-\d{3}$/.test(slideId)) return null;
  const { data } = await createAdminClient()
    .from("questions")
    .select("id, course_id, lecture_id, type, difficulty, cognitive_level, topic, prompt, options, image_slide_id, image_task, source_slide_ids, answer, explanation")
    .contains("source_slide_ids", [slideId])
    .eq("published", true)
    .in("type", ["mcq", "tf", "short", "image"])
    .limit(20);
  const pool = ((data ?? []) as FullQuestion[]).filter((q) => !exclude.includes(q.id));
  if (!pool.length) return null;
  const q = pool[Math.floor(Math.random() * pool.length)];
  let imageUrl: string | undefined;
  if (q.image_slide_id) {
    const { data: s } = await session.supabase.from("slides").select("image_path").eq("id", q.image_slide_id).single();
    if (s) imageUrl = (await session.supabase.storage.from("slides").createSignedUrl(s.image_path, 3600)).data?.signedUrl;
  }
  return { question: toPublic(q), imageUrl };
}

export async function gradeQuickCheck(questionId: string, response: unknown) {
  const session = await getActiveUser();
  const p = z.object({ q: uuid, r: responseSchema }).safeParse({ q: questionId, r: response ?? null });
  if (!session || !p.success) return null;
  const limit = await rateLimit(hashKey("quick", session.user.id), { max: 300, windowSeconds: 3600 });
  if (!limit.allowed) return null;
  const { data } = await createAdminClient().from("questions").select("*").eq("id", p.data.q).eq("published", true).single();
  if (!data) return null;
  return gradeDeterministic(data as FullQuestion, p.data.r);
}

const genSchema = z.object({
  lectureIds: z.array(lectureId).min(1).max(10),
  topic: z.string().max(120).optional(),
  types: z.array(z.enum(QUESTION_TYPES)).min(1),
  difficulty: z.enum([...DIFFICULTIES, "mixed"]),
  count: z.number().int().min(3).max(20),
  startMode: z.enum(["practice", "exam"]).optional(),
});

export async function generateQuestionsAction(input: z.infer<typeof genSchema>): Promise<{ error?: string; created?: number }> {
  const session = await getActiveUser();
  if (!session) return { error: "Please sign in again." };
  if (!aiEnabled()) return { error: "AI question generation isn't configured on this server yet (missing ANTHROPIC_API_KEY)." };
  const parsed = genSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid generation settings." };
  const limit = await rateLimit(hashKey("generate", session.user.id), { max: 8, windowSeconds: 3600 });
  if (!limit.allowed) return { error: "You can generate up to 8 question sets per hour. Please try again later." };
  let ids: string[];
  try {
    ids = await generateQuestions({ ...parsed.data, userId: session.user.id });
  } catch (e) {
    console.error("generation failed", e instanceof Error ? e.message : e);
    return { error: e instanceof Error && e.message.length < 140 ? e.message : "Generation failed. Please try again." };
  }
  if (parsed.data.startMode) {
    const db = createAdminClient();
    const { data } = await db
      .from("exam_attempts")
      .insert({
        user_id: session.user.id,
        mode: parsed.data.startMode,
        title: `${MODE_META[parsed.data.startMode].label} · AI-generated set`,
        config: { generated: true, types: parsed.data.types, difficulty: parsed.data.difficulty, optionOrder: {} },
        question_ids: ids,
        duration_seconds: parsed.data.startMode === "exam" ? ids.length * 90 : null,
      })
      .select("id")
      .single();
    if (data) redirect(`/exams/${data.id}`);
  }
  return { created: ids.length };
}
