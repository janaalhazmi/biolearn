"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft, ArrowRight, Bookmark, Bot, BookmarkCheck, CheckCircle2, ChevronLeft, Circle, ClipboardCheck, FileText, Languages,
  Layers3, ListChecks, Loader2, Maximize2, Sparkles, Tags,
} from "lucide-react";
import type { SlideRow } from "@/lib/data/content";
import { toSections } from "@/lib/sentences";
import { requestExplanation, setSlideComplete, toggleBookmark } from "@/app/actions/study";
import { AudioPlayer, type VoiceOption } from "./audio-player";
import { Explanation } from "./explanation";
import { QuickCheck } from "./quick-check";
import { ImageLightbox } from "./image-lightbox";
import { Chip, btn } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/provider";

type Props = {
  lecture: { id: string; number: number; title: string; course_id: string; courseCode: string; summary: string | null; objectives: string[] };
  slides: SlideRow[];
  imageUrls: Record<string, string>;
  completed: string[];
  bookmarks: string[];
  voices: VoiceOption[];
  defaultVoice: string | null;
  defaultLang: "en" | "ar";
  aiEnabled: boolean;
  nextLecture: { id: string; title: string } | null;
};

const TABS = [
  { id: "explain", label: "Explanation", icon: Sparkles },
  { id: "terms", label: "Key terms", icon: Tags },
  { id: "check", label: "Quick check", icon: ListChecks },
  { id: "source", label: "Slide text", icon: FileText },
] as const;

