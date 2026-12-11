"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Layers, RotateCw, Shuffle, X } from "lucide-react";
import { btn, EmptyState } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/provider";

type Card = { id: string; front: string; back: string; backLang: "en" | "ar"; slide: number | null; kind: "card" | "term" };

export function FlashcardDeck({ cards, lectureId }: { cards: Card[]; lectureId: string }) {
  const t = useT();
  const [filter, setFilter] = useState<"all" | "card" | "term">("all");
  const [order, setOrder] = useState<string[]>(() => cards.map((c) => c.id));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [review, setReview] = useState<Set<string>>(new Set());

  const deck = useMemo(() => order.map((id) => cards.find((c) => c.id === id)!).filter((c) => c && (filter === "all" || c.kind === filter)), [order, cards, filter]);
  if (!cards.length) {
    return <EmptyState icon={Layers} title={t("No flashcards yet")} text={t("Flashcards and key terms are created when this lecture's explanations are generated.")} action={<Link href={`/lectures/${lectureId}`} className={btn("outline")}>{t("Study the lecture")}</Link>} />;
  }
  const card = deck[Math.min(i, deck.length - 1)];
  const move = (d: number) => { setFlipped(false); setI((x) => (x + d + deck.length) % deck.length); };
  const grade = (ok: boolean) => {
    if (!card) return;
    setKnown((k) => { const n = new Set(k); if (ok) n.add(card.id); else n.delete(card.id); return n; });
    setReview((r) => { const n = new Set(r); if (!ok) n.add(card.id); else n.delete(card.id); return n; });
    move(1);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl border bg-card p-1 text-sm">
          {(["all", "card", "term"] as const).map((f) => (
            <button key={f} onClick={() => { setFilter(f); setI(0); setFlipped(false); }} className={cn("rounded-lg px-3 py-1.5 font-medium", filter === f ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
              {f === "all" ? t("All") : f === "card" ? t("Concepts") : t("Terminology")}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="text-success">{t("{n} known", { n: known.size })}</span>·<span className="text-warning">{t("{n} to review", { n: review.size })}</span>
          <button onClick={() => { setOrder((o) => [...o].sort(() => Math.random() - 0.5)); setI(0); setFlipped(false); }} className={btn("outline", "sm")}><Shuffle className="size-3.5" />{t("Shuffle")}</button>
        </div>
      </div>
      {card && (
        <>
          <button
            onClick={() => setFlipped((f) => !f)}
            className="group relative block h-80 w-full [perspective:1600px]"
            aria-label={flipped ? t("Show question") : t("Reveal answer")}
          >
            <div className={cn("relative h-full w-full transition-transform duration-500 [transform-style:preserve-3d]", flipped && "[transform:rotateY(180deg)]")}>
              <div className="surface absolute inset-0 flex flex-col items-center justify-center p-8 text-center [backface-visibility:hidden]">
                <span className="absolute start-5 top-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">{card.kind === "term" ? t("Term") : t("Question")}</span>
                <p lang="en" dir="ltr" className="font-display text-2xl leading-snug font-semibold">{card.front}</p>
                <span className="absolute bottom-5 flex items-center gap-1.5 text-xs text-muted-foreground"><RotateCw className="size-3.5" />{t("Tap to flip")}</span>
              </div>
              <div className="surface absolute inset-0 flex flex-col items-center justify-center bg-accent p-8 text-center [backface-visibility:hidden] [transform:rotateY(180deg)]">
                <span className="absolute start-5 top-5 text-xs font-medium uppercase tracking-wider text-accent-foreground/70">{t("Answer")}{card.slide ? t(" · slide {n}", { n: card.slide }) : ""}</span>
                <p lang={card.backLang} dir={card.backLang === "ar" ? "rtl" : "ltr"} className="text-lg leading-relaxed">{card.back}</p>
              </div>
            </div>
          </button>
          <div className="mt-5 flex items-center justify-between">
            <button onClick={() => move(-1)} className={btn("ghost")} aria-label={t("Previous")}><ArrowLeft className="rtl-flip size-4" /></button>
            <div className="flex gap-2">
              <button onClick={() => grade(false)} className={cn(btn("outline"), "text-warning")}><X className="size-4" />{t("Still learning")}</button>
              <button onClick={() => grade(true)} className={cn(btn("outline"), "text-success")}><Check className="size-4" />{t("I know it")}</button>
            </div>
            <button onClick={() => move(1)} className={btn("ghost")} aria-label={t("Next")}><ArrowRight className="rtl-flip size-4" /></button>
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground tabular-nums">{Math.min(i, deck.length - 1) + 1} / {deck.length}</p>
        </>
      )}
    </div>
  );
}
