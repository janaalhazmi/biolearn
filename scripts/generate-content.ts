// Generates grounded slide explanations (EN + AR), key terms, exam points,
// flashcards, lecture summaries and a question bank with Claude (vision).
//
//   node scripts/generate-content.ts                 # everything missing
//   node scripts/generate-content.ts --course=bch103 # one course
//   node scripts/generate-content.ts --lecture=bch103-l2 --force
//   node scripts/generate-content.ts --only=questions --questions=30
//
// Resumable: slides that already have explanations are skipped unless --force.
import { readFileSync, existsSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { adminClient } from "./env.mjs";
import { LectureSummary, QuestionBatch, SlideBatch, toQuestionRow } from "../src/lib/ai/schemas.ts";
import { EXPLAIN_SYSTEM, QUESTION_SYSTEM } from "../src/lib/ai/prompts.ts";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
);
if (!process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY (in .env.local) before generating content.");
  process.exit(1);
}
const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const ai = new Anthropic();
const db = adminClient();
const FORCE = args.force === "true";
const ONLY = args.only as "explanations" | "questions" | undefined;
const QUESTIONS_PER_LECTURE = Number(args.questions ?? 24);
const BATCH = 5;

type Slide = {
  id: string; lecture_id: string; course_id: string; page_number: number; position: number; image_path: string;
  raw_text: string; not_required: boolean; title: string | null; explanation_en: string | null; key_terms: unknown;
};

async function slideImage(path: string) {
  const local = `content/slides/${path}`;
  if (existsSync(local)) return readFileSync(local).toString("base64");
  const { data, error } = await db.storage.from("slides").download(path);
  if (error || !data) throw new Error(`cannot load image ${path}`);
  return Buffer.from(await data.arrayBuffer()).toString("base64");
}

async function slideBlocks(slides: Slide[], withImages = true) {
  const blocks: Anthropic.ContentBlockParam[] = [];
  for (const s of slides) {
    blocks.push({
      type: "text",
      text: `--- Slide on PDF page ${s.page_number}${s.not_required ? " (instructor marked content on this slide as NOT REQUIRED)" : ""} ---\nExtracted text (may be garbled; trust the image): ${s.raw_text || "(no extractable text — read the image)"}`,
    });
    if (withImages) {
      blocks.push({ type: "image", source: { type: "base64", media_type: "image/webp", data: await slideImage(s.image_path) } });
    }
  }
  return blocks;
}

async function explainLecture(lecture: { id: string; title: string; course: string }, slides: Slide[]) {
  const todo = slides.filter((s) => FORCE || !s.explanation_en);
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const content = await slideBlocks(batch);
    content.push({
      type: "text",
      text: `Course: ${lecture.course}. Lecture: "${lecture.title}". Write the study explanation for EACH slide above (pages ${batch.map((s) => s.page_number).join(", ")}). Return one entry per page.`,
    });
    const res = await ai.messages.parse({
      model: MODEL,
      max_tokens: 32000,
      system: EXPLAIN_SYSTEM,
      output_config: { effort: "medium", format: zodOutputFormat(SlideBatch) },
      messages: [{ role: "user", content }],
    });
    const out = res.parsed_output;
    if (!out) { console.warn(`  ! no parse for pages ${batch.map((s) => s.page_number)}`); continue; }
    for (const e of out.slides) {
      const slide = batch.find((s) => s.page_number === e.page);
      if (!slide) continue;
      await db.from("slides").update({
        title: e.title, explanation_en: e.explanation_en, explanation_ar: e.explanation_ar, key_terms: e.key_terms,
        exam_points: e.exam_points, exam_points_ar: e.exam_points_ar, generated_at: new Date().toISOString(), generation_model: MODEL,
      }).eq("id", slide.id);
      if (FORCE) await db.from("flashcards").delete().eq("slide_id", slide.id);
      if (e.flashcards.length) {
        await db.from("flashcards").insert(e.flashcards.map((f) => ({ lecture_id: slide.lecture_id, slide_id: slide.id, front: f.front, back: f.back })));
      }
    }
    process.stdout.write(` ${i + batch.length}/${todo.length}`);
  }
}

