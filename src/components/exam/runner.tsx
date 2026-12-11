"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Clock, Flag, Grid3x3, Loader2, Send } from "lucide-react";
import { checkAnswerAction, saveAnswerAction, submitExamAction } from "@/app/actions/exams";
import type { ExamMode, Feedback, PublicQuestion } from "@/lib/exam/types";
import { MODE_META } from "@/lib/exam/types";
import { FeedbackPanel, QuestionInput, QuestionMeta } from "./question-view";
import { Chip, btn } from "@/components/ui-kit";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Checked = { feedback: Feedback; score: number; maxScore: number } | null;
type Saved = { questionId: string; response: unknown; flagged: boolean; checked: Checked };

const isAnswered = (v: unknown) =>
  v !== null && v !== undefined && v !== "" && !(typeof v === "object" && Object.values(v as object).every((x) => !x));

export function ExamRunner({ attempt, questions, imageUrls, saved, serverNow }: {
  attempt: { id: string; title: string; mode: ExamMode; deadline: number | null };
  questions: PublicQuestion[];
  imageUrls: Record<string, string>;
  saved: Saved[];
  serverNow: number;
}) {
  const initial = useMemo(() => new Map(saved.map((s) => [s.questionId, s])), [saved]);
  const [i, setI] = useState(() => Math.max(0, questions.findIndex((q) => !isAnswered(initial.get(q.id)?.response))));
  const [responses, setResponses] = useState<Record<string, unknown>>(() => Object.fromEntries(saved.map((s) => [s.questionId, s.response])));
  const [flags, setFlags] = useState<Set<string>>(() => new Set(saved.filter((s) => s.flagged).map((s) => s.questionId)));
  const [checked, setChecked] = useState<Record<string, Checked>>(() => Object.fromEntries(saved.map((s) => [s.questionId, s.checked])));
  const [confirm, setConfirm] = useState(false);
  const [panel, setPanel] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [submitting, startSubmit] = useTransition();
  const [checking, startCheck] = useTransition();
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [skewMs] = useState(() => serverNow - Date.now());
  const skew = useRef(skewMs);
  const [now, setNow] = useState(() => Date.now() + skewMs);
  const practice = attempt.mode === "practice";
  const q = questions[i];

  const submit = useCallback(() => {
    startSubmit(async () => {
      // flush pending saves first
      await Promise.all(Object.entries(timers.current).map(async ([qid, t]) => {
        clearTimeout(t);
        delete timers.current[qid];
        await saveAnswerAction(attempt.id, qid, responses[qid] ?? null, flags.has(qid));
      }));
      const r = await submitExamAction(attempt.id);
      if (r?.error) toast.error(r.error);
    });
  }, [attempt.id, responses, flags]);

  // Countdown + auto-submit.
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; }, [submit]);
  const autoSubmitted = useRef(false);
  useEffect(() => {
    if (!attempt.deadline) return;
    const t = setInterval(() => {
      const n = Date.now() + skew.current;
      setNow(n);
      if (n >= attempt.deadline! && !autoSubmitted.current) {
        autoSubmitted.current = true;
        toast.info("Time is up — submitting your exam.");
        submitRef.current();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [attempt.deadline]);

  // Warn before leaving with unsaved work.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (Object.keys(timers.current).length) e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  const persist = (qid: string, value: unknown, flagged: boolean, delay = 600) => {
    clearTimeout(timers.current[qid]);
    setSaving("saving");
    timers.current[qid] = setTimeout(async () => {
      delete timers.current[qid];
      const r = await saveAnswerAction(attempt.id, qid, value ?? null, flagged);
      if (r && "error" in r && r.error) {
        setSaving("error");
        if ("expired" in r) submitRef.current();
        else toast.error(r.error);
      } else setSaving("saved");
    }, delay);
  };

  const onChange = (v: unknown) => {
    if (checked[q.id]) return;
    setResponses((r) => ({ ...r, [q.id]: v }));
    persist(q.id, v, flags.has(q.id), typeof v === "string" ? 900 : 150);
  };
  const toggleFlag = () => {
    const on = !flags.has(q.id);
    setFlags((f) => { const n = new Set(f); if (on) n.add(q.id); else n.delete(q.id); return n; });
    persist(q.id, responses[q.id] ?? null, on, 100);
  };
  const check = () =>
    startCheck(async () => {
      const r = await checkAnswerAction(attempt.id, q.id, responses[q.id] ?? null);
      if ("error" in r && r.error) toast.error(r.error);
      else if ("result" in r && r.result) setChecked((c) => ({ ...c, [q.id]: { feedback: r.result.feedback, score: r.result.score, maxScore: r.result.maxScore } }));
    });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") setI((x) => Math.min(questions.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [questions.length]);

  const answeredCount = questions.filter((x) => isAnswered(responses[x.id])).length;
  const remaining = attempt.deadline ? Math.max(0, attempt.deadline - now) : null;
  const mm = remaining !== null ? Math.floor(remaining / 60000) : 0;
  const ss = remaining !== null ? Math.floor((remaining % 60000) / 1000) : 0;
  const low = remaining !== null && remaining < 5 * 60_000;
  const cur = checked[q?.id];

  if (!q) return <p className="text-sm text-muted-foreground">This exam has no questions.</p>;

  const Nav = (
    <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-5">
      {questions.map((x, k) => {
        const c = checked[x.id];
        return (
          <button
            key={x.id}
            onClick={() => { setI(k); setPanel(false); }}
            aria-label={`Question ${k + 1}${flags.has(x.id) ? ", flagged" : ""}${isAnswered(responses[x.id]) ? ", answered" : ""}`}
            className={cn(
              "relative grid aspect-square place-items-center rounded-lg border text-xs font-semibold tabular-nums transition",
              k === i && "ring-2 ring-primary ring-offset-2 ring-offset-card",
              isAnswered(responses[x.id]) ? "border-primary/40 bg-accent text-accent-foreground" : "bg-card text-muted-foreground",
              c && (c.feedback.verdict === "correct" ? "border-success bg-success/15 text-success" : c.feedback.verdict === "partial" ? "border-warning bg-warning/15 text-warning" : "border-destructive bg-destructive/10 text-destructive"),
            )}
          >
            {k + 1}
            {flags.has(x.id) && <Flag className="absolute -end-1 -top-1 size-3 fill-warning text-warning" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div>
      <div className="sticky top-0 z-20 -mx-4 mb-6 flex items-center justify-between gap-3 border-b bg-background/85 px-4 py-3 backdrop-blur md:-mx-8 md:px-8 lg:top-0">
        <div className="min-w-0">
          <p className="truncate font-semibold">{attempt.title}</p>
          <p className="text-xs text-muted-foreground">{MODE_META[attempt.mode].label} · {answeredCount}/{questions.length} answered · <span aria-live="polite">{saving === "saving" ? "Saving…" : saving === "saved" ? "All changes saved" : saving === "error" ? "Save failed" : ""}</span></p>
        </div>
        <div className="flex items-center gap-2">
          {remaining !== null && (
            <span className={cn("flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-sm font-semibold tabular-nums", low && "animate-pulse border-destructive/50 text-destructive")} role="timer" aria-label="Time remaining">
              <Clock className="size-4" />{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
            </span>
          )}
          <button onClick={() => setPanel((p) => !p)} className={cn(btn("outline", "sm"), "lg:hidden")} aria-label="Question navigator"><Grid3x3 className="size-4" /></button>
          <button onClick={() => setConfirm(true)} className={btn("primary", "sm")}><Send className="size-3.5" />Submit</button>
        </div>
      </div>

      {panel && <div className="surface mb-5 p-4 lg:hidden">{Nav}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
        <div className="surface animate-fade-up p-5 md:p-8" key={q.id}>
          <div className="mb-5 flex items-start justify-between gap-3">
            <QuestionMeta q={q} index={i} total={questions.length} />
            <button onClick={toggleFlag} className={cn(btn("ghost", "sm"), flags.has(q.id) && "text-warning")} aria-pressed={flags.has(q.id)}>
              <Flag className={cn("size-3.5", flags.has(q.id) && "fill-warning")} />{flags.has(q.id) ? "Flagged" : "Flag for review"}
            </button>
          </div>
          <QuestionInput q={q} value={responses[q.id] ?? null} onChange={onChange} disabled={!!cur} feedback={cur?.feedback} imageUrl={q.image_slide_id ? imageUrls[q.image_slide_id] : undefined} />
          {cur && <div className="mt-6"><FeedbackPanel feedback={cur.feedback} score={cur.score} maxScore={cur.maxScore} /></div>}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
            <button onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0} className={btn("outline")}><ArrowLeft className="size-4" />Previous</button>
            <div className="flex gap-2">
              {practice && !cur && (
                <button onClick={check} disabled={checking || !isAnswered(responses[q.id])} className={btn("outline")}>
                  {checking ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Check answer
                </button>
              )}
              {i < questions.length - 1 ? (
                <button onClick={() => setI((x) => x + 1)} className={btn("primary")}>Next<ArrowRight className="size-4" /></button>
              ) : (
                <button onClick={() => setConfirm(true)} className={btn("primary")}><Send className="size-4" />Finish</button>
              )}
            </div>
          </div>
        </div>
        <aside className="hidden lg:block">
          <div className="surface sticky top-24 p-4">
            <p className="mb-3 text-sm font-semibold">Questions</p>
            {Nav}
            <div className="mt-4 space-y-1.5 text-xs text-muted-foreground">
              <p className="flex items-center gap-2"><span className="size-3 rounded border border-primary/40 bg-accent" />Answered</p>
              <p className="flex items-center gap-2"><Flag className="size-3 fill-warning text-warning" />Marked for review</p>
            </div>
          </div>
        </aside>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit your exam?</DialogTitle>
            <DialogDescription>You can&apos;t change answers after submitting.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-muted p-3"><p className="text-2xl font-semibold tabular-nums">{answeredCount}</p><p className="text-xs text-muted-foreground">Answered</p></div>
            <div className="rounded-xl bg-muted p-3"><p className="text-2xl font-semibold tabular-nums">{questions.length - answeredCount}</p><p className="text-xs text-muted-foreground">Unanswered</p></div>
            <div className="rounded-xl bg-muted p-3"><p className="text-2xl font-semibold tabular-nums">{flags.size}</p><p className="text-xs text-muted-foreground">Flagged</p></div>
          </div>
          {flags.size > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {questions.map((x, k) => flags.has(x.id) && <button key={x.id} onClick={() => { setI(k); setConfirm(false); }}><Chip tone="warning">Review Q{k + 1}</Chip></button>)}
            </div>
          )}
          <DialogFooter>
            <button onClick={() => setConfirm(false)} className={btn("outline")}>Keep working</button>
            <button onClick={submit} disabled={submitting} className={btn("primary")}>{submitting && <Loader2 className="size-4 animate-spin" />}Submit exam</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
