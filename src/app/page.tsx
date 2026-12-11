import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, AudioLines, Bot, Brain, ClipboardCheck, Gauge, ImageIcon, Lock } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { btn } from "@/components/ui-kit";
import { getSession } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getT } from "@/lib/i18n/server";
import { LanguageToggle } from "@/components/i18n/language-toggle";

const features = [
  { icon: Brain, title: "Slide-by-slide explanations", text: "Every slide explained clearly, with key terms, diagrams decoded and exam points highlighted." },
  { icon: AudioLines, title: "Natural voice narration", text: "Listen in English or Arabic with live sentence highlighting and adjustable speed." },
  { icon: ClipboardCheck, title: "Five question types", text: "MCQ, true/false, short answer, essays with rubrics, and image-based questions from your slides." },
  { icon: Gauge, title: "Readiness you can trust", text: "Coverage, accuracy, difficulty, consistency and repeated mistakes — not just question counts." },
  { icon: Bot, title: "AI study assistant", text: "Ask anything; answers cite the lecture and slide they come from." },
  { icon: ImageIcon, title: "Real lecture visuals", text: "Identify structures, label diagrams and interpret figures from your actual slides." },
];

export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  const { t, dateLocale } = await getT();
  let counts = { courses: 4, lectures: 0, slides: 0 };
  try {
    const db = createAdminClient();
    const [c, l, s] = await Promise.all([
      db.from("courses").select("id", { count: "exact", head: true }),
      db.from("lectures").select("id", { count: "exact", head: true }),
      db.from("slides").select("id", { count: "exact", head: true }),
    ]);
    counts = { courses: c.count ?? 0, lectures: l.count ?? 0, slides: s.count ?? 0 };
  } catch {}

  return (
    <div className="min-h-screen bg-aurora">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
          <Link href="/login" className={btn("ghost")}>{t("Sign in")}</Link>
          <Link href="/signup" className={btn("primary")}>{t("Get started")}</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6">
        <section className="relative py-16 text-center md:py-24">
          <div className="absolute inset-0 -z-10 bg-grid [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border bg-card/80 px-4 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" /> {t("{c} courses · {l} lectures · {s} slides", { c: counts.courses, l: counts.lectures, s: counts.slides.toLocaleString(dateLocale) })}
          </p>
          <h1 className="font-display mx-auto mt-6 max-w-3xl text-5xl leading-[1.05] font-semibold tracking-tight md:text-7xl">
            {t("Study smarter.")} <span className="text-gradient">{t("Walk in ready.")}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            {t("BioLearn turns your university lecture slides into explanations, narration, exam-grade practice and an honest readiness score.")}
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className={btn("primary", "lg")}>{t("Create your free account")} <ArrowRight className="rtl-flip size-4" /></Link>
            <Link href="/login" className={btn("outline", "lg")}>{t("I already have an account")}</Link>
          </div>
        </section>
        <section className="grid grid-cols-1 gap-4 pb-20 md:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="surface surface-hover animate-fade-up p-6" style={{ animationDelay: `${i * 60}ms` }}>
              <span className="grid size-11 place-items-center rounded-xl bg-accent text-primary"><Icon className="size-5" /></span>
              <h3 className="mt-4 font-semibold">{t(title)}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{t(text)}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="border-t py-8 text-center text-xs text-muted-foreground">
        <Lock className="me-1 inline size-3" /> {t("Private by design — your grades and progress are visible only to you.")}
      </footer>
    </div>
  );
}
