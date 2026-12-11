import Link from "next/link";
import { ArrowRight, BookOpenCheck, CircleHelp, Clock, Flame, GraduationCap, Sparkles, Target, TrendingDown, Trophy } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { loadAnalytics } from "@/lib/data/analytics";
import { PageHeader } from "@/components/shell/topbar";
import { Chip, EmptyState, LinkButton, Panel, STATUS_META, StatTile } from "@/components/ui-kit";
import { Ring } from "@/components/charts/ring";
import { TrendLine } from "@/components/charts/trend";
import { BarRows, ColumnBars } from "@/components/charts/bars";
import { courseVar } from "@/lib/nav";
import { MODE_META } from "@/lib/exam/types";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";
import { localizeRecommendation } from "@/lib/i18n/recommendations";

export const generateMetadata = titled("Dashboard");

export default async function DashboardPage() {
  const { user, profile, supabase } = await requireUser();
  const a = await loadAnalytics(supabase, user.id);
  const { t, dateLocale, locale } = await getT();
  const first = profile.full_name.split(" ")[0] || t("there");
  const hour = new Date().getHours();
  const greet = hour < 12 ? t("Good morning") : hour < 18 ? t("Good afternoon") : t("Good evening");

  const courseReadiness = a.courses.map((c) => {
    const ls = a.readiness.perLecture.filter((l) => l.courseId === c.id);
    const slides = ls.map((l) => a.slideCount.get(l.lectureId) ?? 0);
    const total = slides.reduce((s, n) => s + n, 0) || 1;
    return { course: c, value: Math.round(ls.reduce((s, l, i) => s + l.readiness * slides[i], 0) / total) };
  });

  const trend = [...a.submitted].reverse().slice(-12).map((x) => ({
    label: new Date(x.submitted_at ?? x.started_at).toLocaleDateString(dateLocale, { month: "short", day: "numeric" }),
    value: Math.round(Number(x.percentage ?? 0)),
    detail: x.title,
  }));
  const strongest = a.readiness.strongTopics.slice(0, 4);
  const weakest = a.readiness.weakTopics.slice(0, 4);
  const weakLectures = [...a.readiness.perLecture].filter((l) => l.status === "needs-work" || l.status === "developing").sort((x, y) => x.readiness - y.readiness).slice(0, 3);
  const recs = a.recommendations.map((r) => localizeRecommendation(r, t));
  const next = recs[0];
  const streak = (() => {
    let s = 0;
    for (const d of [...a.stats.studyDays].reverse()) { if (d.minutes >= 1) s++; else if (s || d !== a.stats.studyDays[a.stats.studyDays.length - 1]) break; }
    return s;
  })();

  return (
    <>
      <PageHeader
        eyebrow={new Date().toLocaleDateString(dateLocale, { weekday: "long", month: "long", day: "numeric" })}
        title={`${greet}${t(",")} ${first}`}
        description={t("Here's where you stand and what to study next.")}
        actions={<><LinkButton href="/courses" variant="outline">{t("Browse lectures")}</LinkButton><LinkButton href="/exams/new">{t("Start an exam")} <ArrowRight className="rtl-flip size-4" /></LinkButton></>}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel className="relative overflow-hidden lg:col-span-2">
          <div className="absolute inset-0 bg-grid opacity-60 [mask-image:linear-gradient(to_left,black,transparent_70%)] rtl:[mask-image:linear-gradient(to_right,black,transparent_70%)]" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
            <Ring value={a.readiness.overall} size={168} stroke={12} sublabel={t("Readiness")} />
            <div className="flex-1">
              <h2 className="font-display text-2xl font-semibold">{t("Academic readiness")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("Combines lecture coverage, difficulty-weighted accuracy, written answers, repeated mistakes and consistency.")}
              </p>
              {next ? (
                <Link href={next.href} className="group mt-5 flex items-center gap-4 rounded-2xl border bg-background/70 p-4 transition hover:border-primary/40">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Sparkles className="size-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-primary">{t("Recommended next")}</span>
                    <span className="block truncate font-medium">{next.title}</span>
                    <span className="block text-xs text-muted-foreground">{next.detail}</span>
                  </span>
                  <ArrowRight className="rtl-flip size-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
                </Link>
              ) : null}
            </div>
          </div>
        </Panel>
        <Panel title={t("Readiness by course")} action={<Link href="/readiness" className="text-xs font-medium text-primary hover:underline">{t("Details")}</Link>}>
          <BarRows rows={courseReadiness.map(({ course, value }) => ({ label: `${course.code} · ${locale === "ar" && course.title_ar ? course.title_ar : course.title}`, value, color: courseVar(course.id) }))} />
        </Panel>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatTile icon={Target} label={t("Overall progress")} value={`${a.stats.progressPct}%`} sub={t("{a} / {b} slides", { a: a.stats.completedSlides, b: a.stats.totalSlides })} />
        <StatTile icon={BookOpenCheck} label={t("Lectures completed")} value={a.stats.lecturesCompleted} sub={t("of {n} lectures", { n: a.stats.lectureTotal })} accent="var(--chart-2)" />
        <StatTile icon={CircleHelp} label={t("Questions answered")} value={a.stats.questionsAnswered} sub={t("in submitted exams")} accent="var(--chart-3)" />
        <StatTile icon={Trophy} label={t("Average score")} value={a.stats.averageScore === null ? "—" : `${a.stats.averageScore}%`} sub={a.submitted.length === 1 ? t("1 exam") : t("{n} exams", { n: a.submitted.length })} accent="var(--chart-4)" />
        <StatTile icon={Clock} label={t("Study time (30d)")} value={t("{h}h {m}m", { h: Math.floor(a.stats.studyMinutes30d / 60), m: a.stats.studyMinutes30d % 60 })} sub={<span className="inline-flex items-center gap-1"><Flame className="size-3" /> {t("{n}-day streak", { n: streak })}</span>} accent="var(--chart-5)" />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title={t("Exam performance")} description={t("Percentage score of your last 12 submitted exams")} className="lg:col-span-2">
          <TrendLine points={trend} />
        </Panel>
        <Panel title={t("Study time")} description={t("Active minutes per day, last 14 days")}>
          <ColumnBars data={a.stats.studyDays.map((d) => ({ label: new Date(d.date).toLocaleDateString(dateLocale, { day: "numeric", month: "short" }), value: d.minutes, full: new Date(d.date).toLocaleDateString(dateLocale, { weekday: "long", month: "short", day: "numeric" }) }))} />
        </Panel>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title={t("Needs attention")} description={t("Weakest topics and lectures")}>
          {weakest.length || weakLectures.length ? (
            <ul className="space-y-3">
              {weakest.map((w) => (
                <li key={w.lectureId + w.topic} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2"><TrendingDown className="size-4 shrink-0 text-destructive" /><span lang="en" className="truncate">{w.topic}</span></span>
                  <Chip tone="danger">{Math.round(w.ratio * 100)}%</Chip>
                </li>
              ))}
              {weakLectures.map((l) => (
                <li key={l.lectureId} className="flex items-center justify-between gap-3 text-sm">
                  <Link href={`/lectures/${l.lectureId}`} lang="en" className="truncate hover:text-primary">{a.lectureNames.get(l.lectureId)}</Link>
                  <Chip tone={STATUS_META[l.status].tone}>{l.readiness}%</Chip>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("No weak areas detected yet. Complete a few exams so BioLearn can pinpoint them.")}</p>
          )}
        </Panel>
        <Panel title={t("Strongest topics")} description={t("Consistently above 85%")}>
          {strongest.length ? (
            <ul className="space-y-3">
              {strongest.map((w) => (
                <li key={w.lectureId + w.topic} className="flex items-center justify-between gap-3 text-sm">
                  <span lang="en" className="truncate">{w.topic}</span>
                  <Chip tone="success">{Math.round(w.ratio * 100)}%</Chip>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("Answer at least three questions on a topic with 85%+ to see it here.")}</p>
          )}
        </Panel>
        <Panel title={t("Recent exams")} action={<Link href="/exams" className="text-xs font-medium text-primary hover:underline">{t("All")}</Link>}>
          {a.attempts.length ? (
            <ul className="divide-y">
              {a.attempts.slice(0, 5).map((x) => (
                <li key={x.id}>
                  <Link href={x.status === "submitted" ? `/exams/${x.id}/results` : `/exams/${x.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-primary">
                    <span className="min-w-0">
                      <span lang="en" className="block truncate font-medium">{x.title}</span>
                      <span className="text-xs text-muted-foreground">{t(MODE_META[x.mode as keyof typeof MODE_META]?.label ?? "")} · {new Date(x.started_at).toLocaleDateString(dateLocale, { month: "short", day: "numeric" })}</span>
                    </span>
                    {x.status === "submitted" ? <Chip tone={Number(x.percentage) >= 70 ? "success" : Number(x.percentage) >= 50 ? "warning" : "danger"}>{x.grade} · {Math.round(Number(x.percentage))}%</Chip> : <Chip tone="primary">{t("In progress")}</Chip>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={GraduationCap} title={t("No exams yet")} text={t("Take a practice exam to start building your readiness score.")} action={<LinkButton href="/exams/new" variant="outline">{t("Start practising")}</LinkButton>} />
          )}
        </Panel>
      </div>

      {recs.length > 1 && (
        <Panel title={t("Your study plan")} description={t("Generated from your coverage and performance")} className="mt-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {recs.map((r) => (
              <Link key={r.title} href={r.href} className="surface-hover rounded-xl border bg-background/60 p-4">
                <Chip tone="primary">{t(r.kind)}</Chip>
                <p className="mt-2 font-medium">{r.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{r.detail}</p>
              </Link>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
