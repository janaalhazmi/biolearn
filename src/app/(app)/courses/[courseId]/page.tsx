import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, ClipboardCheck, Layers3, PlayCircle } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { loadAnalytics } from "@/lib/data/analytics";
import { PageHeader } from "@/components/shell/topbar";
import { Chip, LinkButton, STATUS_META } from "@/components/ui-kit";
import { Meter, Ring } from "@/components/charts/ring";
import { courseVar } from "@/lib/nav";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Course");

export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const { user, supabase } = await requireUser();
  const a = await loadAnalytics(supabase, user.id);
  const { t, locale } = await getT();
  const course = a.courses.find((c) => c.id === courseId);
  if (!course) notFound();
  const lectures = a.lectures.filter((l) => l.course_id === courseId);
  const color = courseVar(course.id);
  const rl = new Map(a.readiness.perLecture.map((r) => [r.lectureId, r]));
  const total = lectures.reduce((s, l) => s + (a.slideCount.get(l.id) ?? 0), 0) || 1;
  const readiness = Math.round(lectures.reduce((s, l) => s + (rl.get(l.id)?.readiness ?? 0) * (a.slideCount.get(l.id) ?? 0), 0) / total);

  return (
    <>
      <PageHeader
        eyebrow={course.code}
        title={locale === "ar" && course.title_ar ? course.title_ar : course.title}
        description={<span lang="en" dir="ltr" className="block text-start">{course.description}</span>}
        actions={<><LinkButton href={`/exams/new?course=${course.id}&mode=final`} variant="outline"><ClipboardCheck className="size-4" />{t("Final simulation")}</LinkButton><LinkButton href={`/exams/new?course=${course.id}`}>{t("Practice this course")}</LinkButton></>}
      />
      <div className="mb-6 flex items-center gap-5 surface p-5">
        <Ring value={readiness} size={88} stroke={8} sublabel={t("Ready")} color={color} />
        <p className="text-sm text-muted-foreground">{t("Readiness for {code} is weighted by lecture length. Study every slide and test yourself on each lecture to raise it.", { code: course.code })}</p>
      </div>
      <div className="grid gap-3">
        {lectures.map((l, i) => {
          const r = rl.get(l.id);
          const count = a.slideCount.get(l.id) ?? 0;
          const done = Math.min(a.completed.get(l.id) ?? 0, count);
          const status = r ? STATUS_META[r.status] : STATUS_META["not-started"];
          return (
            <div key={l.id} className="surface surface-hover flex animate-fade-up flex-col gap-4 p-4 md:flex-row md:items-center md:p-5" style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>
              <div className="grid size-12 shrink-0 place-items-center rounded-xl font-display text-lg font-semibold text-white" style={{ background: color }}>{l.number}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/lectures/${l.id}`} lang="en" className="font-semibold hover:text-primary">{l.title}</Link>
                  <Chip tone={status.tone}>{t(status.label)}</Chip>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground"><Layers3 className="me-1 inline size-3" />{t("{count} slides · {done} studied · readiness {r}%", { count, done, r: r?.readiness ?? 0 })}{r?.accuracy != null ? t(" · accuracy {a}%", { a: r.accuracy }) : ""}</p>
                <Meter value={count ? (done / count) * 100 : 0} color={color} className="mt-2.5 max-w-md" />
              </div>
              <div className="flex gap-2">
                <LinkButton href={`/lectures/${l.id}`} variant={done ? "outline" : "primary"} className="h-9"><PlayCircle className="size-4" />{done ? (done >= count ? t("Review") : t("Continue")) : t("Study")}</LinkButton>
                <LinkButton href={`/lectures/${l.id}/flashcards`} variant="ghost" className="h-9"><BookOpen className="size-4" />{t("Cards")}</LinkButton>
                <LinkButton href={`/exams/new?lecture=${l.id}`} variant="ghost" className="h-9"><ClipboardCheck className="size-4" />{t("Quiz")}</LinkButton>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
