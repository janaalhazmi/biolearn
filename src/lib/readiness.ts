// Academic readiness model. Deliberately NOT based on question counts alone:
// coverage, difficulty-weighted accuracy, written-answer quality, repeated
// mistakes, consistency and recency all contribute, and the score is damped
// when there is too little evidence.

export type LectureInfo = { id: string; course_id: string; number: number; title: string; slideCount: number };
export type AnswerFact = {
  question_id: string;
  lecture_id: string;
  topic: string | null;
  type: string;
  difficulty: string;
  ratio: number; // score / max
  at: string;
  attempt_id: string;
};

export type LectureReadiness = {
  lectureId: string;
  courseId: string;
  title: string;
  number: number;
  readiness: number;
  coverage: number;
  accuracy: number | null;
  written: number | null;
  consistency: number | null;
  answered: number;
  repeatedMistakes: number;
  confidence: number;
  status: "not-started" | "needs-work" | "developing" | "ready" | "mastered";
};

export type TopicStat = { topic: string; lectureId: string; ratio: number; count: number; trend: number };

const DIFF_WEIGHT: Record<string, number> = { easy: 0.7, medium: 1, hard: 1.35, extreme: 1.7 };
const DAY = 86_400_000;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function computeReadiness(lectures: LectureInfo[], completed: Map<string, number>, answers: AnswerFact[], now = Date.now()) {
  const byLecture = new Map<string, AnswerFact[]>();
  for (const a of answers) byLecture.set(a.lecture_id, [...(byLecture.get(a.lecture_id) ?? []), a]);

  const perLecture: LectureReadiness[] = lectures.map((l) => {
    const coverage = l.slideCount ? clamp01((completed.get(l.id) ?? 0) / l.slideCount) : 0;
    const facts = byLecture.get(l.id) ?? [];

    // Difficulty- and recency-weighted accuracy (half-life 21 days).
    let wSum = 0;
    let sSum = 0;
    for (const f of facts) {
      const w = (DIFF_WEIGHT[f.difficulty] ?? 1) * Math.pow(0.5, (now - new Date(f.at).getTime()) / (21 * DAY));
      wSum += w;
      sSum += w * f.ratio;
    }
    const accuracy = wSum ? sSum / wSum : null;

    // Short-answer & essay performance (deeper understanding).
    const writtenFacts = facts.filter((f) => f.type === "short" || f.type === "essay");
    const written = writtenFacts.length ? writtenFacts.reduce((s, f) => s + f.ratio, 0) / writtenFacts.length : null;

    // Repeated mistakes: same question wrong 2+ times and never subsequently right.
    const perQ = new Map<string, AnswerFact[]>();
    for (const f of facts) perQ.set(f.question_id, [...(perQ.get(f.question_id) ?? []), f]);
    let repeatedMistakes = 0;
    for (const list of perQ.values()) {
      const sorted = list.sort((a, b) => a.at.localeCompare(b.at));
      const wrong = sorted.filter((f) => f.ratio < 0.5).length;
      if (wrong >= 2 && sorted[sorted.length - 1].ratio < 0.5) repeatedMistakes++;
    }

    // Consistency: spread of per-attempt accuracy on this lecture.
    const perAttempt = new Map<string, number[]>();
    for (const f of facts) perAttempt.set(f.attempt_id, [...(perAttempt.get(f.attempt_id) ?? []), f.ratio]);
    const attemptScores = [...perAttempt.values()].filter((v) => v.length >= 2).map((v) => v.reduce((a, b) => a + b, 0) / v.length);
    let consistency: number | null = null;
    if (attemptScores.length >= 2) {
      const mean = attemptScores.reduce((a, b) => a + b, 0) / attemptScores.length;
      const sd = Math.sqrt(attemptScores.reduce((s, x) => s + (x - mean) ** 2, 0) / attemptScores.length);
      consistency = clamp01(1 - sd * 2.5);
    }

    // Evidence: distinct questions answered, harder questions count more.
    const distinct = perQ.size;
    const hardShare = facts.length ? facts.filter((f) => f.difficulty === "hard" || f.difficulty === "extreme").length / facts.length : 0;
    const confidence = clamp01(distinct / 12) * (0.85 + 0.15 * clamp01(hardShare * 2));

    const perf = accuracy ?? 0;
    const writtenScore = written ?? perf * 0.85; // untested written skills count slightly less
    const consistencyScore = consistency ?? 0.75;
    const examComponent = (0.6 * perf + 0.25 * writtenScore + 0.15 * consistencyScore) * confidence;
    const mistakePenalty = Math.min(0.15, repeatedMistakes * 0.03);
    const readiness = Math.round(100 * clamp01(0.3 * coverage + 0.7 * examComponent - mistakePenalty));

    const status: LectureReadiness["status"] =
      coverage === 0 && !facts.length ? "not-started"
        : readiness >= 85 ? "mastered"
        : readiness >= 70 ? "ready"
        : readiness >= 45 ? "developing"
        : "needs-work";

    return {
      lectureId: l.id, courseId: l.course_id, title: l.title, number: l.number, readiness,
      coverage: Math.round(coverage * 100),
      accuracy: accuracy === null ? null : Math.round(accuracy * 100),
      written: written === null ? null : Math.round(written * 100),
      consistency: consistency === null ? null : Math.round(consistency * 100),
      answered: distinct, repeatedMistakes, confidence: Math.round(confidence * 100), status,
    };
  });

  // Topic statistics with a simple trend (last half vs first half).
  const byTopic = new Map<string, AnswerFact[]>();
  for (const a of answers) {
    const key = `${a.lecture_id}::${a.topic ?? "General"}`;
    byTopic.set(key, [...(byTopic.get(key) ?? []), a]);
  }
  const topics: TopicStat[] = [...byTopic].map(([key, list]) => {
    const [lectureId, topic] = key.split("::");
    const sorted = list.sort((a, b) => a.at.localeCompare(b.at));
    const ratio = sorted.reduce((s, f) => s + f.ratio, 0) / sorted.length;
    const half = Math.floor(sorted.length / 2);
    const avg = (xs: AnswerFact[]) => (xs.length ? xs.reduce((s, f) => s + f.ratio, 0) / xs.length : 0);
    const trend = sorted.length >= 4 ? avg(sorted.slice(half)) - avg(sorted.slice(0, half)) : 0;
    return { topic, lectureId, ratio, count: sorted.length, trend };
  });

  const totalSlides = lectures.reduce((s, l) => s + l.slideCount, 0) || 1;
  const overall = Math.round(perLecture.reduce((s, r, i) => s + r.readiness * lectures[i].slideCount, 0) / totalSlides);

  return {
    overall,
    perLecture,
    weakTopics: topics.filter((t) => t.count >= 2 && t.ratio < 0.6).sort((a, b) => a.ratio - b.ratio),
    strongTopics: topics.filter((t) => t.count >= 3 && t.ratio >= 0.85).sort((a, b) => b.ratio - a.ratio),
    decliningTopics: topics.filter((t) => t.trend < -0.15),
  };
}

