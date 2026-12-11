import Link from "next/link";
import { AlertTriangle, ArrowRight, Award, Info, TrendingDown } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { loadAnalytics } from "@/lib/data/analytics";
import { PageHeader } from "@/components/shell/topbar";
import { Chip, Panel, STATUS_META } from "@/components/ui-kit";
import { Meter, Ring } from "@/components/charts/ring";
import { courseVar } from "@/lib/nav";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";
import { localizeRecommendation } from "@/lib/i18n/recommendations";

export const generateMetadata = titled("Readiness");

export default async function ReadinessPage() {
  const { user, supabase } = await requireUser();
  const a = await loadAnalytics(supabase, user.id);
  const r = a.readiness;
  const { t, locale } = await getT();
  const recs = a.recommendations.map((x) => localizeRecommendation(x, t));
  const predicted = r.perLecture
    .filter((l) => (l.coverage > 0 && l.answered === 0) || (l.coverage < 40 && l.answered > 0) || l.repeatedMistakes > 0)
    .concat(r.perLecture.filter((l) => r.decliningTopics.some((d) => d.lectureId === l.lectureId)))
    .filter((l, i, arr) => arr.findIndex((x) => x.lectureId === l.lectureId) === i)
    .slice(0, 6);

  return (
    <>
      <PageHeader eyebrow={t("Academic readiness")} title={t("How ready are you?")} description={t("An evidence-based estimate per lecture — built from what you've studied and how you perform, weighted by difficulty and recency.")} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-5">
          <Panel className="text-center">
            <Ring value={r.overall} size={190} stroke={14} sublabel={t("Overall")} />
            <p className="mt-4 text-sm text-muted-foreground">{t(r.overall >= 85 ? "Exam-ready across your courses." : r.overall >= 70 ? "Nearly there — target the weak spots below." : r.overall >= 45 ? "Solid progress. Keep studying and testing yourself." : "Early days — study lectures and take practice exams to build evidence.")}</p>
          </Panel>
          <Panel title={<span className="flex items-center gap-2"><Info className="size-4 text-primary" />{t("How it's calculated")}</span>}>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li><b className="text-foreground">30%</b> {t("lecture coverage (slides studied)")}</li>
              <li><b className="text-foreground">70%</b> {t("exam evidence: accuracy weighted by difficulty & recency (60%), short-answer & essay quality (25%), consistency across attempts (15%)")}</li>
              <li>{t("Evidence is scaled by confidence — you need ~12 distinct questions per lecture for full credit, and harder questions count more.")}</li>
              <li>{t("Repeated mistakes on the same question reduce readiness until you get it right.")}</li>
            </ul>
          </Panel>
          <Panel title={t("Recommended next steps")}>
            <ul className="space-y-2">
              {recs.map((rec) => (
                <li key={rec.title}>
                  <Link href={rec.href} className="group flex items-start gap-3 rounded-xl border p-3 hover:border-primary/40">
                    <div className="flex-1"><p className="text-sm font-medium">{rec.title}</p><p className="text-xs text-muted-foreground">{rec.detail}</p></div>
                    <ArrowRight className="rtl-flip mt-0.5 size-4 text-muted-foreground group-hover:text-primary" />
                  </Link>
                </li>
              ))}
              {!recs.length && <p className="text-sm text-muted-foreground">{t("Start any lecture to get recommendations.")}</p>}
            </ul>
          </Panel>
        </div>
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Panel title={<span className="flex items-center gap-2"><TrendingDown className="size-4 text-destructive" />{t("Needs revision")}</span>}>
              {r.weakTopics.length ? <ul className="space-y-2 text-sm">{r.weakTopics.slice(0, 6).map((w) => <li key={w.lectureId + w.topic} className="flex justify-between gap-2"><span lang="en" className="truncate">{w.topic}</span><Chip tone="danger">{Math.round(w.ratio * 100)}%</Chip></li>)}</ul> : <p className="text-xs text-muted-foreground">{t("No weak topics yet.")}</p>}
            </Panel>
            <Panel title={<span className="flex items-center gap-2"><Award className="size-4 text-success" />{t("Mastered")}</span>}>
              {r.strongTopics.length ? <ul className="space-y-2 text-sm">{r.strongTopics.slice(0, 6).map((w) => <li key={w.lectureId + w.topic} className="flex justify-between gap-2"><span lang="en" className="truncate">{w.topic}</span><Chip tone="success">{Math.round(w.ratio * 100)}%</Chip></li>)}</ul> : <p className="text-xs text-muted-foreground">{t("Master a topic by scoring 85%+ on 3+ questions.")}</p>}
            </Panel>
            <Panel title={<span className="flex items-center gap-2"><AlertTriangle className="size-4 text-warning" />{t("Predicted weak areas")}</span>}>
              {predicted.length ? (
                <ul className="space-y-2 text-sm">
                  {predicted.map((l) => (
                    <li key={l.lectureId}>
                      <Link href={`/lectures/${l.lectureId}`} lang="en" className="block truncate hover:text-primary">{a.lectureNames.get(l.lectureId)}</Link>
                      <p className="text-xs text-muted-foreground">{l.repeatedMistakes ? t("{n} repeated mistake(s)", { n: l.repeatedMistakes }) : l.answered === 0 ? t("Studied but never tested") : r.decliningTopics.some((d) => d.lectureId === l.lectureId) ? t("Scores are declining") : t("Tested before studying")}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-xs text-muted-foreground">{t("Nothing predicted yet.")}</p>}
            </Panel>
          </div>
          {a.courses.map((c) => {
            const ls = r.perLecture.filter((l) => l.courseId === c.id);
            return (
              <Panel key={c.id} title={<span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: courseVar(c.id) }} />{c.code} · {locale === "ar" && c.title_ar ? c.title_ar : c.title}</span>}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="text-xs text-muted-foreground"><tr className="border-b"><th className="py-2 text-start font-medium">{t("Lecture")}</th><th className="py-2 text-start font-medium">{t("Readiness")}</th><th className="py-2 text-end font-medium">{t("Coverage")}</th><th className="py-2 text-end font-medium">{t("Accuracy")}</th><th className="py-2 text-end font-medium">{t("Written")}</th><th className="py-2 text-end font-medium">{t("Consistency")}</th><th className="py-2 text-end font-medium">{t("Status")}</th></tr></thead>
                    <tbody>
                      {ls.map((l) => (
                        <tr key={l.lectureId} className="border-b last:border-0">
                          <td className="py-2.5 pe-3"><Link href={`/lectures/${l.lectureId}`} lang="en" className="hover:text-primary">L{l.number} · {l.title}</Link></td>
                          <td className="w-40 py-2.5"><div className="flex items-center gap-2"><Meter value={l.readiness} color={courseVar(c.id)} /><span className="w-9 text-end font-semibold tabular-nums">{l.readiness}%</span></div></td>
                          <td className="py-2.5 text-end tabular-nums">{l.coverage}%</td>
                          <td className="py-2.5 text-end tabular-nums">{l.accuracy ?? "—"}{l.accuracy !== null && "%"}</td>
                          <td className="py-2.5 text-end tabular-nums">{l.written ?? "—"}{l.written !== null && "%"}</td>
                          <td className="py-2.5 text-end tabular-nums">{l.consistency ?? "—"}{l.consistency !== null && "%"}</td>
                          <td className="py-2.5 text-end"><Chip tone={STATUS_META[l.status].tone}>{t(STATUS_META[l.status].label)}</Chip></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            );
          })}
        </div>
      </div>
    </>
  );
}
