"use client";

import { useState } from "react";
import { Check, CheckCircle2, CircleAlert, Maximize2, X, XCircle } from "lucide-react";
import type { Feedback, PublicQuestion } from "@/lib/exam/types";
import { Chip } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { ImageLightbox } from "@/components/lecture/image-lightbox";

import { TYPE_LABEL } from "@/lib/exam/types";
export { TYPE_LABEL };
export const DIFF_TONE = { easy: "success", medium: "primary", hard: "warning", extreme: "danger" } as const;

export function QuestionMeta({ q, index, total }: { q: PublicQuestion; index?: number; total?: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {index !== undefined && <span className="text-xs font-semibold text-muted-foreground">Question {index + 1}{total ? ` of ${total}` : ""}</span>}
      <Chip>{TYPE_LABEL[q.type]}</Chip>
      <Chip tone={DIFF_TONE[q.difficulty]}>{q.difficulty}</Chip>
      <Chip className="capitalize">{q.cognitive_level}</Chip>
      {q.topic && <Chip tone="primary">{q.topic}</Chip>}
    </div>
  );
}

export function QuestionInput({
  q, value, onChange, disabled, feedback, imageUrl,
}: {
  q: PublicQuestion;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  feedback?: Feedback | null;
  imageUrl?: string;
}) {
  const [zoom, setZoom] = useState(false);
  const correctText = feedback?.correctAnswer;

  const choice = (opts: { id: string; text: string }[], current: unknown, pick: (id: string) => void) => (
    <div className="grid gap-2.5" role="radiogroup">
      {opts.map((o, i) => {
        const selected = current === o.id;
        const isCorrect = feedback && correctText === o.text;
        const isWrong = feedback && selected && !isCorrect;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => pick(o.id)}
            className={cn(
              "group flex items-start gap-3 rounded-xl border bg-card px-4 py-3.5 text-start text-[15px] transition",
              !disabled && "hover:border-primary/50 hover:bg-accent/40",
              selected && !feedback && "border-primary bg-accent/60 ring-4 ring-primary/10",
              isCorrect && "border-success bg-success/10",
              isWrong && "border-destructive bg-destructive/8",
            )}
          >
            <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border text-xs font-semibold", selected && !feedback && "border-primary bg-primary text-primary-foreground", isCorrect && "border-success bg-success text-white", isWrong && "border-destructive bg-destructive text-white")}>
              {isCorrect ? <Check className="size-3.5" /> : isWrong ? <X className="size-3.5" /> : String.fromCharCode(65 + i)}
            </span>
            <span className="flex-1">{o.text}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="text-lg leading-relaxed font-medium">{q.prompt}</p>

      {q.type === "image" && imageUrl && (
        <div className="relative overflow-hidden rounded-xl border bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt="Lecture figure for this question" className="max-h-[420px] w-full object-contain" />
          <button type="button" onClick={() => setZoom(true)} className="absolute end-3 top-3 grid size-9 place-items-center rounded-lg bg-black/60 text-white backdrop-blur" aria-label="Enlarge image"><Maximize2 className="size-4" /></button>
          {zoom && <ImageLightbox src={imageUrl} alt="Lecture figure" onClose={() => setZoom(false)} />}
        </div>
      )}

      {(q.type === "mcq" || (q.type === "image" && q.image_task !== "label")) && q.options && choice(q.options, value, (id) => onChange(id))}

      {q.type === "tf" && (
        <div className="grid grid-cols-2 gap-3">
          {[true, false].map((v) => {
            const selected = value === v;
            const isCorrect = feedback && correctText === (v ? "True" : "False");
            const isWrong = feedback && selected && !isCorrect;
            return (
              <button key={String(v)} type="button" disabled={disabled} onClick={() => onChange(v)} aria-pressed={selected}
                className={cn("h-14 rounded-xl border bg-card text-base font-semibold transition", !disabled && "hover:border-primary/50",
                  selected && !feedback && "border-primary bg-accent ring-4 ring-primary/10", isCorrect && "border-success bg-success/10 text-success", isWrong && "border-destructive bg-destructive/8 text-destructive")}>
                {v ? "True" : "False"}
              </button>
            );
          })}
        </div>
      )}

      {q.type === "image" && q.image_task === "label" && q.options && (
        <LabelInput q={q} value={(value as Record<string, string>) ?? {}} onChange={onChange} disabled={disabled} feedback={feedback} />
      )}

      {(q.type === "short" || q.type === "essay") && (
        <div>
          <textarea
            value={typeof value === "string" ? value : ""}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            maxLength={8000}
            rows={q.type === "essay" ? 12 : 4}
            placeholder={q.type === "essay" ? "Write a structured academic answer: define, explain, give evidence from the lecture, and conclude…" : "Write your answer in a few sentences…"}
            className="w-full rounded-xl border bg-card p-4 text-[15px] leading-relaxed outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-80"
          />
          <p className="mt-1 text-end text-xs text-muted-foreground tabular-nums">{typeof value === "string" ? value.trim().split(/\s+/).filter(Boolean).length : 0} words</p>
        </div>
      )}
    </div>
  );
}

function LabelInput({ q, value, onChange, disabled, feedback }: { q: PublicQuestion; value: Record<string, string>; onChange: (v: unknown) => void; disabled?: boolean; feedback?: Feedback | null }) {
  const markers = q.markers ?? feedback?.labelResults?.map((l) => l.marker) ?? parseMarkers(q.prompt);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {markers.map((m) => {
        const res = feedback?.labelResults?.find((l) => l.marker === m);
        return (
          <label key={m} className={cn("flex items-center gap-3 rounded-xl border bg-card p-3", res && (res.ok ? "border-success bg-success/8" : "border-destructive bg-destructive/6"))}>
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">{m}</span>
            <select
              disabled={disabled}
              value={value[m] ?? ""}
              onChange={(e) => onChange({ ...value, [m]: e.target.value })}
              className="h-10 flex-1 rounded-lg border bg-background px-2 text-sm outline-none focus:border-primary"
            >
              <option value="">Select a term…</option>
              {q.options!.map((o) => <option key={o.id} value={o.text}>{o.text}</option>)}
            </select>
            {res && !res.ok && <span className="text-xs text-success">{res.correct}</span>}
          </label>
        );
      })}
    </div>
  );
}

export function parseMarkers(prompt: string) {
  const m = prompt.match(/\b(?:labels?|markers?|structures?)\s+((?:[A-H1-9](?:\s*(?:,|and|&)\s*)?)+)/i);
  const found = m ? m[1].match(/[A-H1-9]/g) : null;
  return found?.length ? [...new Set(found)] : ["A", "B", "C"];
}

export function FeedbackPanel({ feedback, score, maxScore }: { feedback: Feedback; score?: number; maxScore?: number }) {
  const tone = feedback.verdict === "correct" ? "success" : feedback.verdict === "partial" ? "warning" : "danger";
  const Icon = feedback.verdict === "correct" ? CheckCircle2 : feedback.verdict === "partial" ? CircleAlert : XCircle;
  return (
    <div className={cn("animate-fade-up space-y-4 rounded-2xl border p-5", tone === "success" && "border-success/40 bg-success/6", tone === "warning" && "border-warning/40 bg-warning/6", tone === "danger" && "border-destructive/30 bg-destructive/5")}>
      <div className="flex items-start gap-3">
        <Icon className={cn("mt-0.5 size-5 shrink-0", tone === "success" && "text-success", tone === "warning" && "text-warning", tone === "danger" && "text-destructive")} />
        <div className="flex-1">
          <p className="font-semibold capitalize">{feedback.verdict === "unanswered" ? "Not answered" : feedback.verdict}{score !== undefined && maxScore !== undefined && <span className="ms-2 text-sm font-normal text-muted-foreground tabular-nums">{score} / {maxScore} pts</span>}</p>
          <p className="mt-1 text-sm text-foreground/80">{feedback.summary}</p>
        </div>
        {feedback.gradedBy && <Chip>{feedback.gradedBy === "ai" ? "AI rubric grading" : feedback.gradedBy === "keywords" ? "Concept matching" : "Auto-graded"}</Chip>}
      </div>
      {feedback.correctAnswer && feedback.verdict !== "correct" && <p className="text-sm"><span className="font-medium">Correct answer: </span>{feedback.correctAnswer}</p>}
      {feedback.criteria && (
        <div className="overflow-hidden rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-3 py-2 text-start">Rubric criterion</th><th className="px-3 py-2 text-end">Score</th></tr></thead>
            <tbody>
              {feedback.criteria.map((c) => (
                <tr key={c.criterion} className="border-t align-top">
                  <td className="px-3 py-2"><p className="font-medium">{c.criterion}</p><p className="text-xs text-muted-foreground">{c.comment}</p></td>
                  <td className="px-3 py-2 text-end font-semibold tabular-nums">{c.score}/{c.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(feedback.matched?.length || feedback.missing?.length) && !feedback.criteria ? (
        <div className="flex flex-wrap gap-1.5 text-xs">
          {feedback.matched?.map((m) => <Chip key={m} tone="success"><Check className="size-3" />{m}</Chip>)}
          {feedback.missing?.map((m) => <Chip key={m} tone="danger"><X className="size-3" />{m}</Chip>)}
        </div>
      ) : null}
      {feedback.modelAnswer && (
        <details className="rounded-xl border bg-card p-3 text-sm" open={feedback.verdict !== "correct"}>
          <summary className="cursor-pointer font-medium">Ideal academic answer</summary>
          <p className="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{feedback.modelAnswer}</p>
        </details>
      )}
      {feedback.explanation && <p className="text-sm leading-relaxed text-foreground/85"><span className="font-medium">Explanation: </span>{feedback.explanation}</p>}
    </div>
  );
}
