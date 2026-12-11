import Link from "next/link";
import type { Metadata } from "next";
import { Activity, BookOpen, ClipboardCheck, FileQuestion, ShieldAlert, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/shell/topbar";
import { Chip, Panel, StatTile, btn } from "@/components/ui-kit";
import { Meter } from "@/components/charts/ring";
import { courseVar } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { CreateQuestionForm, EditQuestionForm, PublishExamForm } from "@/components/admin/forms";
import { deleteQuestionAction, setContentPublishedAction, setExamPublishedAction, setQuestionPublishedAction, setUserStatusAction } from "@/app/actions/admin";

export const metadata: Metadata = { title: "Admin" };

const TABS = [
  ["overview", "Overview"],
  ["students", "Students"],
  ["questions", "Questions"],
  ["exams", "Exams"],
  ["content", "Content"],
  ["audit", "Audit log"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user } = await requireAdmin();
  const sp = await searchParams;
  const tab: Tab = TABS.some(([t]) => t === sp.tab) ? (sp.tab as Tab) : "overview";
  const db = createAdminClient();
  const [{ data: courses }, { data: lectures }] = await Promise.all([
    db.from("courses").select("id, code, title, published, sort_order").order("sort_order"),
    db.from("lectures").select("id, course_id, number, title, published").order("course_id").order("number"),
  ]);
  const lectureLabel = new Map((lectures ?? []).map((l) => [l.id, `${courses?.find((c) => c.id === l.course_id)?.code} · L${l.number} ${l.title}`]));

  return (
    <>
      <PageHeader eyebrow="Administration" title="Admin console" description="Manage content, questions, exams and student accounts. Every change is recorded in the audit log." />
      <nav className="mb-5 flex gap-1 overflow-x-auto rounded-xl border bg-card p-1" aria-label="Admin sections">
        {TABS.map(([id, label]) => (
          <Link key={id} href={`/admin?tab=${id}`} className={cn("whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium", tab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>{label}</Link>
        ))}
      </nav>
      {tab === "overview" && <Overview courses={courses ?? []} lectureLabel={lectureLabel} />}
      {tab === "students" && <Students q={sp.q} me={user.id} />}
      {tab === "questions" && <Questions sp={sp} courses={courses ?? []} lectures={lectures ?? []} lectureLabel={lectureLabel} />}
      {tab === "exams" && <Exams courses={courses ?? []} lectures={(lectures ?? []).map((l) => ({ id: l.id, courseId: l.course_id, label: lectureLabel.get(l.id)! }))} />}
      {tab === "content" && <Content courses={courses ?? []} lectures={lectures ?? []} />}
      {tab === "audit" && <Audit />}
    </>
  );
}

const daysAgoIso = (d: number) => new Date(Date.now() - d * 864e5).toISOString();

type Course = { id: string; code: string; title: string; published: boolean };

async function Overview({ courses, lectureLabel }: { courses: Course[]; lectureLabel: Map<string, string> }) {
  const db = createAdminClient();
  const weekAgo = daysAgoIso(7);
  const [students, suspended, attempts, recent, questions, answers] = await Promise.all([
    db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student"),
    db.from("profiles").select("id", { count: "exact", head: true }).eq("status", "suspended"),
    db.from("exam_attempts").select("percentage, config, user_id").eq("status", "submitted").limit(5000),
    db.from("study_sessions").select("user_id").gte("created_at", weekAgo).limit(10000),
    db.from("questions").select("source, published"),
    db.from("attempt_answers").select("score, max_score, questions(lecture_id)").not("score", "is", null).limit(20000),
  ]);
  const att = attempts.data ?? [];
  const avg = att.length ? Math.round(att.reduce((s, a) => s + Number(a.percentage ?? 0), 0) / att.length) : null;
  const activeWeek = new Set([...(recent.data ?? []).map((r) => r.user_id)]).size;
  const qs = questions.data ?? [];
  const perCourse = courses.map((c) => {
    const rows = att.filter((a) => (a.config as { courseId?: string })?.courseId === c.id);
    return { ...c, n: rows.length, avg: rows.length ? Math.round(rows.reduce((s, a) => s + Number(a.percentage ?? 0), 0) / rows.length) : null };
  });
  const byLecture = new Map<string, { s: number; m: number; n: number }>();
  for (const a of answers.data ?? []) {
    const lid = (a.questions as unknown as { lecture_id: string } | null)?.lecture_id;
    if (!lid) continue;
    const v = byLecture.get(lid) ?? { s: 0, m: 0, n: 0 };
    v.s += Number(a.score); v.m += Number(a.max_score); v.n++;
    byLecture.set(lid, v);
  }
  const hardest = [...byLecture.entries()].filter(([, v]) => v.n >= 10 && v.m > 0).map(([id, v]) => ({ id, pct: Math.round((v.s / v.m) * 100), n: v.n })).sort((a, b) => a.pct - b.pct).slice(0, 8);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Students" value={students.count ?? 0} sub={`${suspended.count ?? 0} suspended`} icon={Users} />
        <StatTile label="Active this week" value={activeWeek} sub="studied in the last 7 days" icon={Activity} />
        <StatTile label="Exams submitted" value={att.length} sub={avg !== null ? `average ${avg}%` : "no submissions yet"} icon={ClipboardCheck} />
        <StatTile label="Question bank" value={qs.length} sub={`${qs.filter((q) => q.published).length} published · ${qs.filter((q) => q.source === "ai").length} AI · ${qs.filter((q) => q.source !== "ai").length} curated/admin`} icon={FileQuestion} />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Exam results by course" description="Aggregated across all students — no individual data shown">
          <ul className="space-y-3">
            {perCourse.map((c) => (
              <li key={c.id} className="grid grid-cols-[90px_1fr_80px] items-center gap-3 text-sm">
                <span className="font-medium">{c.code}</span>
                <Meter value={c.avg ?? 0} color={courseVar(c.id)} />
                <span className="text-end tabular-nums text-muted-foreground">{c.avg !== null ? `${c.avg}% · ${c.n}` : "—"}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">Course-scoped exams only. Number after the average = submitted attempts.</p>
        </Panel>
        <Panel title="Lectures students find hardest" description="Lowest average score, lectures with 10+ graded answers">
          {hardest.length ? (
            <ul className="space-y-2 text-sm">
              {hardest.map((h) => <li key={h.id} className="flex items-center justify-between gap-3"><span className="truncate">{lectureLabel.get(h.id)}</span><Chip tone={h.pct < 50 ? "danger" : h.pct < 70 ? "warning" : "success"}>{h.pct}% · {h.n}</Chip></li>)}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Not enough graded answers yet.</p>}
        </Panel>
      </div>
    </div>
  );
}

async function Students({ q, me }: { q?: string; me: string }) {
  const db = createAdminClient();
  const [{ data: profiles }, auth, { data: attempts }] = await Promise.all([
    db.from("profiles").select("id, full_name, role, status, created_at").order("created_at", { ascending: false }).limit(1000),
    db.auth.admin.listUsers({ perPage: 1000 }),
    db.from("exam_attempts").select("user_id").eq("status", "submitted").limit(20000),
  ]);
  const authById = new Map((auth.data?.users ?? []).map((u) => [u.id, u]));
  const counts = new Map<string, number>();
  for (const a of attempts ?? []) counts.set(a.user_id, (counts.get(a.user_id) ?? 0) + 1);
  const needle = q?.trim().toLowerCase();
  const rows = (profiles ?? []).filter((p) => !needle || p.full_name.toLowerCase().includes(needle) || authById.get(p.id)?.email?.toLowerCase().includes(needle));
  return (
    <Panel title={`Accounts (${rows.length})`} action={
      <form className="flex gap-2"><input type="hidden" name="tab" value="students" /><input name="q" defaultValue={q} placeholder="Search name or email" className="h-9 rounded-lg border bg-card px-3 text-sm" maxLength={100} /><button className={btn("outline", "sm")}>Search</button></form>
    }>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-xs text-muted-foreground"><tr className="border-b"><th className="py-2 text-start font-medium">Name</th><th className="py-2 text-start font-medium">Email</th><th className="py-2 text-start font-medium">Joined</th><th className="py-2 text-start font-medium">Verified</th><th className="py-2 text-end font-medium">Exams</th><th className="py-2 text-end font-medium">Status</th><th className="py-2 text-end font-medium" /></tr></thead>
          <tbody>
            {rows.map((p) => {
              const a = authById.get(p.id);
              return (
                <tr key={p.id} className="border-b last:border-0">
                  <td className="py-2.5 font-medium">{p.full_name} {p.role === "admin" && <Chip tone="primary">admin</Chip>}</td>
                  <td className="py-2.5 text-muted-foreground">{a?.email}</td>
                  <td className="py-2.5 text-muted-foreground">{new Date(p.created_at).toLocaleDateString("en-GB")}</td>
                  <td className="py-2.5">{a?.email_confirmed_at ? <Chip tone="success">Yes</Chip> : <Chip tone="warning">Pending</Chip>}</td>
                  <td className="py-2.5 text-end tabular-nums">{counts.get(p.id) ?? 0}</td>
                  <td className="py-2.5 text-end"><Chip tone={p.status === "active" ? "success" : "danger"}>{p.status}</Chip></td>
                  <td className="py-2.5 text-end">
                    {p.role !== "admin" && p.id !== me && (
                      <form action={setUserStatusAction}>
                        <input type="hidden" name="userId" value={p.id} />
                        <input type="hidden" name="status" value={p.status === "active" ? "suspended" : "active"} />
                        <button className={btn(p.status === "active" ? "danger" : "outline", "sm")}>{p.status === "active" ? "Suspend" : "Reactivate"}</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

async function Questions({ sp, courses, lectures, lectureLabel }: { sp: Record<string, string | undefined>; courses: Course[]; lectures: { id: string; course_id: string }[]; lectureLabel: Map<string, string> }) {
  const db = createAdminClient();
  const page = Math.max(1, Number(sp.page) || 1);
  let query = db.from("questions").select("id, lecture_id, type, difficulty, topic, prompt, explanation, source, published", { count: "exact" });
  if (sp.course && /^[a-z0-9-]+$/.test(sp.course)) query = query.eq("course_id", sp.course);
  if (sp.lecture && /^[a-z0-9]+-l\d+$/.test(sp.lecture)) query = query.eq("lecture_id", sp.lecture);
  if (sp.status === "published") query = query.eq("published", true);
  if (sp.status === "hidden") query = query.eq("published", false);
  if (sp.type && /^(mcq|tf|short|essay|image)$/.test(sp.type)) query = query.eq("type", sp.type);
  const { data: qs, count } = await query.order("created_at", { ascending: false }).range((page - 1) * 40, page * 40 - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / 40));
  const qsOf = (p: number) => `/admin?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as Record<string, string>, tab: "questions", page: String(p) })}`;
  const sel = "h-9 rounded-lg border bg-card px-2 text-sm";
  return (
    <div className="space-y-5">
      <details className="surface p-5">
        <summary className="cursor-pointer font-semibold">Add a question manually</summary>
        <p className="mb-4 mt-1 text-xs text-muted-foreground">Write questions only from lecture content. Essay and image-based questions come from the content pipeline.</p>
        <CreateQuestionForm lectures={lectures.map((l) => ({ id: l.id, label: lectureLabel.get(l.id)! }))} />
      </details>
      <Panel title={`Question bank (${count ?? 0})`} action={
        <form className="flex flex-wrap gap-2">
          <input type="hidden" name="tab" value="questions" />
          <select name="course" defaultValue={sp.course ?? ""} className={sel}><option value="">All courses</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
          <select name="type" defaultValue={sp.type ?? ""} className={sel}><option value="">All types</option>{["mcq", "tf", "short", "essay", "image"].map((t) => <option key={t}>{t}</option>)}</select>
          <select name="status" defaultValue={sp.status ?? ""} className={sel}><option value="">Any status</option><option value="published">Published</option><option value="hidden">Hidden</option></select>
          <button className={btn("outline", "sm")}>Filter</button>
        </form>
      }>
        {qs?.length ? (
          <ul className="divide-y">
            {qs.map((q) => (
              <li key={q.id} className="py-3">
                <details>
                  <summary className="flex cursor-pointer list-none items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium">{q.prompt}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5"><Chip>{q.type}</Chip><Chip>{q.difficulty}</Chip><Chip>{q.source}</Chip><span className="text-xs text-muted-foreground">{lectureLabel.get(q.lecture_id)} · {q.topic}</span></div>
                    </div>
                    <Chip tone={q.published ? "success" : "warning"}>{q.published ? "Published" : "Hidden"}</Chip>
                  </summary>
                  <EditQuestionForm q={{ id: q.id, prompt: q.prompt, explanation: q.explanation ?? "", topic: q.topic, difficulty: q.difficulty }} />
                  <div className="mt-3 flex gap-2">
                    <form action={setQuestionPublishedAction}><input type="hidden" name="questionId" value={q.id} /><input type="hidden" name="published" value={String(!q.published)} /><button className={btn("outline", "sm")}>{q.published ? "Unpublish" : "Publish"}</button></form>
                    <form action={deleteQuestionAction}><input type="hidden" name="questionId" value={q.id} /><button className={btn("danger", "sm")}>Delete</button></form>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No questions match. Run the content pipeline (<code>npm run content:generate</code>) or add questions above.</p>}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            {page > 1 ? <Link href={qsOf(page - 1)} className={btn("outline", "sm")}>Previous</Link> : <span />}
            <span className="text-muted-foreground">Page {page} of {pages}</span>
            {page < pages ? <Link href={qsOf(page + 1)} className={btn("outline", "sm")}>Next</Link> : <span />}
          </div>
        )}
      </Panel>
    </div>
  );
}

async function Exams({ courses, lectures }: { courses: Course[]; lectures: { id: string; courseId: string; label: string }[] }) {
  const { data: exams } = await createAdminClient().from("published_exams").select("id, title, description, config, published, created_at").order("created_at", { ascending: false });
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1fr]">
      <Panel title="Publish an official exam" description="Each student gets their own randomly drawn questions matching these settings.">
        <PublishExamForm courses={courses} lectures={lectures} />
      </Panel>
      <Panel title="Published exams">
        {exams?.length ? (
          <ul className="divide-y">
            {exams.map((e) => {
              const c = e.config as { mode: string; count: number; durationMinutes: number | null; types: string[] };
              return (
                <li key={e.id} className="flex items-start justify-between gap-3 py-3">
                  <div><p className="font-medium">{e.title}</p><p className="text-xs text-muted-foreground">{c.mode} · {c.count} questions · {c.durationMinutes ? `${c.durationMinutes} min` : "untimed"} · {c.types.join(", ")}</p></div>
                  <form action={setExamPublishedAction}><input type="hidden" name="examId" value={e.id} /><input type="hidden" name="published" value={String(!e.published)} /><button className={btn(e.published ? "outline" : "primary", "sm")}>{e.published ? "Unpublish" : "Publish"}</button></form>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No exams published yet.</p>}
      </Panel>
    </div>
  );
}

function Content({ courses, lectures }: { courses: Course[]; lectures: { id: string; course_id: string; number: number; title: string; published: boolean }[] }) {
  const Toggle = ({ kind, id, published }: { kind: string; id: string; published: boolean }) => (
    <form action={setContentPublishedAction}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><input type="hidden" name="published" value={String(!published)} /><button className={btn(published ? "outline" : "primary", "sm")}>{published ? "Unpublish" : "Publish"}</button></form>
  );
  return (
    <div className="space-y-5">
      {courses.map((c) => (
        <Panel key={c.id} title={<span className="flex items-center gap-2"><BookOpen className="size-4" style={{ color: courseVar(c.id) }} />{c.code} · {c.title} {!c.published && <Chip tone="warning">hidden</Chip>}</span>} action={<Toggle kind="course" id={c.id} published={c.published} />}>
          <ul className="divide-y">
            {lectures.filter((l) => l.course_id === c.id).map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>L{l.number} · {l.title} {!l.published && <Chip tone="warning">hidden</Chip>}</span>
                <Toggle kind="lecture" id={l.id} published={l.published} />
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}

async function Audit() {
  const db = createAdminClient();
  const { data: logs } = await db.from("admin_audit_log").select("id, actor_id, action, target, details, created_at").order("created_at", { ascending: false }).limit(150);
  const actorIds = [...new Set((logs ?? []).map((l) => l.actor_id).filter(Boolean))];
  const { data: actors } = actorIds.length ? await db.from("profiles").select("id, full_name").in("id", actorIds) : { data: [] };
  const name = new Map((actors ?? []).map((a) => [a.id, a.full_name]));
  return (
    <Panel title={<span className="flex items-center gap-2"><ShieldAlert className="size-4 text-primary" />Sensitive actions</span>} description="Append-only record of administrator actions">
      {logs?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-xs text-muted-foreground"><tr className="border-b"><th className="py-2 text-start font-medium">When</th><th className="py-2 text-start font-medium">Admin</th><th className="py-2 text-start font-medium">Action</th><th className="py-2 text-start font-medium">Target</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="py-2 text-muted-foreground">{new Date(l.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="py-2">{name.get(l.actor_id) ?? "—"}</td>
                  <td className="py-2"><code className="rounded bg-muted px-1.5 py-0.5 text-xs">{l.action}</code></td>
                  <td className="max-w-[260px] truncate py-2 font-mono text-xs text-muted-foreground">{l.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="text-sm text-muted-foreground">No admin actions recorded yet.</p>}
    </Panel>
  );
}
