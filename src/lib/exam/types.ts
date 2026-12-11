export type QuestionType = "mcq" | "tf" | "short" | "essay" | "image";
export type Difficulty = "easy" | "medium" | "hard" | "extreme";
export type ExamMode = "practice" | "exam" | "challenge" | "weakness" | "final";

export type Term = { term: string; alts?: string[]; weight?: number };
export type Option = { id: string; text: string };

export type Answer =
  | { correct: string }
  | { correct: boolean }
  | { model_answer: string; keywords: Term[] }
  | { model_answer: string; rubric: { criterion: string; points: number; key_points: Term[] }[] }
  | { labels: { marker: string; correct: string }[] };

/** Public (student-visible) question shape — never includes the answer. */
export type PublicQuestion = {
  id: string;
  course_id: string;
  lecture_id: string;
  type: QuestionType;
  difficulty: Difficulty;
  cognitive_level: string;
  topic: string | null;
  prompt: string;
  options: Option[] | null;
  image_slide_id: string | null;
  image_task: string | null;
  source_slide_ids: string[];
  markers?: string[];
};

export type FullQuestion = PublicQuestion & { answer: Answer; explanation: string };

export type Feedback = {
  verdict: "correct" | "partial" | "incorrect" | "unanswered";
  summary: string;
  matched?: string[];
  missing?: string[];
  criteria?: { criterion: string; score: number; points: number; comment: string }[];
  correctAnswer?: string;
  modelAnswer?: string;
  explanation?: string;
  labelResults?: { marker: string; given: string | null; correct: string; ok: boolean }[];
  gradedBy?: "auto" | "keywords" | "ai";
};

export type GradeResult = { score: number; maxScore: number; isCorrect: boolean; feedback: Feedback };

export const MODE_META: Record<ExamMode, { label: string; description: string }> = {
  practice: { label: "Practice", description: "Instant feedback after every question." },
  exam: { label: "Exam", description: "Timed. Feedback only after you submit." },
  challenge: { label: "Challenge", description: "Hard and extremely difficult questions only." },
  weakness: { label: "Weakness", description: "Targets questions and topics you've missed before." },
  final: { label: "Final simulation", description: "Comprehensive, timed exam across every lecture." },
};

export const TYPE_LABEL: Record<string, string> = { mcq: "Multiple choice", tf: "True / False", short: "Short answer", essay: "Essay", image: "Image-based" };
