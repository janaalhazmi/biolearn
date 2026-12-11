import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

const STOP = new Set("the a an of and or to in is are was were be by for with on as at from that this these those it its what why how which who explain describe compare give me please about between difference simply more".split(" "));

function terms(q: string) {
  return [...new Set(q.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))].slice(0, 12);
}

export type Excerpt = { label: string; slideId: string; lectureId: string; position: number; text: string };

/**
 * Lightweight lexical retrieval over slide text and explanations (RLS-scoped
 * client, so only content the student may read). Prefers the lecture/slide the
 * student is currently viewing.
 */
export async function retrieveContext(supabase: SupabaseClient, question: string, focus?: { lectureId?: string; slideId?: string }) {
  const ts = terms(question);
  const select = "id, lecture_id, position, title, raw_text, explanation_en, lectures(number, title, courses(code))";
  const results = new Map<string, Record<string, unknown>>();

  if (focus?.lectureId) {
    const { data } = await supabase.from("slides").select(select).eq("lecture_id", focus.lectureId).order("position").limit(200);
    for (const s of data ?? []) results.set(s.id, { ...s, _boost: s.id === focus.slideId ? 100 : 2 });
  }
  if (ts.length) {
    const ors = ts.flatMap((t) => [`raw_text.ilike.%${t}%`, `explanation_en.ilike.%${t}%`, `title.ilike.%${t}%`]).join(",");
    const { data } = await supabase.from("slides").select(select).or(ors).limit(120);
    for (const s of data ?? []) if (!results.has(s.id)) results.set(s.id, { ...s, _boost: 0 });
  }

  const scored = [...results.values()].map((s) => {
    const hay = `${s.title ?? ""} ${s.raw_text ?? ""} ${s.explanation_en ?? ""}`.toLowerCase();
    const score = ts.reduce((acc, t) => acc + (hay.split(t).length - 1) * (String(s.title ?? "").toLowerCase().includes(t) ? 3 : 1), 0) + Number(s._boost);
    return { s, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((x) => x.score > 0).slice(0, 14);

  return top.map(({ s }): Excerpt => {
    const lec = s.lectures as { number: number; title: string; courses: { code: string } };
    return {
      label: `${lec.courses.code} · L${lec.number} · slide ${s.position}`,
      slideId: String(s.id),
      lectureId: String(s.lecture_id),
      position: Number(s.position),
      text: `${s.title ?? ""}\n${String(s.explanation_en ?? s.raw_text ?? "").slice(0, 2500)}`,
    };
  });
}
