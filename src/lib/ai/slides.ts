import "server-only";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { AI_MODEL, AIUnavailableError, getAI } from "./client";
import { EXPLAIN_SYSTEM } from "./prompts";
import { SlideBatch } from "./schemas";

/** On-demand explanation for a single slide (cached for every student once generated). */
export async function generateSlideExplanation(slideId: string) {
  const ai = getAI();
  if (!ai) throw new AIUnavailableError();
  const db = createAdminClient();
  const { data: s } = await db
    .from("slides")
    .select("id, lecture_id, page_number, image_path, raw_text, not_required, explanation_en, lectures(title, courses(code))")
    .eq("id", slideId)
    .single();
  if (!s) throw new Error("Slide not found");
  if (s.explanation_en) return;
  const { data: img } = await db.storage.from("slides").download(s.image_path);
  if (!img) throw new Error("Slide image missing");
  const lecture = s.lectures as unknown as { title: string; courses: { code: string } };
  const res = await ai.messages.parse({
    model: AI_MODEL,
    max_tokens: 12000,
    system: EXPLAIN_SYSTEM,
    output_config: { effort: "medium", format: zodOutputFormat(SlideBatch) },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: `--- Slide on PDF page ${s.page_number}${s.not_required ? " (marked NOT REQUIRED)" : ""} ---\nExtracted text: ${s.raw_text || "(none — read the image)"}` },
          { type: "image", source: { type: "base64", media_type: "image/webp", data: Buffer.from(await img.arrayBuffer()).toString("base64") } },
          { type: "text", text: `Course ${lecture.courses.code}, lecture "${lecture.title}". Explain this slide.` },
        ],
      },
    ],
  });
  const e = res.parsed_output?.slides[0];
  if (!e) throw new Error("Generation failed");
  await db
    .from("slides")
    .update({
      title: e.title, explanation_en: e.explanation_en, explanation_ar: e.explanation_ar, key_terms: e.key_terms,
      exam_points: e.exam_points, exam_points_ar: e.exam_points_ar, generated_at: new Date().toISOString(), generation_model: AI_MODEL,
    })
    .eq("id", s.id)
    .is("explanation_en", null);
  if (e.flashcards.length) {
    await db.from("flashcards").insert(e.flashcards.map((f) => ({ lecture_id: s.lecture_id, slide_id: s.id, front: f.front, back: f.back })));
  }
}
