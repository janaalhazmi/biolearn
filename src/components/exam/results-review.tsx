"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Flag } from "lucide-react";
import type { Feedback, PublicQuestion } from "@/lib/exam/types";
import { FeedbackPanel, QuestionInput, QuestionMeta } from "./question-view";
import { cn } from "@/lib/utils";

type Item = { question: PublicQuestion & { explanation: string }; response: unknown; score: number; maxScore: number; isCorrect: boolean; flagged: boolean; feedback: Feedback };

export function ResultsReview({ items, slideInfo }: { items: Item[]; slideInfo: Record<string, { url?: string; lecture: string; position: number }> }) {
  const [filter, setFilter] = useState<"all" | "wrong" | "flagged">("all");
  const shown = items.map((x, i) => ({ ...x, n: i })).filter((x) => filter === "all" || (filter === "wrong" ? x.feedback.verdict !== "correct" : x.flagged));
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["all", "wrong", "flagged"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cn("rounded-full border px-3.5 py-1.5 text-sm font-medium", filter === f ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>
            {f === "all" ? `All (${items.length})` : f === "wrong" ? "To review" : "Flagged"}
          </button>
        ))}
      </div>
      {shown.map((x) => (
        <div key={x.question.id} className="surface p-5 md:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <QuestionMeta q={x.question} index={x.n} />
            {x.flagged && <Flag className="size-4 fill-warning text-warning" />}
          </div>
          <QuestionInput q={x.question} value={x.response} onChange={() => {}} disabled feedback={x.feedback} imageUrl={x.question.image_slide_id ? slideInfo[x.question.image_slide_id]?.url : undefined} />
          <div className="mt-5"><FeedbackPanel feedback={{ ...x.feedback, explanation: x.feedback.explanation ?? x.question.explanation }} score={x.score} maxScore={x.maxScore} /></div>
          {x.question.source_slide_ids.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
              <BookOpen className="size-3.5" />Source:
              {x.question.source_slide_ids.map((id) => slideInfo[id] && (
                <Link key={id} href={`/lectures/${slideInfo[id].lecture}?s=${slideInfo[id].position}`} className="font-medium text-primary hover:underline">
                  {slideInfo[id].lecture.toUpperCase().replace(/^([A-Z]+)(\d+)-L/, "$1 $2 · L")} slide {slideInfo[id].position}
                </Link>
              ))}
            </div>
          )}
        </div>
      ))}
      {!shown.length && <p className="text-sm text-muted-foreground">Nothing to show for this filter.</p>}
    </div>
  );
}
