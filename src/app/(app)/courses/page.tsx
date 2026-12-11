import Link from "next/link";
import { ArrowUpRight, Layers } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { loadAnalytics } from "@/lib/data/analytics";
import { PageHeader } from "@/components/shell/topbar";
import { Meter } from "@/components/charts/ring";
import { courseVar } from "@/lib/nav";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Courses");

export default async function CoursesPage() {
  const { user, supabase } = await requireUser();
  const a = await loadAnalytics(supabase, user.id);
  const { t, locale } = await getT();
  return (
    <>
      <PageHeader eyebrow={t("Library")} title={t("Your courses")} description={t("Every lecture from your uploaded course files, organised slide by slide.")} />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {a.courses.map((c, i) => {
          const lectures = a.lectures.filter((l) => l.course_id === c.id);
          const total = lectures.reduce((s, l) => s + (a.slideCount.get(l.id) ?? 0), 0);
          const done = lectures.reduce((s, l) => s + Math.min(a.completed.get(l.id) ?? 0, a.slideCount.get(l.id) ?? 0), 0);
          const rl = a.readiness.perLecture.filter((r) => r.courseId === c.id);
          const readiness = total ? Math.round(rl.reduce((s, r) => s + r.readiness * (a.slideCount.get(r.lectureId) ?? 0), 0) / total) : 0;
          const color = courseVar(c.id);
          return (
            <Link key={c.id} href={`/courses/${c.id}`} className="surface surface-hover group relative animate-fade-up overflow-hidden p-6" style={{ animationDelay: `${i * 70}ms` }}>
              <div className="absolute inset-x-0 top-0 h-1" style={{ background: color }} />
              <div className="absolute -end-10 -top-10 size-40 rounded-full opacity-[0.08] transition group-hover:opacity-[0.14]" style={{ background: color }} />
              <div className="flex items-start justify-between">
                <span className="rounded-lg px-2.5 py-1 text-xs font-bold tracking-wider text-white" style={{ background: color }}>{c.code}</span>
                <ArrowUpRight className="rtl-flip size-5 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
              </div>
              <h2 className="font-display mt-5 text-2xl font-semibold">{locale === "ar" && c.title_ar ? c.title_ar : c.title}</h2>
              {c.title_ar && <p lang={locale === "ar" ? "en" : "ar"} className="mt-1 text-sm text-muted-foreground">{locale === "ar" ? c.title : c.title_ar}</p>}
              <p lang="en" dir="ltr" className="mt-3 line-clamp-2 text-start text-sm text-muted-foreground">{c.description}</p>
              <div className="mt-6 grid grid-cols-3 gap-4 text-sm">
                <div><p className="text-xs text-muted-foreground">{t("Lectures")}</p><p className="font-semibold"><Layers className="me-1 inline size-3.5" />{lectures.length}</p></div>
                <div><p className="text-xs text-muted-foreground">{t("Studied")}</p><p className="font-semibold tabular-nums">{total ? Math.round((done / total) * 100) : 0}%</p></div>
                <div><p className="text-xs text-muted-foreground">{t("Readiness")}</p><p className="font-semibold tabular-nums">{readiness}%</p></div>
              </div>
              <Meter value={total ? (done / total) * 100 : 0} color={color} className="mt-4" />
            </Link>
          );
        })}
      </div>
    </>
  );
}