export function LectureStudio(p: Props) {
  const router = useRouter();
  const search = useSearchParams();
  const t = useT();
  const initial = Math.min(p.slides.length, Math.max(1, Number(search.get("s")) || firstIncomplete(p.slides, p.completed))) - 1;
  const [idx, setIdx] = useState(initial);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("explain");
  const [lang, setLang] = useState<"en" | "ar">(p.defaultLang);
  const [done, setDone] = useState(() => new Set(p.completed));
  const [marks, setMarks] = useState(() => new Set(p.bookmarks));
  const [active, setActive] = useState<number | null>(null);
  const [seek, setSeek] = useState<{ i: number; n: number } | null>(null);
  const [zoom, setZoom] = useState(false);
  const [outline, setOutline] = useState(false);
  const [generating, startGen] = useTransition();

  const slide = p.slides[idx];
  const text = (lang === "ar" ? slide.explanation_ar : slide.explanation_en) ?? "";
  const sections = useMemo(() => toSections(text), [text]);
  const sentences = useMemo(() => sections.flatMap((s) => s.sentences), [sections]);
  const examPoints = (lang === "ar" && slide.exam_points_ar?.length ? slide.exam_points_ar : slide.exam_points) ?? [];
  const required = p.slides.filter((s) => !s.not_required);
  const doneCount = required.filter((s) => done.has(s.id)).length;

  const go = useCallback((i: number) => {
    const n = Math.max(0, Math.min(p.slides.length - 1, i));
    setIdx(n);
    setActive(null);
    window.history.replaceState(null, "", `?s=${n + 1}`);
    document.getElementById("studio-top")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [p.slides.length]);

  const markComplete = useCallback(async (id: string, on: boolean) => {
    setDone((d) => { const n = new Set(d); if (on) n.add(id); else n.delete(id); return n; });
    const r = await setSlideComplete(id, on);
    if (r.error) toast.error(r.error);
  }, []);

  const next = () => {
    if (!done.has(slide.id)) void markComplete(slide.id, true);
    if (idx < p.slides.length - 1) go(idx + 1);
    else toast.success(t("Lecture complete! Test yourself to lock it in."), { action: { label: t("Take quiz"), onClick: () => router.push(`/exams/new?lecture=${p.lecture.id}`) } });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      const rtl = document.documentElement.dir === "rtl";
      if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) next();
      if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) go(idx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onSentence = useCallback((i: number | null) => {
    setActive(i);
    if (i !== null) document.querySelector(`[data-sentence="${i}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);

  const imageUrl = p.imageUrls[slide.image_path];

  return (
    <div id="studio-top" className="scroll-mt-24">
      {/* Header */}
      <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <Link href={`/courses/${p.lecture.course_id}`} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary"><ChevronLeft className="rtl-flip size-3.5" />{p.lecture.courseCode}</Link>
          <h1 lang="en" dir="ltr" className="font-display mt-1 truncate text-start text-2xl font-semibold md:text-3xl">L{p.lecture.number} · {p.lecture.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setOutline((o) => !o)} className={btn("outline", "sm")}><Layers3 className="size-3.5" />{t("All slides")}</button>
          <Link href={`/lectures/${p.lecture.id}/flashcards`} className={btn("outline", "sm")}>{t("Flashcards")}</Link>
          <Link href={`/assistant?lecture=${p.lecture.id}&slide=${slide.id}`} className={btn("outline", "sm")}><Bot className="size-3.5" />{t("Ask")}</Link>
          <Link href={`/exams/new?lecture=${p.lecture.id}`} className={btn("primary", "sm")}><ClipboardCheck className="size-3.5" />{t("Quiz this lecture")}</Link>
        </div>
      </div>

      {/* Progress */}
      <div className="mb-5 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${(doneCount / Math.max(1, required.length)) * 100}%` }} />
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">{t("{done}/{total} studied", { done: doneCount, total: required.length })}</span>
      </div>

      {outline && (
        <div className="surface mb-5 max-h-80 animate-fade-up overflow-y-auto p-3">
          <ol className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {p.slides.map((s, i) => (
              <li key={s.id}>
                <button onClick={() => { go(i); setOutline(false); }} className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-muted", i === idx && "bg-accent text-accent-foreground")}>
                  {done.has(s.id) ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <Circle className="size-4 shrink-0 text-muted-foreground/50" />}
                  <span className="text-xs text-muted-foreground tabular-nums">{s.position}</span>
                  <span lang="en" className="truncate">{s.title ?? `Slide ${s.position}`}</span>
                  {s.not_required && <Chip className="ms-auto">{t("not req.")}</Chip>}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* Slide */}
        <div className="space-y-3 xl:sticky xl:top-6 xl:self-start">
          <div className="surface group relative overflow-hidden bg-white p-0">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={slide.id} src={imageUrl} alt={`Slide ${slide.position}: ${slide.title ?? ""}`} className="aspect-[4/3] w-full animate-fade-up object-contain" />
            ) : (
              <div className="grid aspect-[4/3] place-items-center text-sm text-muted-foreground">{t("Slide image unavailable")}</div>
            )}
            <button onClick={() => setZoom(true)} className="absolute end-3 top-3 grid size-9 place-items-center rounded-lg bg-black/55 text-white opacity-0 backdrop-blur transition group-hover:opacity-100 focus:opacity-100" aria-label={t("Zoom slide")}><Maximize2 className="size-4" /></button>
            {slide.not_required && <span className="absolute start-3 top-3 rounded-md bg-black/65 px-2 py-1 text-xs font-medium text-white">{t("Marked “not required” by instructor")}</span>}
          </div>
          {zoom && imageUrl && <ImageLightbox src={imageUrl} alt={slide.title ?? "Slide"} onClose={() => setZoom(false)} />}
          <div className="flex items-center justify-between gap-2">
            <button onClick={() => go(idx - 1)} disabled={idx === 0} className={btn("outline")}><ArrowLeft className="rtl-flip size-4" />{t("Previous")}</button>
            <span className="text-sm text-muted-foreground tabular-nums">{t("Slide {n} / {total}", { n: idx + 1, total: p.slides.length })} <span className="hidden sm:inline">· {t("p.")}{slide.page_number}</span></span>
            <button onClick={next} className={btn("primary")}>{idx === p.slides.length - 1 ? t("Finish") : t("Next")}<ArrowRight className="rtl-flip size-4" /></button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => markComplete(slide.id, !done.has(slide.id))} className={cn(btn("outline", "sm"), done.has(slide.id) && "border-success/50 text-success")}>
              {done.has(slide.id) ? <CheckCircle2 className="size-3.5" /> : <Circle className="size-3.5" />}{done.has(slide.id) ? t("Completed") : t("Mark as completed")}
            </button>
            <button
              onClick={async () => {
                const on = !marks.has(slide.id);
                setMarks((m) => { const n = new Set(m); if (on) n.add(slide.id); else n.delete(slide.id); return n; });
                await toggleBookmark(slide.id, on);
                toast.success(on ? t("Bookmarked") : t("Bookmark removed"));
              }}
              className={btn("outline", "sm")}
            >
              {marks.has(slide.id) ? <BookmarkCheck className="size-3.5 text-primary" /> : <Bookmark className="size-3.5" />}{marks.has(slide.id) ? t("Bookmarked") : t("Bookmark")}
            </button>
          </div>
        </div>

        {/* Learning panel */}
        <div className="surface min-w-0 p-0">
          <div className="flex items-center gap-1 overflow-x-auto border-b p-2">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setTab(id)} className={cn("flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition", tab === id ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground")}>
                <Icon className="size-4" />{t(label)}
              </button>
            ))}
            <div className="ms-auto flex shrink-0 items-center gap-0.5 rounded-lg border p-0.5 text-xs font-medium" role="group" aria-label={t("Switch explanation language")}>
              <Languages className="mx-1 size-3.5 text-muted-foreground" />
              {(["en", "ar"] as const).map((l) => (
                <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} lang={l} className={cn("rounded-md px-2 py-1", lang === l ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                  {l === "en" ? "EN" : "عربي"}
                </button>
              ))}
            </div>
          </div>
          <div className="p-5 md:p-6">
            <h2 lang="en" dir="ltr" className="mb-4 text-start text-lg font-semibold">{slide.title ?? `Slide ${slide.position}`}</h2>
            {tab === "explain" && (
              text ? (
                <div className="space-y-5">
                  <AudioPlayer slideId={slide.id} lang={lang} sentences={sentences} sectionStarts={sections.map((s) => s.start)} voices={p.voices} defaultVoice={p.defaultVoice} onSentence={onSentence} seek={seek} />
                  <Explanation sections={sections} active={active} lang={lang} onSeek={(i) => setSeek({ i, n: Date.now() })} />
                  {examPoints.length > 0 && (
                    <div className="rounded-2xl border border-warning/30 bg-warning/6 p-4" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
                      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-warning"><Sparkles className="size-4" />{lang === "ar" ? "محور الاختبار" : "Exam focus"}</p>
                      <ul className="list-disc space-y-1 ps-5 text-sm">{examPoints.map((e, i) => <li key={i}>{e}</li>)}</ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-dashed p-5 text-sm">
                    <p className="font-medium">{slide.explanation_en && lang === "ar" ? t("The Arabic explanation for this slide hasn't been generated yet.") : t("This slide's explanation hasn't been generated yet.")}</p>
                    <p className="mt-1 text-muted-foreground">
                      {slide.explanation_en && lang === "ar"
                        ? t("Switch the explanation to English to read it now.")
                        : p.aiEnabled ? t("Generate it now — it's created from this slide only and then shared with every student.") : t("Explanations are produced from the slide by BioLearn's AI pipeline once an administrator configures it. Meanwhile, study the slide and its extracted text.")}
                    </p>
                    {p.aiEnabled && !slide.explanation_en && (
                      <button
                        className={cn(btn("primary"), "mt-4")}
                        disabled={generating}
                        onClick={() => startGen(async () => {
                          const r = await requestExplanation(slide.id);
                          if (r.error) toast.error(r.error);
                          else router.refresh();
                        })}
                      >
                        {generating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{t("Generate explanation")}
                      </button>
                    )}
                  </div>
                  <SourceText slide={slide} />
                </div>
              )
            )}
            {tab === "terms" && (
              slide.key_terms?.length ? (
                <dl className="grid gap-3">
                  {slide.key_terms.map((k) => (
                    <div key={k.term} className="rounded-xl border bg-background/50 p-4">
                      <dt lang="en" dir="ltr" className="text-start font-semibold text-primary">{k.term}</dt>
                      {lang === "ar" && k.definition_ar
                        ? <dd lang="ar" dir="rtl" className="mt-1 text-sm leading-7 text-foreground/85">{k.definition_ar}</dd>
                        : <dd lang="en" dir="ltr" className="mt-1 text-start text-sm text-foreground/85">{k.definition}</dd>}
                    </div>
                  ))}
                </dl>
              ) : <p className="text-sm text-muted-foreground">{t("No key terms extracted for this slide yet.")}</p>
            )}
            {tab === "check" && <QuickCheck key={slide.id} slideId={slide.id} examPoints={examPoints} examLang={lang === "ar" && slide.exam_points_ar?.length ? "ar" : "en"} />}
            {tab === "source" && <SourceText slide={slide} />}
          </div>
        </div>
      </div>

      {idx === p.slides.length - 1 && p.nextLecture && (
        <Link href={`/lectures/${p.nextLecture.id}`} className="surface surface-hover mt-6 flex items-center justify-between p-5">
          <span><span className="block text-xs text-muted-foreground">{t("Up next")}</span><span lang="en" className="font-semibold">{p.nextLecture.title}</span></span>
          <ArrowRight className="rtl-flip size-5 text-primary" />
        </Link>
      )}
    </div>
  );
}

function SourceText({ slide }: { slide: SlideRow }) {
  const t = useT();
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">{t("Text extracted from the original slide (page {n})", { n: slide.page_number })}</p>
      <p lang="en" dir="ltr" className="whitespace-pre-line rounded-xl bg-muted/50 p-4 text-start text-sm leading-relaxed text-foreground/80">{slide.raw_text || t("This slide is image-only — use the slide image.")}</p>
    </div>
  );
}

function firstIncomplete(slides: SlideRow[], completed: string[]) {
  const set = new Set(completed);
  const i = slides.findIndex((s) => !set.has(s.id));
  return i === -1 ? 1 : i + 1;
}
