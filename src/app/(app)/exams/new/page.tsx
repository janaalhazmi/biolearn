import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/shell/topbar";
import { ExamBuilder } from "@/components/exam/builder";
import { aiEnabled } from "@/lib/ai/client";
import type { ExamMode } from "@/lib/exam/types";

export const metadata: Metadata = { title: "New exam" };

export default async function NewExamPage({ searchParams }: { searchParams: Promise<{ mode?: string; course?: string; lecture?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const [{ data: courses }, { data: lectures }, { data: questions }] = await Promise.all([
    supabase.from("courses").select("id, code, title").order("sort_order"),
    supabase.from("lectures").select("id, course_id, number, title").order("course_id").order("number"),
    supabase.from("questions").select("lecture_id, type, difficulty, topic").eq("published", true).limit(20000),
  ]);
  const modes: ExamMode[] = ["practice", "exam", "challenge", "weakness", "final"];
  const lecture = lectures?.find((l) => l.id === sp.lecture);
  return (
    <>
      <PageHeader eyebrow="Exam builder" title="Create an exam" description="Pick a scope and format. Questions are randomised and drawn from the shared, lecture-grounded bank." />
      <ExamBuilder
        courses={courses ?? []}
        lectures={lectures ?? []}
        bank={(questions ?? []).map((q) => [q.lecture_id, q.type, q.difficulty, q.topic ?? ""] as [string, string, string, string])}
        initialMode={modes.includes(sp.mode as ExamMode) ? (sp.mode as ExamMode) : "practice"}
        initialCourse={lecture?.course_id ?? sp.course ?? courses?.[0]?.id ?? ""}
        initialLecture={lecture?.id}
        aiEnabled={aiEnabled()}
      />
    </>
  );
}
