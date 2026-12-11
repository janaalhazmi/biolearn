// Shared between the Next.js app and scripts/generate-content.ts.
// Only depends on zod so Node can run it directly with type stripping.
import { z } from "zod";

export const QUESTION_TYPES = ["mcq", "tf", "short", "essay", "image"] as const;
export const DIFFICULTIES = ["easy", "medium", "hard", "extreme"] as const;
export const COGNITIVE_LEVELS = ["memorization", "understanding", "application", "analysis", "comparison", "critical"] as const;
export const IMAGE_TASKS = ["identify", "label", "match", "error", "interpret"] as const;

const term = z.object({
  term: z.string().describe("Required keyword or concept, exactly as used in the lecture"),
  alts: z.array(z.string()).describe("Accepted synonyms / alternative phrasings (may be empty)"),
});

export const GeneratedQuestion = z.object({
  type: z.enum(QUESTION_TYPES),
  difficulty: z.enum(DIFFICULTIES),
  cognitive_level: z.enum(COGNITIVE_LEVELS),
  topic: z.string().describe("Short topic name from the lecture, e.g. 'Hydrogen bonds'"),
  prompt: z.string(),
  options: z.array(z.object({ id: z.string(), text: z.string() })).nullable()
    .describe("mcq/image-choice: exactly 4 options with ids a,b,c,d. image label tasks: the term bank. Otherwise null."),
  correct_option: z.string().nullable().describe("mcq / image (identify|match|error|interpret): id of the correct option"),
  correct_bool: z.boolean().nullable().describe("tf only"),
  model_answer: z.string().nullable().describe("short/essay: ideal academic answer grounded in the slides"),
  keywords: z.array(term.extend({ weight: z.number() })).nullable().describe("short: 2-5 graded concepts"),
  rubric: z
    .array(z.object({ criterion: z.string(), points: z.number(), key_points: z.array(term) }))
    .nullable()
    .describe("essay: 3-5 criteria covering accuracy, completeness, terminology, understanding; points total 10"),
  labels: z.array(z.object({ marker: z.string(), correct: z.string() })).nullable()
    .describe("image label task: marker visible on the slide (e.g. 'A', '1', 'arrow') → correct term from options"),
  explanation: z.string().describe("Why the answer is correct (and why distractors are wrong), citing the slide"),
  source_pages: z.array(z.number().int()).describe("PDF page numbers of the slides this question is based on"),
  image_page: z.number().int().nullable().describe("image type only: PDF page of the slide image shown to the student"),
  image_task: z.enum(IMAGE_TASKS).nullable(),
});
export type GeneratedQuestion = z.infer<typeof GeneratedQuestion>;

export const QuestionBatch = z.object({ questions: z.array(GeneratedQuestion) });

export const SlideExplanation = z.object({
  page: z.number().int(),
  title: z.string().describe("Concise slide title"),
  explanation_en: z
    .string()
    .describe("Teaching explanation in English. Paragraphs separated by blank lines. Use **bold** for key terms. No headings."),
  explanation_ar: z
    .string()
    .describe(
      "The same explanation in natural, fluent Modern Standard Arabic as a university teacher would say it aloud (it is narrated by a voice). Not a word-for-word translation. Keep each scientific term in English in parentheses the first time it appears only. Paragraphs separated by blank lines; **bold** for key terms; no headings.",
    ),
  key_terms: z.array(z.object({ term: z.string(), definition: z.string(), definition_ar: z.string().describe("The definition in Arabic") })),
  exam_points: z.array(z.string()).describe("What an examiner is most likely to ask from this slide"),
  exam_points_ar: z.array(z.string()).describe("The same exam points in Arabic, same order"),
  flashcards: z.array(z.object({ front: z.string(), back: z.string() })).describe("0-3 flashcards"),
});
export const SlideBatch = z.object({ slides: z.array(SlideExplanation) });

export const LectureSummary = z.object({
  summary: z.string(),
  objectives: z.array(z.string()),
});

/** Convert a generated question to DB columns. Returns null if structurally invalid. */
export function toQuestionRow(q: GeneratedQuestion, pageToSlideId: (page: number) => string | undefined) {
  const slides = q.source_pages.map(pageToSlideId).filter((s): s is string => !!s);
  if (!slides.length) return null;
  let answer: Record<string, unknown>;
  let options = q.options;
  switch (q.type) {
    case "mcq":
      if (!options || options.length < 3 || !q.correct_option || !options.some((o) => o.id === q.correct_option)) return null;
      answer = { correct: q.correct_option };
      break;
    case "tf":
      if (q.correct_bool === null) return null;
      answer = { correct: q.correct_bool };
      options = null;
      break;
    case "short":
      if (!q.model_answer || !q.keywords?.length) return null;
      answer = { model_answer: q.model_answer, keywords: q.keywords };
      options = null;
      break;
    case "essay":
      if (!q.model_answer || !q.rubric?.length) return null;
      answer = { model_answer: q.model_answer, rubric: q.rubric };
      options = null;
      break;
    case "image": {
      const imageSlide = q.image_page ? pageToSlideId(q.image_page) : undefined;
      if (!imageSlide || !q.image_task || !options?.length) return null;
      if (q.image_task === "label") {
        if (!q.labels?.length) return null;
        answer = { labels: q.labels };
      } else {
        if (!q.correct_option || !options.some((o) => o.id === q.correct_option)) return null;
        answer = { correct: q.correct_option };
      }
      return {
        type: q.type, difficulty: q.difficulty, cognitive_level: q.cognitive_level, topic: q.topic, prompt: q.prompt,
        options, answer, explanation: q.explanation, source_slide_ids: slides, image_slide_id: imageSlide, image_task: q.image_task,
      };
    }
  }
  return {
    type: q.type, difficulty: q.difficulty, cognitive_level: q.cognitive_level, topic: q.topic, prompt: q.prompt,
    options, answer, explanation: q.explanation, source_slide_ids: slides, image_slide_id: null, image_task: null,
  };
}
