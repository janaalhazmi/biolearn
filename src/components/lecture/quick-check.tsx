"use client";

import { useEffect, useState, useTransition } from "react";
import { Lightbulb, Loader2, RefreshCw } from "lucide-react";
import { getQuickCheck, gradeQuickCheck } from "@/app/actions/exams";
import type { GradeResult, PublicQuestion } from "@/lib/exam/types";
import { FeedbackPanel, QuestionInput, QuestionMeta } from "@/components/exam/question-view";
import { btn } from "@/components/ui-kit";
import { useT } from "@/components/i18n/provider";

export function QuickCheck({ slideId, examPoints, examLang = "en" }: { slideId: string; examPoints: string[]; examLang?: "en" | "ar" }) {
  const t = useT();
  const [q, setQ] = useState<{ question: PublicQuestion; imageUrl?: string } | null | undefined>(undefined);
  const [value, setValue] = useState<unknown>(null);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [revealed, setRevealed] = useState<number[]>([]);

  const load = (exclude: string[]) =>
    start(async () => {
      setResult(null);
      setValue(null);
      const next = await getQuickCheck(slideId, exclude);
      setQ(next);
      if (next) setSeen((s) => [...s, next.question.id]);
    });

  // The parent remounts this component per slide (key={slideId}), so this runs once per slide.
  useEffect(() => {
    load([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      {examPoints.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">{t("Recall the exam points")}</p>
          <ul className="space-y-2" lang={examLang} dir={examLang === "ar" ? "rtl" : "ltr"}>
            {examPoints.map((p, i) => (
              <li key={i}>
                <button onClick={() => setRevealed((r) => (r.includes(i) ? r : [...r, i]))} className="w-full rounded-xl border bg-card p-3 text-start text-sm transition hover:border-primary/40">
                  {revealed.includes(i) ? p : <span className="text-muted-foreground"><Lightbulb className="me-1.5 inline size-4" />{examLang === "ar" ? `النقطة ${i + 1} — حاول تذكّرها ثم اضغط لإظهارها` : `Point ${i + 1} — try to recall it, then tap to reveal`}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {q === undefined || (pending && !q) ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t("Loading a question…")}</p>
      ) : q === null ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{t("No practice question is linked to this slide yet. Generate questions for this lecture from the Exams page.")}</p>
      ) : (
        // Questions stay in English (exams are English-only), so they keep left-to-right layout.
        <div className="space-y-4" lang="en" dir="ltr">
          <QuestionMeta q={q.question} />
          <QuestionInput q={q.question} value={value} onChange={setValue} disabled={!!result} feedback={result?.feedback} imageUrl={q.imageUrl} />
          {result && <FeedbackPanel feedback={result.feedback} score={result.score} maxScore={result.maxScore} />}
          <div className="flex gap-2">
            {!result ? (
              <button className={btn("primary")} disabled={pending || value === null || value === ""} onClick={() => start(async () => setResult(await gradeQuickCheck(q.question.id, value)))}>
                {pending && <Loader2 className="size-4 animate-spin" />}Check answer
              </button>
            ) : null}
            <button className={btn("outline")} disabled={pending} onClick={() => load(seen)}><RefreshCw className="size-4" />Another question</button>
          </div>
        </div>
      )}
    </div>
  );
}
