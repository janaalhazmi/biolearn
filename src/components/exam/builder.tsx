"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Flame, Loader2, Sparkles, Target, Timer, Trophy, Wand2, Zap } from "lucide-react";
import { createExamAction, generateQuestionsAction } from "@/app/actions/exams";
import { MODE_META, type Difficulty, type ExamMode, type QuestionType } from "@/lib/exam/types";
import { TYPE_LABEL } from "./question-view";
import { Panel, btn } from "@/components/ui-kit";
import { cn } from "@/lib/utils";

type Course = { id: string; code: string; title: string };
type Lecture = { id: string; course_id: string; number: number; title: string };
const TYPES: QuestionType[] = ["mcq", "tf", "short", "essay", "image"];
const DIFFS: Difficulty[] = ["easy", "medium", "hard", "extreme"];
const MODE_ICON = { practice: Target, exam: Timer, challenge: Zap, weakness: Flame, final: Trophy };

export function ExamBuilder({ courses, lectures, bank, initialMode, initialCourse, initialLecture, aiEnabled }: {
  courses: Course[]; lectures: Lecture[]; bank: [string, string, string, string][]; initialMode: ExamMode; initialCourse: string; initialLecture?: string; aiEnabled: boolean;
}) {
  const [mode, setMode] = useState<ExamMode>(initialMode);
  const [course, setCourse] = useState(initialCourse || "all");
  const [selected, setSelected] = useState<string[]>(initialLecture ? [initialLecture] : []);
  const [types, setTypes] = useState<QuestionType[]>(["mcq", "tf", "short", "image"]);
  const [diffs, setDiffs] = useState<Difficulty[]>(["easy", "medium", "hard"]);
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(initialMode === "final" ? 40 : 15);
  const [duration, setDuration] = useState<number | null>(initialMode === "final" ? 90 : initialMode === "exam" ? 20 : null);
  const [pending, start] = useTransition();
  const [genPending, startGen] = useTransition();
  const [genCount, setGenCount] = useState(10);
  const [genDiff, setGenDiff] = useState<Difficulty | "mixed">("mixed");

  const courseLectures = lectures.filter((l) => course === "all" || l.course_id === course);
  const scopeLectures = selected.length ? selected : courseLectures.map((l) => l.id);
  const effDiffs = mode === "challenge" ? (["hard", "extreme"] as Difficulty[]) : diffs;
  const available = bank.filter(([l, t, d, tp]) => scopeLectures.includes(l) && types.includes(t as QuestionType) && (!effDiffs.length || effDiffs.includes(d as Difficulty)) && (!topic || tp.toLowerCase().includes(topic.toLowerCase()))).length;
  const topics = [...new Set(bank.filter(([l]) => scopeLectures.includes(l)).map(([, , , t]) => t).filter(Boolean))].sort();

  const pickMode = (m: ExamMode) => {
    setMode(m);
    if (m === "final") { setCount(40); setDuration(90); setSelected([]); setTypes(["mcq", "tf", "short", "essay", "image"]); setDiffs(["easy", "medium", "hard", "extreme"]); }
    else if (m === "exam") setDuration((d) => d ?? 20);
    else if (m === "practice") setDuration(null);
  };
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const submit = () =>
    start(async () => {
      const res = await createExamAction({
        mode, courseId: course === "all" ? undefined : course, lectureIds: selected.length ? selected : undefined,
        topic: topic || undefined, types, difficulties: effDiffs, count, durationMinutes: mode === "practice" ? null : duration,
      });
      if (res?.error) toast.error(res.error);
    });

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <Panel title="1 · Mode">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {(Object.keys(MODE_META) as ExamMode[]).map((m) => {
              const Icon = MODE_ICON[m];
              return (
                <button key={m} onClick={() => pickMode(m)} className={cn("rounded-xl border p-3 text-start transition", mode === m ? "border-primary bg-accent ring-4 ring-primary/10" : "hover:border-primary/40")}>
                  <Icon className="size-4 text-primary" />
                  <p className="mt-2 text-sm font-semibold">{MODE_META[m].label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{MODE_META[m].description}</p>
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel title="2 · Scope" description="Choose a course, then optionally specific lectures and a topic">
          <div className="flex flex-wrap gap-2">
            <Pill active={course === "all"} onClick={() => { setCourse("all"); setSelected([]); }}>All courses</Pill>
            {courses.map((c) => <Pill key={c.id} active={course === c.id} onClick={() => { setCourse(c.id); setSelected([]); }}>{c.code}</Pill>)}
          </div>
          {mode !== "final" && (
            <div className="mt-4 max-h-64 overflow-y-auto rounded-xl border p-2">
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {courseLectures.map((l) => (
                  <label key={l.id} className={cn("flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-muted", selected.includes(l.id) && "bg-accent")}>
                    <input type="checkbox" checked={selected.includes(l.id)} onChange={() => setSelected((s) => toggle(s, l.id))} className="accent-[var(--primary)]" />
                    <span className="truncate">{courses.find((c) => c.id === l.course_id)?.code} · L{l.number} {l.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">{selected.length ? `${selected.length} lecture(s) selected` : `All ${courseLectures.length} lectures in scope`}</p>
          {mode !== "final" && (
            <div className="mt-4">
              <label className="text-sm font-medium" htmlFor="topic">Topic (optional)</label>
              <input id="topic" list="topics" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} placeholder="e.g. Hydrogen bonds" className="mt-1.5 h-10 w-full rounded-xl border bg-card px-3 text-sm outline-none focus:border-primary" />
              <datalist id="topics">{topics.map((t) => <option key={t} value={t} />)}</datalist>
            </div>
          )}
        </Panel>

        <Panel title="3 · Format">
          <p className="mb-2 text-sm font-medium">Question types</p>
          <div className="flex flex-wrap gap-2">{TYPES.map((t) => <Pill key={t} active={types.includes(t)} onClick={() => setTypes((x) => (x.length === 1 && x[0] === t ? x : toggle(x, t)))}>{TYPE_LABEL[t]}</Pill>)}</div>
          <p className="mt-5 mb-2 text-sm font-medium">Difficulty</p>
          <div className="flex flex-wrap gap-2">
            {DIFFS.map((d) => <Pill key={d} disabled={mode === "challenge"} active={effDiffs.includes(d)} onClick={() => setDiffs((x) => (x.length === 1 && x[0] === d ? x : toggle(x, d)))}><span className="capitalize">{d}</span></Pill>)}
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Number of questions: <span className="tabular-nums text-primary">{count}</span>
              <input type="range" min={5} max={mode === "final" ? 100 : 50} step={5} value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-2 w-full accent-[var(--primary)]" />
            </label>
            {mode !== "practice" && (
              <label className="text-sm font-medium">Duration: <span className="tabular-nums text-primary">{duration ?? 0} min</span>
                <input type="range" min={5} max={180} step={5} value={duration ?? 20} onChange={(e) => setDuration(Number(e.target.value))} className="mt-2 w-full accent-[var(--primary)]" />
              </label>
            )}
          </div>
        </Panel>
      </div>

      <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
        <Panel>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Summary</p>
          <p className="font-display mt-2 text-2xl font-semibold">{MODE_META[mode].label}</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="flex justify-between"><span className="text-muted-foreground">Questions</span><span className="font-medium tabular-nums">{Math.min(count, available)} {available < count && <span className="text-warning">(of {count})</span>}</span></li>
            <li className="flex justify-between"><span className="text-muted-foreground">Available in bank</span><span className="font-medium tabular-nums">{available}</span></li>
            <li className="flex justify-between"><span className="text-muted-foreground">Timer</span><span className="font-medium">{mode === "practice" || !duration ? "Untimed" : `${duration} min`}</span></li>
            <li className="flex justify-between"><span className="text-muted-foreground">Feedback</span><span className="font-medium">{mode === "practice" ? "Instant" : "After submission"}</span></li>
          </ul>
          <button onClick={submit} disabled={pending || (available === 0 && mode !== "weakness")} className={cn(btn("primary", "lg"), "mt-5 w-full")}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Start exam
          </button>
          {available === 0 && <p className="mt-2 text-xs text-muted-foreground">No questions match yet — widen the filters or generate new ones below.</p>}
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><Wand2 className="size-4 text-primary" />Generate new questions</span>} description="Fresh questions written from the selected lectures' slides — not rewordings.">
          {aiEnabled ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(["mixed", ...DIFFS] as const).map((d) => <Pill key={d} small active={genDiff === d} onClick={() => setGenDiff(d)}><span className="capitalize">{d}</span></Pill>)}
              </div>
              <label className="block text-xs font-medium">How many: <span className="text-primary tabular-nums">{genCount}</span>
                <input type="range" min={3} max={20} value={genCount} onChange={(e) => setGenCount(Number(e.target.value))} className="w-full accent-[var(--primary)]" />
              </label>
              <button
                disabled={genPending || (!selected.length && courseLectures.length > 10)}
                onClick={() => startGen(async () => {
                  const r = await generateQuestionsAction({ lectureIds: scopeLectures.slice(0, 10), topic: topic || undefined, types, difficulty: genDiff, count: genCount, startMode: mode === "practice" ? "practice" : "exam" });
                  if (r?.error) toast.error(r.error);
                })}
                className={cn(btn("outline"), "w-full")}
              >
                {genPending ? <><Loader2 className="size-4 animate-spin" />Writing questions…</> : <><Sparkles className="size-4" />Generate &amp; start</>}
              </button>
              {!selected.length && courseLectures.length > 10 && <p className="text-xs text-muted-foreground">Select up to 10 lectures to generate from.</p>}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">AI generation becomes available once the server has an Anthropic API key configured.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Pill({ active, onClick, children, disabled, small }: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; small?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-pressed={active} className={cn("rounded-full border font-medium transition disabled:opacity-60", small ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm", active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40")}>
      {children}
    </button>
  );
}
