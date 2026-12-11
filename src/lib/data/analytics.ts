import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeReadiness, recommend, type AnswerFact, type LectureInfo } from "@/lib/readiness";

export type CourseRow = { id: string; code: string; title: string; title_ar: string | null; description: string | null; color: string; sort_order: number };
export type LectureRow = { id: string; course_id: string; number: number; title: string; summary: string | null; page_start: number; page_end: number };

/** All per-student analytics, read through the user's own RLS-scoped client. */
export async function loadAnalytics(supabase: SupabaseClient, userId: string) {
  const [courses, lectures, slides, progress, answers, attempts, sessions] = await Promise.all([
    supabase.from("courses").select("id, code, title, title_ar, description, color, sort_order").order("sort_order"),
    supabase.from("lectures").select("id, course_id, number, title, summary, page_start, page_end").order("course_id").order("number"),
    supabase.from("slides").select("lecture_id, not_required").limit(5000),
    supabase.from("slide_progress").select("lecture_id, completed_at").eq("user_id", userId).limit(10000),
    supabase
      .from("attempt_answers")
      .select("question_id, score, max_score, answered_at, attempt_id, exam_attempts!inner(status), questions!inner(lecture_id, topic, type, difficulty)")
      .eq("user_id", userId)
      .eq("exam_attempts.status", "submitted")
      .limit(10000),
    supabase.from("exam_attempts").select("id, title, mode, status, percentage, grade, score, max_score, started_at, submitted_at, question_ids").eq("user_id", userId).order("started_at", { ascending: false }).limit(200),
    supabase.from("study_sessions").select("seconds, created_at, activity").eq("user_id", userId).gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString()).limit(5000),
  ]);

  const slideCount = new Map<string, number>();
  for (const s of slides.data ?? []) if (!s.not_required) slideCount.set(s.lecture_id, (slideCount.get(s.lecture_id) ?? 0) + 1);
  const completed = new Map<string, number>();
  for (const p of progress.data ?? []) completed.set(p.lecture_id, (completed.get(p.lecture_id) ?? 0) + 1);

  const lectureRows = (lectures.data ?? []) as LectureRow[];
  const lectureInfo: LectureInfo[] = lectureRows.map((l) => ({ id: l.id, course_id: l.course_id, number: l.number, title: l.title, slideCount: slideCount.get(l.id) ?? 0 }));

  const facts: AnswerFact[] = (answers.data ?? []).map((a) => {
    const q = a.questions as unknown as { lecture_id: string; topic: string | null; type: string; difficulty: string };
    return {
      question_id: a.question_id, lecture_id: q.lecture_id, topic: q.topic, type: q.type, difficulty: q.difficulty,
      ratio: Number(a.max_score) ? Number(a.score) / Number(a.max_score) : 0, at: a.answered_at, attempt_id: a.attempt_id,
    };
  });

  const readiness = computeReadiness(lectureInfo, completed, facts);
  const lectureNames = new Map(lectureRows.map((l) => [l.id, `${(courses.data ?? []).find((c) => c.id === l.course_id)?.code ?? ""} · L${l.number} ${l.title}`]));
  const submitted = (attempts.data ?? []).filter((a) => a.status === "submitted");

  // Study time per day (last 14 days) and total.
  const days: { date: string; minutes: number }[] = [];
  for (let i = 13; i >= 0; i--) days.push({ date: new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10), minutes: 0 });
  let totalSeconds = 0;
  for (const s of sessions.data ?? []) {
    totalSeconds += s.seconds;
    const d = days.find((x) => x.date === s.created_at.slice(0, 10));
    if (d) d.minutes += s.seconds / 60;
  }

  const totalSlides = [...slideCount.values()].reduce((a, b) => a + b, 0);
  const completedSlides = (progress.data ?? []).length;
  const lecturesCompleted = lectureInfo.filter((l) => l.slideCount && (completed.get(l.id) ?? 0) >= l.slideCount).length;

  return {
    courses: (courses.data ?? []) as CourseRow[],
    lectures: lectureRows,
    lectureNames,
    slideCount,
    completed,
    readiness,
    recommendations: recommend(readiness, lectureNames),
    attempts: attempts.data ?? [],
    submitted,
    stats: {
      totalSlides,
      completedSlides,
      progressPct: totalSlides ? Math.round((completedSlides / totalSlides) * 100) : 0,
      lecturesCompleted,
      lectureTotal: lectureInfo.length,
      questionsAnswered: facts.length,
      averageScore: submitted.length ? Math.round(submitted.reduce((s, a) => s + Number(a.percentage ?? 0), 0) / submitted.length) : null,
      studyMinutes30d: Math.round(totalSeconds / 60),
      studyDays: days,
    },
  };
}
