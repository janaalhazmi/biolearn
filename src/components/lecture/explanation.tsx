"use client";

import { Fragment } from "react";
import type { Section } from "@/lib/sentences";
import { cn } from "@/lib/utils";

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}

/** Renders explanation sections with per-sentence spans for audio highlighting. */
export function Explanation({ sections, active, onSeek, lang }: { sections: Section[]; active: number | null; onSeek?: (i: number) => void; lang: "en" | "ar" }) {
  return (
    <div className={cn("prose-study", lang === "ar" && "font-arabic text-[16px] leading-8")} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      {sections.map((sec, si) => {
        const isBullet = /^\s*[-•]\s/.test(sec.sentences[0] ?? "");
        const body = sec.sentences.map((s, j) => {
          const idx = sec.start + j;
          const clean = j === 0 && isBullet ? s.replace(/^\s*[-•]\s+/, "") : s;
          return (
            <span
              key={idx}
              data-sentence={idx}
              onClick={() => onSeek?.(idx)}
              className={cn("cursor-pointer rounded px-0.5 transition-colors hover:bg-muted", active === idx && "sentence-active")}
            >
              {inline(clean)}{" "}
            </span>
          );
        });
        return isBullet ? (
          <ul key={si}><li>{body}</li></ul>
        ) : (
          <p key={si}>{body}</p>
        );
      })}
    </div>
  );
}
