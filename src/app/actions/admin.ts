"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActiveUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminAction } from "@/lib/audit";
import { hashKey, rateLimit } from "@/lib/rate-limit";
import { COGNITIVE_LEVELS, DIFFICULTIES, QUESTION_TYPES } from "@/lib/ai/schemas";

export type AdminState = { ok?: boolean; message?: string; nonce?: number };

/** Every admin action re-verifies the caller's role on the server (never trusts the client). */
async function admin() {
  const session = await getActiveUser();
  if (!session || session.profile.role !== "admin") throw new Error("Forbidden");
  const limit = await rateLimit(hashKey("admin", session.user.id), { max: 300, windowSeconds: 3600 });
  if (!limit.allowed) throw new Error("Rate limited");
  return session;
}

const uuid = z.string().uuid();

export async function setUserStatusAction(form: FormData) {
  const me = await admin();
  const userId = uuid.parse(form.get("userId"));
  const status = z.enum(["active", "suspended"]).parse(form.get("status"));
  if (userId === me.user.id) throw new Error("You cannot change your own status.");
  const db = createAdminClient();
  const { data: target } = await db.from("profiles").select("role").eq("id", userId).single();
  if (!target || target.role === "admin") throw new Error("Administrators cannot be suspended here.");
  await db.from("profiles").update({ status }).eq("id", userId);
  // Ban at the auth layer too, so refresh tokens stop working immediately.
  await db.auth.admin.updateUserById(userId, { ban_duration: status === "suspended" ? "876000h" : "none" });
  await logAdminAction(me.user.id, status === "suspended" ? "user.suspend" : "user.reactivate", userId);
  revalidatePath("/admin");
}

export async function setQuestionPublishedAction(form: FormData) {
  const me = await admin();
  const id = uuid.parse(form.get("questionId"));
  const published = form.get("published") === "true";
  await createAdminClient().from("questions").update({ published }).eq("id", id);
  await logAdminAction(me.user.id, published ? "question.publish" : "question.unpublish", id);
  revalidatePath("/admin");
}

export async function deleteQuestionAction(form: FormData) {
  const me = await admin();
  const id = uuid.parse(form.get("questionId"));
  const db = createAdminClient();
  const { count } = await db.from("attempt_answers").select("question_id", { count: "exact", head: true }).eq("question_id", id);
  if (count) {
    // Keep history intact: answered questions are retired, not deleted.
    await db.from("questions").update({ published: false }).eq("id", id);
    await logAdminAction(me.user.id, "question.retire", id, { answered: count });
  } else {
    await db.from("questions").delete().eq("id", id);
    await logAdminAction(me.user.id, "question.delete", id);
  }
  revalidatePath("/admin");
}

const questionEdit = z.object({
  questionId: uuid,
  prompt: z.string().trim().min(5).max(4000),
  explanation: z.string().trim().min(5).max(6000),
  topic: z.string().trim().min(2).max(120),
  difficulty: z.enum(DIFFICULTIES),
});

export async function updateQuestionAction(_: AdminState, form: FormData): Promise<AdminState> {
  let me;
  try { me = await admin(); } catch { return { message: "Not allowed." }; }
  const parsed = questionEdit.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { questionId, ...rest } = parsed.data;
  const { error } = await createAdminClient().from("questions").update(rest).eq("id", questionId);
  if (error) return { message: "Couldn't save the question." };
  await logAdminAction(me.user.id, "question.edit", questionId);
  revalidatePath("/admin");
  return { ok: true, message: "Saved." };
}

const newQuestion = z.discriminatedUnion("type", [
  z.object({ type: z.literal("mcq"), options: z.array(z.string().trim().min(1).max(500)).min(3).max(6), correct: z.coerce.number().int().min(0).max(5) }),
  z.object({ type: z.literal("tf"), value: z.enum(["true", "false"]) }),
  z.object({ type: z.literal("short"), modelAnswer: z.string().trim().min(3).max(3000), keyTerms: z.string().trim().min(2).max(1000) }),
]);
const newBase = z.object({
  lectureId: z.string().regex(/^[a-z0-9]+-l\d+$/),
  prompt: z.string().trim().min(5).max(4000),
  explanation: z.string().trim().min(5).max(6000),
  topic: z.string().trim().min(2).max(120),
  difficulty: z.enum(DIFFICULTIES),
  cognitive: z.enum(COGNITIVE_LEVELS),
});

