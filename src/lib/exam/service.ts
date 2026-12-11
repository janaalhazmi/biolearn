import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { gradeWrittenWithAI } from "@/lib/ai/grade";
import { gradeDeterministic, letterGrade, maxScoreFor } from "./grading";
import type { Difficulty, ExamMode, FullQuestion, GradeResult, PublicQuestion, QuestionType } from "./types";

export const PUBLIC_COLUMNS =
  "id, course_id, lecture_id, type, difficulty, cognitive_level, topic, prompt, options, image_slide_id, image_task, source_slide_ids";
const FULL_COLUMNS = `${PUBLIC_COLUMNS}, answer, explanation`;

export type ExamConfig = {
  mode: ExamMode;
  courseId?: string;
  lectureIds?: string[];
  topic?: string;
  types: QuestionType[];
  difficulties: Difficulty[];
  count: number;
  durationMinutes: number | null;
};

function shuffle<T>(arr: T[]) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick questions for an exam. Prefers unseen questions and balances lectures. */
export async function selectQuestions(userId: string, cfg: ExamConfig) {
  const db = createAdminClient();
  let difficulties = cfg.difficulties;
  if (cfg.mode === "challenge") difficulties = ["hard", "extreme"];

  let query = db.from("questions").select("id, lecture_id, type, difficulty, topic").eq("published", true).in("type", cfg.types);
  if (difficulties.length) query = query.in("difficulty", difficulties);
  if (cfg.lectureIds?.length) query = query.in("lecture_id", cfg.lectureIds);
  else if (cfg.courseId) query = query.eq("course_id", cfg.courseId);
  if (cfg.topic) query = query.ilike("topic", `%${cfg.topic.replace(/[%_]/g, "")}%`);
  const { data: pool, error } = await query.limit(2000);
  if (error) throw error;
  if (!pool?.length) return [];

  const { data: history } = await db
    .from("attempt_answers")
    .select("question_id, score, max_score, answered_at, exam_attempts!inner(status)")
    .eq("user_id", userId)
    .eq("exam_attempts.status", "submitted");
  const best = new Map<string, number>();
  const seen = new Set<string>();
  for (const h of history ?? []) {
    seen.add(h.question_id);
    const r = Number(h.max_score) ? Number(h.score) / Number(h.max_score) : 0;
    best.set(h.question_id, Math.max(best.get(h.question_id) ?? 0, r));
  }

  let ranked: typeof pool;
  if (cfg.mode === "weakness") {
    const missed = pool.filter((q) => seen.has(q.id) && (best.get(q.id) ?? 0) < 0.7);
    // Topics where the student averages under 70% → include unseen questions on them too.
    const topicStats = new Map<string, { s: number; n: number }>();
    for (const q of pool) {
      if (!seen.has(q.id) || !q.topic) continue;
      const t = topicStats.get(q.topic) ?? { s: 0, n: 0 };
      t.s += best.get(q.id) ?? 0;
      t.n += 1;
      topicStats.set(q.topic, t);
    }
    const weakTopics = new Set([...topicStats].filter(([, v]) => v.s / v.n < 0.7).map(([k]) => k));
    const related = pool.filter((q) => !seen.has(q.id) && q.topic && weakTopics.has(q.topic));
    ranked = [...shuffle(missed), ...shuffle(related)];
  } else {
    const unseen = shuffle(pool.filter((q) => !seen.has(q.id)));
    const seenWeak = shuffle(pool.filter((q) => seen.has(q.id))).sort((a, b) => (best.get(a.id) ?? 0) - (best.get(b.id) ?? 0));
    ranked = [...unseen, ...seenWeak];
  }

  if (cfg.mode === "final" || (cfg.lectureIds?.length ?? 0) > 1) {
    // Round-robin across lectures so every lecture is represented.
    const byLecture = new Map<string, typeof ranked>();
    for (const q of ranked) byLecture.set(q.lecture_id, [...(byLecture.get(q.lecture_id) ?? []), q]);
    const out: typeof ranked = [];
    const lists = shuffle([...byLecture.values()]);
    while (out.length < cfg.count && lists.some((l) => l.length)) for (const l of lists) if (l.length && out.length < cfg.count) out.push(l.shift()!);
    return shuffle(out).map((q) => q.id);
  }
  return shuffle(ranked.slice(0, cfg.count)).map((q) => q.id);
}

