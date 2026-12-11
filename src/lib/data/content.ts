import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type SlideRow = {
  id: string;
  lecture_id: string;
  page_number: number;
  position: number;
  image_path: string;
  title: string | null;
  raw_text: string;
  not_required: boolean;
  explanation_en: string | null;
  explanation_ar: string | null;
  key_terms: { term: string; definition: string; definition_ar?: string }[];
  exam_points: string[];
  exam_points_ar: string[];
};

export async function signedSlideUrls(supabase: SupabaseClient, paths: string[], expiresIn = 3600) {
  if (!paths.length) return new Map<string, string>();
  const { data } = await supabase.storage.from("slides").createSignedUrls(paths, expiresIn);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}

export async function loadLecture(supabase: SupabaseClient, lectureId: string) {
  const { data: lecture } = await supabase
    .from("lectures")
    .select("id, course_id, number, title, summary, objectives, page_start, page_end, courses(code, title)")
    .eq("id", lectureId)
    .maybeSingle();
  if (!lecture) return null;
  const [{ data: slides }, { data: siblings }] = await Promise.all([
    supabase
      .from("slides")
      .select("id, lecture_id, page_number, position, image_path, title, raw_text, not_required, explanation_en, explanation_ar, key_terms, exam_points, exam_points_ar")
      .eq("lecture_id", lectureId)
      .order("position"),
    supabase.from("lectures").select("id, number, title").eq("course_id", lecture.course_id).order("number"),
  ]);
  return {
    lecture: lecture as typeof lecture & { courses: { code: string; title: string } },
    slides: (slides ?? []) as SlideRow[],
    siblings: siblings ?? [],
  };
}