export async function createQuestionAction(_: AdminState, form: FormData): Promise<AdminState> {
  let me;
  try { me = await admin(); } catch { return { message: "Not allowed." }; }
  const base = newBase.safeParse(Object.fromEntries(form));
  const type = String(form.get("type"));
  const kind = newQuestion.safeParse({
    type,
    options: form.getAll("option").map(String).filter((o) => o.trim()),
    correct: form.get("correct"),
    value: form.get("value"),
    modelAnswer: form.get("modelAnswer"),
    keyTerms: form.get("keyTerms"),
  });
  if (!base.success) return { message: base.error.issues[0]?.message ?? "Invalid input" };
  if (!kind.success) return { message: kind.error.issues[0]?.message ?? "Invalid answer" };
  const db = createAdminClient();
  const { data: lecture } = await db.from("lectures").select("course_id").eq("id", base.data.lectureId).single();
  if (!lecture) return { message: "Unknown lecture." };
  const k = kind.data;
  const row = {
    course_id: lecture.course_id,
    lecture_id: base.data.lectureId,
    type: k.type,
    difficulty: base.data.difficulty,
    cognitive_level: base.data.cognitive,
    topic: base.data.topic,
    prompt: base.data.prompt,
    explanation: base.data.explanation,
    source: "admin",
    created_by: me.user.id,
    published: true,
    options: k.type === "mcq" ? k.options.map((text, i) => ({ id: String.fromCharCode(97 + i), text })) : null,
    answer:
      k.type === "mcq"
        ? { correct: String.fromCharCode(97 + Math.min(k.correct, k.options.length - 1)) }
        : k.type === "tf"
          ? { correct: k.value === "true" }
          : { model_answer: k.modelAnswer, keywords: k.keyTerms.split(",").map((t) => ({ term: t.trim() })).filter((t) => t.term) },
  };
  const { data, error } = await db.from("questions").insert(row).select("id").single();
  if (error) return { message: "Couldn't create the question." };
  await logAdminAction(me.user.id, "question.create", data.id, { lectureId: base.data.lectureId, type: k.type });
  revalidatePath("/admin");
  return { ok: true, message: "Question added and published.", nonce: Date.now() };
}

const examForm = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).optional(),
  mode: z.enum(["exam", "final", "practice", "challenge"]),
  courseId: z.string().regex(/^[a-z0-9-]{2,40}$/).optional().or(z.literal("")),
  count: z.coerce.number().int().min(1).max(100),
  durationMinutes: z.coerce.number().int().min(0).max(240),
});

export async function publishExamAction(_: AdminState, form: FormData): Promise<AdminState> {
  let me;
  try { me = await admin(); } catch { return { message: "Not allowed." }; }
  const parsed = examForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? "Invalid input" };
  const types = form.getAll("types").map(String).filter((t) => (QUESTION_TYPES as readonly string[]).includes(t));
  const difficulties = form.getAll("difficulties").map(String).filter((d) => (DIFFICULTIES as readonly string[]).includes(d));
  const lectureIds = form.getAll("lectureIds").map(String).filter((l) => /^[a-z0-9]+-l\d+$/.test(l));
  if (!types.length) return { message: "Choose at least one question type." };
  const d = parsed.data;
  const config = {
    mode: d.mode,
    courseId: d.courseId || undefined,
    lectureIds: lectureIds.length ? lectureIds : undefined,
    types,
    difficulties,
    count: d.count,
    durationMinutes: d.durationMinutes || null,
  };
  const { data, error } = await createAdminClient().from("published_exams").insert({ title: d.title, description: d.description || null, config, created_by: me.user.id }).select("id").single();
  if (error) return { message: "Couldn't publish the exam." };
  await logAdminAction(me.user.id, "exam.publish", data.id, { title: d.title });
  revalidatePath("/admin");
  revalidatePath("/exams");
  return { ok: true, message: "Exam published to all students." };
}

export async function setExamPublishedAction(form: FormData) {
  const me = await admin();
  const id = uuid.parse(form.get("examId"));
  const published = form.get("published") === "true";
  await createAdminClient().from("published_exams").update({ published }).eq("id", id);
  await logAdminAction(me.user.id, published ? "exam.publish" : "exam.unpublish", id);
  revalidatePath("/admin");
  revalidatePath("/exams");
}

export async function setContentPublishedAction(form: FormData) {
  const me = await admin();
  const kind = z.enum(["course", "lecture"]).parse(form.get("kind"));
  const id = z.string().regex(/^[a-z0-9-]{2,40}$/).parse(form.get("id"));
  const published = form.get("published") === "true";
  await createAdminClient().from(kind === "course" ? "courses" : "lectures").update({ published }).eq("id", id);
  await logAdminAction(me.user.id, `${kind}.${published ? "publish" : "unpublish"}`, id);
  revalidatePath("/admin");
  revalidatePath("/courses");
}