async function lectureQuestions(lecture: { id: string; title: string; course: string; course_id: string }, slides: Slide[]) {
  const { data: fresh } = await db.from("slides").select("page_number, title, explanation_en, raw_text, not_required, image_path").eq("lecture_id", lecture.id).order("position");
  const { data: existing } = await db.from("questions").select("prompt").eq("lecture_id", lecture.id);
  const notes = (fresh ?? [])
    .map((s) => `[page ${s.page_number}]${s.not_required ? " (NOT REQUIRED)" : ""} ${s.title ?? ""}\n${s.explanation_en ?? s.raw_text}`)
    .join("\n\n");
  // Show the slides with the most visual content so image questions are possible.
  const visual = [...slides].filter((s) => !s.not_required).sort((a, b) => a.raw_text.length - b.raw_text.length).slice(0, 8);
  const content: Anthropic.ContentBlockParam[] = [
    { type: "text", text: `<lecture_notes course="${lecture.course}" lecture="${lecture.title}">\n${notes}\n</lecture_notes>` },
    { type: "text", text: "Slides with diagrams/figures you may use for image questions:" },
    ...(await slideBlocks(visual)),
    {
      type: "text",
      text: `Existing questions (do not duplicate):\n${(existing ?? []).map((q) => `- ${q.prompt}`).join("\n") || "(none)"}\n\nWrite ${QUESTIONS_PER_LECTURE} new questions for this lecture: about 30% mcq, 20% tf, 15% short, 10% essay, 25% image (only using the slides shown as images; use a mix of identify/label/match/error/interpret tasks). Mix difficulties (easy, medium, hard, extreme) and cognitive levels. Exclude NOT REQUIRED content. Also write a lecture summary and 4-8 learning objectives.`,
    },
  ];
  const res = await ai.messages.parse({
    model: MODEL,
    max_tokens: 48000,
    system: QUESTION_SYSTEM,
    output_config: {
      effort: "high",
      format: zodOutputFormat(QuestionBatch.extend({ lecture: LectureSummary })),
    },
    messages: [{ role: "user", content }],
  });
  const out = res.parsed_output;
  if (!out) { console.warn("  ! question parse failed"); return; }
  const pageToSlide = (p: number) => slides.find((s) => s.page_number === p)?.id;
  const rows = out.questions
    .map((q) => toQuestionRow(q, pageToSlide))
    .filter((r): r is NonNullable<typeof r> => !!r)
    .map((r) => ({ ...r, course_id: lecture.course_id, lecture_id: lecture.id, source: "ai" as const }));
  if (rows.length) await db.from("questions").insert(rows);
  await db.from("lectures").update({ summary: out.lecture.summary, objectives: out.lecture.objectives }).eq("id", lecture.id);
  process.stdout.write(` +${rows.length} questions`);
}

let q = db.from("lectures").select("id, title, course_id, courses(code)").order("course_id").order("number");
if (args.course) q = q.eq("course_id", args.course);
if (args.lecture) q = q.eq("id", args.lecture);
const { data: lectures, error } = await q;
if (error) throw error;

for (const l of lectures ?? []) {
  const course = (l.courses as unknown as { code: string }).code;
  const { data: slides } = await db.from("slides").select("*").eq("lecture_id", l.id).order("position");
  console.log(`\n▸ ${course} · ${l.title} (${slides?.length} slides)`);
  const lecture = { id: l.id, title: l.title, course, course_id: l.course_id };
  try {
    if (ONLY !== "questions") await explainLecture(lecture, slides as Slide[]);
    if (ONLY !== "explanations") await lectureQuestions(lecture, slides as Slide[]);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) { console.error("\nRate limited — rerun later to resume."); process.exit(2); }
    if (e instanceof Anthropic.APIError) { console.error(`\nAPI error ${e.status}: ${e.message}`); continue; }
    throw e;
  }
}
console.log("\nDone.");
