import { matchTerms, normalize } from "./text";
import type { FullQuestion, GradeResult, Term } from "./types";

export const POINTS = { mcq: 1, tf: 1, image: 1, short: 2 } as const;

export function maxScoreFor(q: Pick<FullQuestion, "type" | "answer">) {
  if (q.type === "essay" && "rubric" in q.answer) return q.answer.rubric.reduce((s, r) => s + r.points, 0) || 10;
  return POINTS[q.type as keyof typeof POINTS] ?? 1;
}

const round = (n: number) => Math.round(n * 100) / 100;

function optionText(q: FullQuestion, id: string) {
  return q.options?.find((o) => o.id === id)?.text ?? id;
}

/** Deterministic grading. Essays use keyword-rubric grading here; AI grading can refine it. */
export function gradeDeterministic(q: FullQuestion, response: unknown): GradeResult {
  const maxScore = maxScoreFor(q);
  const base = { explanation: q.explanation };
  const empty = response === null || response === undefined || response === "" ||
    (typeof response === "object" && response !== null && Object.keys(response).length === 0);

  if (q.type === "mcq" || (q.type === "image" && "correct" in q.answer && typeof q.answer.correct === "string")) {
    const correct = (q.answer as { correct: string }).correct;
    const ok = response === correct;
    return {
      score: ok ? maxScore : 0, maxScore, isCorrect: ok,
      feedback: {
        ...base, verdict: empty ? "unanswered" : ok ? "correct" : "incorrect", gradedBy: "auto",
        summary: ok ? "Correct." : empty ? "Not answered." : `Incorrect — you chose “${optionText(q, String(response))}”.`,
        correctAnswer: optionText(q, correct),
      },
    };
  }

  if (q.type === "tf") {
    const correct = (q.answer as { correct: boolean }).correct;
    const ok = response === correct;
    return {
      score: ok ? maxScore : 0, maxScore, isCorrect: ok,
      feedback: {
        ...base, verdict: empty ? "unanswered" : ok ? "correct" : "incorrect", gradedBy: "auto",
        summary: ok ? "Correct." : empty ? "Not answered." : "Incorrect.",
        correctAnswer: correct ? "True" : "False",
      },
    };
  }

  if (q.type === "image" && "labels" in q.answer) {
    const given = (response && typeof response === "object" ? response : {}) as Record<string, string>;
    const results = q.answer.labels.map((l) => {
      const g = given[l.marker] ?? null;
      return { marker: l.marker, given: g, correct: l.correct, ok: !!g && normalize(g) === normalize(l.correct) };
    });
    const right = results.filter((r) => r.ok).length;
    const score = round((right / results.length) * maxScore);
    return {
      score, maxScore, isCorrect: right === results.length,
      feedback: {
        ...base, gradedBy: "auto", labelResults: results,
        verdict: empty ? "unanswered" : right === results.length ? "correct" : right ? "partial" : "incorrect",
        summary: `${right} of ${results.length} labels correct.`,
      },
    };
  }

  const text = typeof response === "string" ? response.slice(0, 8000) : "";

  if (q.type === "short" && "keywords" in q.answer) {
    if (!text.trim()) return unanswered(q, maxScore);
    const terms: Term[] = q.answer.keywords;
    const { matched, missing } = matchTerms(text, terms);
    const total = terms.reduce((s, t) => s + (t.weight ?? 1), 0);
    const got = terms.filter((t) => matched.includes(t.term)).reduce((s, t) => s + (t.weight ?? 1), 0);
    const ratio = total ? got / total : 0;
    const score = round(ratio * maxScore);
    return {
      score, maxScore, isCorrect: ratio >= 0.999,
      feedback: {
        ...base, gradedBy: "keywords", matched, missing, modelAnswer: q.answer.model_answer,
        verdict: ratio >= 0.999 ? "correct" : ratio > 0 ? "partial" : "incorrect",
        summary: ratio >= 0.999 ? "Excellent — you covered every key concept." :
          ratio > 0 ? `Partially correct: you covered ${matched.length} of ${terms.length} key concepts.` :
          "Your answer doesn't include the key concepts the examiner is looking for.",
      },
    };
  }

  if (q.type === "essay" && "rubric" in q.answer) {
    if (!text.trim()) return unanswered(q, maxScore);
    const words = normalize(text).split(" ").length;
    const lengthFactor = words < 25 ? 0.6 : words < 60 ? 0.85 : 1;
    const criteria = q.answer.rubric.map((r) => {
      const { matched, missing } = matchTerms(text, r.key_points);
      const ratio = r.key_points.length ? matched.length / r.key_points.length : 0;
      const score = round(ratio * r.points * lengthFactor);
      return {
        criterion: r.criterion, points: r.points, score,
        comment: missing.length ? `Missing: ${missing.join(", ")}.` : "Well covered.",
        matched, missing,
      };
    });
    const score = round(criteria.reduce((s, c) => s + c.score, 0));
    const ratio = score / maxScore;
    return {
      score, maxScore, isCorrect: ratio >= 0.85,
      feedback: {
        ...base, gradedBy: "keywords", modelAnswer: q.answer.model_answer,
        criteria: criteria.map(({ criterion, points, score, comment }) => ({ criterion, points, score, comment })),
        matched: criteria.flatMap((c) => c.matched), missing: criteria.flatMap((c) => c.missing),
        verdict: ratio >= 0.85 ? "correct" : ratio > 0.1 ? "partial" : "incorrect",
        summary: words < 25 ? "Your essay is too brief to earn full marks — develop each point with evidence from the lecture." :
          ratio >= 0.85 ? "Strong answer covering the rubric." : "Review the rubric below to see which points you missed.",
      },
    };
  }
  return unanswered(q, maxScore);
}

function unanswered(q: FullQuestion, maxScore: number): GradeResult {
  const model = "model_answer" in q.answer ? q.answer.model_answer : undefined;
  return {
    score: 0, maxScore, isCorrect: false,
    feedback: { verdict: "unanswered", summary: "Not answered.", modelAnswer: model, explanation: q.explanation, gradedBy: "auto" },
  };
}

export function letterGrade(pct: number) {
  if (pct >= 95) return "A+";
  if (pct >= 90) return "A";
  if (pct >= 85) return "B+";
  if (pct >= 80) return "B";
  if (pct >= 75) return "C+";
  if (pct >= 70) return "C";
  if (pct >= 65) return "D+";
  if (pct >= 60) return "D";
  return "F";
}