type Msg = [template: string, vars?: Record<string, string | number>];
export type Recommendation = { title: string; detail: string; href: string; kind: "study" | "practice" | "review" | "exam"; i18n: { title: Msg; detail: Msg } };
const fill = ([tpl, vars]: Msg) => Object.entries(vars ?? {}).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), tpl);
const rec = (kind: Recommendation["kind"], href: string, title: Msg, detail: Msg): Recommendation => ({ kind, href, title: fill(title), detail: fill(detail), i18n: { title, detail } });

export function recommend(result: ReturnType<typeof computeReadiness>, lectureNames: Map<string, string>): Recommendation[] {
  const recs: Recommendation[] = [];
  const lowCoverage = [...result.perLecture].filter((l) => l.coverage < 100).sort((a, b) => a.coverage - b.coverage);
  const weakest = [...result.perLecture].filter((l) => l.answered > 0).sort((a, b) => a.readiness - b.readiness)[0];
  const mistakes = result.perLecture.filter((l) => l.repeatedMistakes > 0);

  if (result.weakTopics[0]) {
    const t = result.weakTopics[0];
    recs.push(rec("practice", `/exams/new?mode=weakness&lecture=${t.lectureId}`,
      ["Strengthen “{topic}”", { topic: t.topic }],
      ["You're averaging {pct}% here ({lecture}). Take a focused weakness quiz.", { pct: Math.round(t.ratio * 100), lecture: lectureNames.get(t.lectureId) ?? "" }]));
  }
  if (mistakes.length) {
    recs.push(rec("review", "/exams/new?mode=weakness",
      ["Fix repeated mistakes"],
      ["{n} question(s) answered wrong more than once. Review them in Weakness mode.", { n: mistakes.reduce((s, l) => s + l.repeatedMistakes, 0) }]));
  }
  const unstarted = lowCoverage.find((l) => l.coverage === 0);
  const partial = lowCoverage.find((l) => l.coverage > 0);
  const next = partial ?? unstarted;
  if (next) {
    recs.push(rec("study", `/lectures/${next.lectureId}`,
      [partial ? "Continue {lecture}" : "Start {lecture}", { lecture: lectureNames.get(next.lectureId) ?? next.title }],
      ["{pct}% of slides studied. Finish the lecture before testing yourself.", { pct: next.coverage }]));
  }
  if (weakest && weakest.readiness < 70) {
    recs.push(rec("practice", `/exams/new?mode=practice&lecture=${weakest.lectureId}`,
      ["Practice {lecture}", { lecture: weakest.title }],
      ["Readiness {r}% — mostly from {a}% accuracy. A medium–hard practice set will help.", { r: weakest.readiness, a: weakest.accuracy ?? 0 }]));
  }
  const studied = result.perLecture.filter((l) => l.coverage >= 80 && l.answered < 6);
  if (studied[0]) {
    recs.push(rec("exam", `/exams/new?mode=exam&lecture=${studied[0].lectureId}`,
      ["Test yourself on {lecture}", { lecture: studied[0].title }],
      ["You've studied this lecture but answered few questions — readiness can't rise without evidence."]));
  }
  if (result.overall >= 70) {
    recs.push(rec("exam", "/exams/new?mode=final", ["Take a final exam simulation"], ["You're close to ready — simulate exam conditions across all lectures."]));
  }
  return recs.slice(0, 4);
}
