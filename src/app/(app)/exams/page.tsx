import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ClipboardList, Flame, Plus, Target, Timer, Trophy, Zap } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/shell/topbar";
import { Chip, EmptyState, LinkButton, Panel } from "@/components/ui-kit";
import { MODE_META, type ExamMode } from "@/lib/exam/types";
import { startPublishedExamAction } from "@/app/actions/exams";
import { btn } from "@/components/ui-kit";

const ERRORS: Record<string, string> = {
  "no-questions": "That exam has no published questions available yet. Please try again later.",
  rate: "You've started many exams recently. Please wait a few minutes.",
  "exam-config": "That exam is misconfigured. Please let your administrator know.",
};

export const metadata: Metadata = { title: "Exams" };

const MODE_ICON: Record<ExamMode, React.ComponentType<{ className?: string }>> = { practice: Target, exam: Timer, challenge: Zap, weakness: Flame, final: Trophy };

export default async function ExamsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { user, supabase } = await requireUser();
  const { data: official } = await supabase.from("published_exams").select("id, title, description, config").eq("published", true).order("created_at", { ascending: false });
  const { data: attempts } = await supabase
    .from("exam_attempts")
    .select("id, title, mode, status, percentage, grade, score, max_score, started_at, submitted_at, question_ids")
    .eq("user_id", user.id)
    .order("started_at", { ascending: false })
    .limit(100);
  return (
    <>
      <PageHeader eyebrow="Examination centre" title="Exams" description="Five modes from relaxed practice to full final-exam simulation." actions={<LinkButton href="/exams/new"><Plus className="size-4" />New exam</LinkButton>} />
      {error && ERRORS[error] && <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm text-destructive">{ERRORS[error]}</p>}
      {!!official?.length && (
        <Panel title="Official exams" description="Published by your instructors" className="mb-6">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {official.map((e) => {
              const c = e.config as { mode: ExamMode; count: number; durationMinutes: number | null };
              return (
                <form key={e.id} action={startPublishedExamAction} className="flex flex-col rounded-xl border p-4">
                  <input type="hidden" name="examId" value={e.id} />
                  <p className="font-semibold">{e.title}</p>
                  {e.description && <p className="mt-1 text-xs text-muted-foreground">{e.description}</p>}
                  <div className="mt-3 flex flex-wrap gap-1.5"><Chip>{MODE_META[c.mode]?.label}</Chip><Chip>{c.count} questions</Chip><Chip>{c.durationMinutes ? `${c.durationMinutes} min` : "Untimed"}</Chip></div>
                  <button className={`${btn("primary", "sm")} mt-4 self-start`}>Start exam</button>
                </form>
              );
            })}
          </div>
        </Panel>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {(Object.keys(MODE_META) as ExamMode[]).map((m) => {
          const Icon = MODE_ICON[m];
          return (
            <Link key={m} href={`/exams/new?mode=${m}`} className="surface surface-hover group p-5">
              <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary"><Icon className="size-5" /></span>
              <p className="mt-4 font-semibold">{MODE_META[m].label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{MODE_META[m].description}</p>
              <ArrowRight className="mt-3 size-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
            </Link>
          );
        })}
      </div>
      <Panel title="History" description="Every attempt is saved privately to your account" className="mt-6">
        {attempts?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground"><tr className="border-b"><th className="py-2 text-start font-medium">Exam</th><th className="py-2 text-start font-medium">Mode</th><th className="py-2 text-start font-medium">Date</th><th className="py-2 text-end font-medium">Questions</th><th className="py-2 text-end font-medium">Result</th></tr></thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className="py-3"><Link href={a.status === "submitted" ? `/exams/${a.id}/results` : `/exams/${a.id}`} className="font-medium hover:text-primary">{a.title}</Link></td>
                    <td className="py-3"><Chip>{MODE_META[a.mode as ExamMode].label}</Chip></td>
                    <td className="py-3 text-muted-foreground">{new Date(a.started_at).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}</td>
                    <td className="py-3 text-end tabular-nums">{a.question_ids.length}</td>
                    <td className="py-3 text-end">{a.status === "submitted" ? <Chip tone={Number(a.percentage) >= 70 ? "success" : Number(a.percentage) >= 50 ? "warning" : "danger"}>{a.grade} · {Math.round(Number(a.percentage))}%</Chip> : <Link href={`/exams/${a.id}`} className="text-xs font-medium text-primary">Resume →</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ClipboardList} title="No attempts yet" text="Build your first exam — choose lectures, question types, difficulty and duration." action={<LinkButton href="/exams/new">Create an exam</LinkButton>} />
        )}
      </Panel>
    </>
  );
}
