import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { loadLecture, signedSlideUrls } from "@/lib/data/content";
import { LectureStudio } from "@/components/lecture/studio";
import { availableVoices } from "@/lib/tts/providers";
import { aiEnabled } from "@/lib/ai/client";
import { getLocale } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Study");

export default async function LecturePage({ params }: { params: Promise<{ lectureId: string }> }) {
  const { lectureId } = await params;
  const { user, profile, supabase } = await requireUser();
  const locale = await getLocale();
  const data = await loadLecture(supabase, lectureId);
  if (!data || !data.slides.length) notFound();
  const [urls, progress, bookmarks] = await Promise.all([
    signedSlideUrls(supabase, data.slides.map((s) => s.image_path)),
    supabase.from("slide_progress").select("slide_id").eq("user_id", user.id).eq("lecture_id", lectureId),
    supabase.from("bookmarks").select("slide_id").eq("user_id", user.id),
  ]);
  const i = data.siblings.findIndex((s) => s.id === lectureId);
  const nextLecture = data.siblings[i + 1] ?? null;
  return (
    <Suspense>
      <LectureStudio
        lecture={{
          id: data.lecture.id, number: data.lecture.number, title: data.lecture.title, course_id: data.lecture.course_id,
          courseCode: data.lecture.courses.code, summary: data.lecture.summary, objectives: (data.lecture.objectives as string[]) ?? [],
        }}
        slides={data.slides}
        imageUrls={Object.fromEntries(urls)}
        completed={(progress.data ?? []).map((p) => p.slide_id)}
        bookmarks={(bookmarks.data ?? []).map((b) => b.slide_id)}
        voices={availableVoices().map(({ id, label, lang }) => ({ id, label, lang }))}
        defaultVoice={profile.preferred_voice}
        defaultLang={locale}
        aiEnabled={aiEnabled()}
        nextLecture={nextLecture ? { id: nextLecture.id, title: `L${nextLecture.number} · ${nextLecture.title}` } : null}
      />
    </Suspense>
  );
}
