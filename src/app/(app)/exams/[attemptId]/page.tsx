import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { deadline, getOwnedAttempt, loadPublicQuestions } from "@/lib/exam/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { signedSlideUrls } from "@/lib/data/content";
import { ExamRunner } from "@/components/exam/runner";
import type { Feedback } from "@/lib/exam/types";

export const metadata: Metadata = { title: "Exam" };

const nowMs = () => Date.now();

export default async function AttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  const { user, supabase } = await requireUser();
  const attempt = await getOwnedAttempt(attemptId, user.id);
  if (!attempt) notFound();
  if (attempt.status === "submitted") redirect(`/exams/${attemptId}/results`);

  const questions = await loadPublicQuestions(attempt.question_ids, attempt.config.optionOrder ?? {});
  const db = createAdminClient();
  const { data: answers } = await db.from("attempt_answers").select("question_id, response, flagged, feedback, score, max_score").eq("attempt_id", attemptId);
  const imageIds = questions.map((q) => q.image_slide_id).filter((x): x is string => !!x);
  const { data: imgSlides } = imageIds.length ? await supabase.from("slides").select("id, image_path").in("id", imageIds) : { data: [] };
  const urls = await signedSlideUrls(supabase, (imgSlides ?? []).map((s) => s.image_path), 4 * 3600);
  const imageUrls = Object.fromEntries((imgSlides ?? []).map((s) => [s.id, urls.get(s.image_path) ?? ""]));

  return (
    <ExamRunner
      attempt={{ id: attempt.id, title: attempt.title, mode: attempt.mode, deadline: deadline(attempt) }}
      questions={questions}
      imageUrls={imageUrls}
      saved={(answers ?? []).map((a) => ({
        questionId: a.question_id,
        response: a.response,
        flagged: a.flagged,
        checked: (a.feedback as { locked?: boolean })?.locked ? { feedback: a.feedback as Feedback, score: Number(a.score), maxScore: Number(a.max_score) } : null,
      }))}
      serverNow={nowMs()}
    />
  );
}
