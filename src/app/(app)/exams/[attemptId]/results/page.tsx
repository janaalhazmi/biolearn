import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BookOpen, CheckCircle2, CircleAlert, Clock, RotateCcw, XCircle } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { loadResults } from "@/lib/exam/service";
import { signedSlideUrls } from "@/lib/data/content";
import { Ring } from "@/components/charts/ring";
import { Chip, LinkButton, Panel } from "@/components/ui-kit";
import { ResultsReview } from "@/components/exam/results-review";
import { MODE_META } from "@/lib/exam/types";
import { TYPE_LABEL } from "@/lib/exam/types";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  const { user, supabase } = await requireUser();
  const res = await loadResults(user.id, attemptId);
  if (!res) notFound();
  const { attempt, items } = res;
  const pct = Number(attempt.percentage ?? 0);
  const correct = items.filter((x) => x.feedback.verdict === "correct").length;
  const partial = items.filter((x) => x.feedback.verdict === "partial").length;
  const wrong = items.length - correct - partial;
  const mins = attempt.submitted_at ? Math.max(1, Math.round((new Date(attempt.submitted_at).getTime() - new Date(attempt.started_at).getTime()) / 60000)) : null;

  const byType = Object.entries(
    items.reduce<Record<string, { s: number; m: number }>>((acc, x) => {
      const t = (acc[x.question.type] ??= { s: 0, m: 0 });
      t.s += x.score;
      t.m += x.maxScore;
      return acc;
    }, {}),
  );
  const imageIds = items.map((x) => x.question.image_slide_id).filter((x): x is string => !!x);
  const sourceIds = [...new Set(items.flatMap((x) => x.question.source_slide_ids))];
  const { data: slides } = await supabase.from("slides").select("id, image_path, lecture_id, position").in("id", [...new Set([...imageIds, ...sourceIds])]);
  const urls = await signedSlideUrls(supabase, (slides ?? []).filter((s) => imageIds.includes(s.id)).map((s) => s.image_path));
  const slideInfo = Object.fromEntries((slides ?? []).map((s) => [s.id, { url: urls.get(s.image_path), lecture: s.lecture_id, position: s.position }]));

  return (
    <>
      <div className="surface relative mb-6 overflow-hidden p-6 md:p-8">
        <div className="absolute inset-0 bg-grid opacity-50 [mask-image:linear-gradient(to_left,black,transparent_60%)]" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center">
          <Ring value={pct} size={150} stroke={12} label={attempt.grade ?? "—"} sublabel={`${Math.round(pct)}%`} color={pct >= 70 ? "var(--success)" : pct >= 50 ? "var(--warning)" : "var(--destructive)"} />
          <div className="flex-1">
            <Chip tone="primary">{MODE_META[attempt.mode].label}</Chip>
            <h1 className="font-display mt-2 text-3xl font-semibold">{attempt.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Score {attempt.score} / {attempt.max_score} points{mins ? <> · <Clock className="inline size-3.5" /> {mins} min</> : null} · {new Date(attempt.submitted_at ?? attempt.started_at).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Chip tone="success"><CheckCircle2 className="size-3" />{correct} correct</Chip>
              <Chip tone="warning"><CircleAlert className="size-3" />{partial} partial</Chip>
              <Chip tone="danger"><XCircle className="size-3" />{wrong} incorrect</Chip>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <LinkButton href="/exams/new?mode=weakness"><RotateCcw className="size-4" />Practise mistakes</LinkButton>
            <LinkButton href="/readiness" variant="outline">View readiness</LinkButton>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr]">
        <Panel title="By question type" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="space-y-3 text-sm">
            {byType.map(([t, v]) => (
              <li key={t}>
                <div className="flex justify-between"><span>{TYPE_LABEL[t]}</span><span className="font-semibold tabular-nums">{Math.round((v.s / (v.m || 1)) * 100)}%</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(v.s / (v.m || 1)) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
          <Link href="/courses" className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-primary"><BookOpen className="size-3.5" />Revisit lectures</Link>
        </Panel>
        <ResultsReview items={items} slideInfo={slideInfo} />
      </div>
    </>
  );
}