export async function createAttempt(userId: string, cfg: ExamConfig, title: string, publishedExamId?: string) {
  const ids = await selectQuestions(userId, cfg);
  if (!ids.length) return { error: "No questions match these settings yet. Try different filters or generate new questions." } as const;
  const db = createAdminClient();
  const { data: qs } = await db.from("questions").select("id, options").in("id", ids);
  const optionOrder: Record<string, string[]> = {};
  for (const q of qs ?? []) if (Array.isArray(q.options)) optionOrder[q.id] = shuffle((q.options as { id: string }[]).map((o) => o.id));
  const { data, error } = await db
    .from("exam_attempts")
    .insert({
      user_id: userId,
      mode: cfg.mode,
      title,
      config: { ...cfg, optionOrder },
      question_ids: ids,
      duration_seconds: cfg.durationMinutes ? cfg.durationMinutes * 60 : null,
      published_exam_id: publishedExamId ?? null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return { id: data.id as string } as const;
}

type AttemptRow = {
  id: string; user_id: string; mode: ExamMode; title: string; status: string; question_ids: string[];
  duration_seconds: number | null; started_at: string; submitted_at: string | null; config: ExamConfig & { optionOrder: Record<string, string[]> };
  score: number | null; max_score: number | null; percentage: number | null; grade: string | null;
};

/** Loads an attempt only if it belongs to userId (server-verified, never from the client). */
export async function getOwnedAttempt(attemptId: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) return null;
  const { data } = await createAdminClient().from("exam_attempts").select("*").eq("id", attemptId).eq("user_id", userId).maybeSingle();
  return (data as AttemptRow | null) ?? null;
}

export function deadline(a: AttemptRow) {
  return a.duration_seconds ? new Date(a.started_at).getTime() + a.duration_seconds * 1000 : null;
}
const GRACE_MS = 20_000;

/** Strips secrets; label tasks expose only their marker names (never the answers). */
export function toPublic(q: FullQuestion): PublicQuestion {
  const { answer, explanation: _e, ...pub } = q;
  void _e;
  return "labels" in answer ? { ...pub, markers: answer.labels.map((l) => l.marker) } : pub;
}

export async function loadPublicQuestions(ids: string[], optionOrder: Record<string, string[]> = {}) {
  const { data } = await createAdminClient().from("questions").select(FULL_COLUMNS).in("id", ids);
  const map = new Map((data as FullQuestion[] | null)?.map((q) => [q.id, toPublic(q)]));
  return ids.map((id) => map.get(id)).filter((q): q is PublicQuestion => !!q).map((q) => {
    const order = optionOrder[q.id];
    if (!order || !q.options) return q;
    // Label-task term banks stay as-is; choice options follow the shuffled order.
    return { ...q, options: order.map((oid) => q.options!.find((o) => o.id === oid)!).filter(Boolean) };
  });
}

async function loadFull(ids: string[]) {
  const { data } = await createAdminClient().from("questions").select(FULL_COLUMNS).in("id", ids);
  return new Map((data as FullQuestion[] | null)?.map((q) => [q.id, q]));
}

async function grade(q: FullQuestion, response: unknown): Promise<GradeResult> {
  const det = gradeDeterministic(q, response);
  if ((q.type === "essay" || (q.type === "short" && det.feedback.verdict === "partial")) && typeof response === "string") {
    return (await gradeWrittenWithAI(q, response, det)) ?? det;
  }
  return det;
}

export async function saveAnswer(userId: string, attemptId: string, questionId: string, response: unknown, flagged: boolean) {
  const attempt = await getOwnedAttempt(attemptId, userId);
  if (!attempt) return { error: "Attempt not found" } as const;
  if (attempt.status !== "in_progress") return { error: "This exam has already been submitted." } as const;
  if (!attempt.question_ids.includes(questionId)) return { error: "Invalid question" } as const;
  const dl = deadline(attempt);
  if (dl && Date.now() > dl + GRACE_MS) return { error: "Time is up — your exam is being submitted." , expired: true } as const;

  const db = createAdminClient();
  const { data: prev } = await db.from("attempt_answers").select("feedback").eq("attempt_id", attemptId).eq("question_id", questionId).maybeSingle();
  if ((prev?.feedback as { locked?: boolean } | null)?.locked) return { error: "Answer already checked" } as const;

  await db.from("attempt_answers").upsert(
    { attempt_id: attemptId, user_id: userId, question_id: questionId, response: response ?? null, flagged, answered_at: new Date().toISOString() },
    { onConflict: "attempt_id,question_id" },
  );
  return { ok: true } as const;
}

/** Practice mode: grade one answer now, lock it, and return feedback. */
export async function checkAnswer(userId: string, attemptId: string, questionId: string, response: unknown) {
  const attempt = await getOwnedAttempt(attemptId, userId);
  if (!attempt || attempt.mode !== "practice") return { error: "Instant feedback is only available in practice mode." } as const;
  if (attempt.status !== "in_progress" || !attempt.question_ids.includes(questionId)) return { error: "Invalid request" } as const;
  const db = createAdminClient();
  const { data: prev } = await db.from("attempt_answers").select("feedback, score, max_score, is_correct").eq("attempt_id", attemptId).eq("question_id", questionId).maybeSingle();
  if ((prev?.feedback as { locked?: boolean } | null)?.locked) {
    return { result: { score: Number(prev!.score), maxScore: Number(prev!.max_score), isCorrect: !!prev!.is_correct, feedback: prev!.feedback } as GradeResult };
  }
  const q = (await loadFull([questionId])).get(questionId);
  if (!q) return { error: "Question not found" } as const;
  const result = await grade(q, response);
  await db.from("attempt_answers").upsert(
    {
      attempt_id: attemptId, user_id: userId, question_id: questionId, response: response ?? null,
      score: result.score, max_score: result.maxScore, is_correct: result.isCorrect,
      feedback: { ...result.feedback, locked: true }, answered_at: new Date().toISOString(),
    },
    { onConflict: "attempt_id,question_id" },
  );
  return { result };
}

export async function submitAttempt(userId: string, attemptId: string) {
  const attempt = await getOwnedAttempt(attemptId, userId);
  if (!attempt) return { error: "Attempt not found" } as const;
  if (attempt.status === "submitted") return { ok: true } as const;
  const db = createAdminClient();

  // Claim the attempt first so a double-submit can't grade twice.
  const { data: claimed } = await db
    .from("exam_attempts")
    .update({ status: "submitted", submitted_at: new Date().toISOString() })
    .eq("id", attemptId)
    .eq("status", "in_progress")
    .select("id");
  if (!claimed?.length) return { ok: true } as const;

  const [full, { data: answers }] = await Promise.all([
    loadFull(attempt.question_ids),
    db.from("attempt_answers").select("question_id, response, feedback, score, max_score, is_correct, flagged").eq("attempt_id", attemptId),
  ]);
  const byQ = new Map(answers?.map((a) => [a.question_id, a]));
  const rows = await Promise.all(
    attempt.question_ids.map(async (qid) => {
      const q = full.get(qid);
      if (!q) return null;
      const a = byQ.get(qid);
      if ((a?.feedback as { locked?: boolean } | null)?.locked) {
        return { qid, score: Number(a!.score), max: Number(a!.max_score), row: null };
      }
      const r = await grade(q, a?.response ?? null);
      return {
        qid, score: r.score, max: r.maxScore,
        row: {
          attempt_id: attemptId, user_id: userId, question_id: qid, response: a?.response ?? null, flagged: a?.flagged ?? false,
          score: r.score, max_score: r.maxScore, is_correct: r.isCorrect, feedback: { ...r.feedback, locked: true },
        },
      };
    }),
  );
  const valid = rows.filter((r): r is NonNullable<typeof r> => !!r);
  const toUpsert = valid.map((r) => r.row).filter((r): r is NonNullable<typeof r> => !!r);
  if (toUpsert.length) await db.from("attempt_answers").upsert(toUpsert, { onConflict: "attempt_id,question_id" });
  const score = Math.round(valid.reduce((s, r) => s + r.score, 0) * 100) / 100;
  const max = valid.reduce((s, r) => s + r.max, 0) || valid.length || 1;
  const pct = Math.round((score / max) * 10000) / 100;
  await db.from("exam_attempts").update({ score, max_score: max, percentage: pct, grade: letterGrade(pct) }).eq("id", attemptId);
  return { ok: true } as const;
}

export async function loadResults(userId: string, attemptId: string) {
  const attempt = await getOwnedAttempt(attemptId, userId);
  if (!attempt || attempt.status !== "submitted") return null;
  const db = createAdminClient();
  const [full, { data: answers }] = await Promise.all([
    loadFull(attempt.question_ids),
    db.from("attempt_answers").select("question_id, response, score, max_score, is_correct, feedback, flagged").eq("attempt_id", attemptId),
  ]);
  const byQ = new Map(answers?.map((a) => [a.question_id, a]));
  const items = attempt.question_ids
    .map((qid) => {
      const q = full.get(qid);
      if (!q) return null;
      const a = byQ.get(qid);
      return {
        question: { ...toPublic(q), explanation: q.explanation },
        response: a?.response ?? null,
        score: Number(a?.score ?? 0),
        maxScore: Number(a?.max_score ?? maxScoreFor(q)),
        isCorrect: !!a?.is_correct,
        flagged: !!a?.flagged,
        feedback: (a?.feedback ?? { verdict: "unanswered", summary: "Not answered." }) as GradeResult["feedback"],
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  return { attempt, items };
}
