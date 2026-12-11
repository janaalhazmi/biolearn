"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import { createQuestionAction, publishExamAction, updateQuestionAction, type AdminState } from "@/app/actions/admin";
import { btn } from "@/components/ui-kit";
import { cn } from "@/lib/utils";

const input = "h-10 w-full rounded-lg border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15";
const area = "w-full rounded-lg border bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15";
const DIFFS = ["easy", "medium", "hard", "extreme"] as const;
const TYPES = [["mcq", "Multiple choice"], ["tf", "True / False"], ["short", "Short answer"], ["essay", "Essay"], ["image", "Image-based"]] as const;

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className={btn("primary", "sm")}>{pending && <Loader2 className="size-3.5 animate-spin" />}{children}</button>;
}
function Status({ s }: { s: AdminState }) {
  return s.message ? <p role="status" className={cn("text-xs", s.ok ? "text-success" : "text-destructive")}>{s.message}</p> : null;
}
function L({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1 text-xs font-medium text-muted-foreground"><span>{label}</span>{children}</label>;
}

export function EditQuestionForm({ q }: { q: { id: string; prompt: string; explanation: string; topic: string; difficulty: string } }) {
  const [state, action] = useActionState<AdminState, FormData>(updateQuestionAction, {});
  return (
    <form action={action} className="space-y-3 pt-3">
      <input type="hidden" name="questionId" value={q.id} />
      <L label="Question"><textarea name="prompt" defaultValue={q.prompt} rows={3} className={area} required maxLength={4000} /></L>
      <L label="Explanation (shown after grading)"><textarea name="explanation" defaultValue={q.explanation} rows={3} className={area} required maxLength={6000} /></L>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <L label="Topic"><input name="topic" defaultValue={q.topic} className={input} required maxLength={120} /></L>
        <L label="Difficulty"><select name="difficulty" defaultValue={q.difficulty} className={input}>{DIFFS.map((d) => <option key={d}>{d}</option>)}</select></L>
      </div>
      <div className="flex items-center gap-3"><Submit>Save changes</Submit><Status s={state} /></div>
    </form>
  );
}

export function CreateQuestionForm({ lectures }: { lectures: { id: string; label: string }[] }) {
  const [state, action] = useActionState<AdminState, FormData>(createQuestionAction, {});
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-2" key={state.nonce ?? 0}>
      <L label="Lecture"><select name="lectureId" className={input} required>{lectures.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></L>
      <L label="Type"><select name="type" className={input} defaultValue="mcq"><option value="mcq">Multiple choice</option><option value="tf">True / False</option><option value="short">Short answer</option></select></L>
      <div className="md:col-span-2"><L label="Question"><textarea name="prompt" rows={2} className={area} required maxLength={4000} /></L></div>
      <fieldset className="space-y-2 rounded-lg border p-3 md:col-span-2">
        <legend className="px-1 text-xs font-medium text-muted-foreground">Answer — fill the section matching the chosen type</legend>
        <p className="text-xs font-semibold">Multiple choice options (3–6) · mark the correct one</p>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="radio" name="correct" value={i} defaultChecked={i === 0} aria-label={`Option ${i + 1} is correct`} />
            <input name="option" placeholder={`Option ${String.fromCharCode(65 + i)}${i > 2 ? " (optional)" : ""}`} className={input} maxLength={500} />
          </div>
        ))}
        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-[160px_1fr]">
          <L label="True/False answer"><select name="value" className={input}><option value="true">True</option><option value="false">False</option></select></L>
          <L label="Short answer: key terms (comma-separated)"><input name="keyTerms" className={input} maxLength={1000} placeholder="e.g. active site, substrate" /></L>
        </div>
        <L label="Short answer: model answer"><textarea name="modelAnswer" rows={2} className={area} maxLength={3000} /></L>
      </fieldset>
      <div className="md:col-span-2"><L label="Explanation"><textarea name="explanation" rows={2} className={area} required maxLength={6000} /></L></div>
      <L label="Topic"><input name="topic" className={input} required maxLength={120} /></L>
      <div className="grid grid-cols-2 gap-3">
        <L label="Difficulty"><select name="difficulty" className={input} defaultValue="medium">{DIFFS.map((d) => <option key={d}>{d}</option>)}</select></L>
        <L label="Cognitive level"><select name="cognitive" className={input} defaultValue="understanding">{["memorization", "understanding", "application", "analysis", "comparison", "critical"].map((c) => <option key={c}>{c}</option>)}</select></L>
      </div>
      <div className="flex items-center gap-3 md:col-span-2"><Submit>Add question</Submit><Status s={state} /></div>
    </form>
  );
}

export function PublishExamForm({ courses, lectures }: { courses: { id: string; code: string }[]; lectures: { id: string; label: string; courseId: string }[] }) {
  const [state, action] = useActionState<AdminState, FormData>(publishExamAction, {});
  return (
    <form action={action} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <L label="Title"><input name="title" className={input} required minLength={3} maxLength={160} placeholder="e.g. BCH 103 Midterm practice" /></L>
      <L label="Mode"><select name="mode" className={input} defaultValue="exam"><option value="exam">Exam (timed, graded at end)</option><option value="final">Final simulation</option><option value="practice">Practice (instant feedback)</option><option value="challenge">Challenge (hard only)</option></select></L>
      <div className="md:col-span-2"><L label="Description (optional)"><input name="description" className={input} maxLength={1000} /></L></div>
      <L label="Course"><select name="courseId" className={input} defaultValue=""><option value="">All courses</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select></L>
      <div className="grid grid-cols-2 gap-3">
        <L label="Questions"><input name="count" type="number" min={1} max={100} defaultValue={20} className={input} /></L>
        <L label="Minutes (0 = untimed)"><input name="durationMinutes" type="number" min={0} max={240} defaultValue={30} className={input} /></L>
      </div>
      <fieldset className="md:col-span-2"><legend className="mb-1 text-xs font-medium text-muted-foreground">Question types</legend>
        <div className="flex flex-wrap gap-3 text-sm">{TYPES.map(([v, l]) => <label key={v} className="flex items-center gap-1.5"><input type="checkbox" name="types" value={v} defaultChecked={v !== "essay"} />{l}</label>)}</div>
      </fieldset>
      <fieldset className="md:col-span-2"><legend className="mb-1 text-xs font-medium text-muted-foreground">Difficulty (none = all)</legend>
        <div className="flex flex-wrap gap-3 text-sm">{DIFFS.map((d) => <label key={d} className="flex items-center gap-1.5 capitalize"><input type="checkbox" name="difficulties" value={d} />{d}</label>)}</div>
      </fieldset>
      <div className="md:col-span-2"><L label="Limit to lectures (optional, Ctrl/Cmd-click for several)">
        <select name="lectureIds" multiple className={cn(area, "h-36")}>{lectures.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
      </L></div>
      <div className="flex items-center gap-3 md:col-span-2"><Submit>Publish exam</Submit><Status s={state} /></div>
    </form>
  );
}
