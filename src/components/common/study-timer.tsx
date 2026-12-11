"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { logStudyTime } from "@/app/actions/study";

/** Counts active (visible + recently interacted) seconds and flushes each minute. */
export function StudyTimer() {
  const pathname = usePathname();
  const seconds = useRef(0);
  const lastActive = useRef(0);
  const ctx = useRef<{ lectureId: string | null; activity: "reading" | "exam" | "assistant" | "flashcards" } | null>(null);

  useEffect(() => {
    const m = pathname.match(/^\/lectures\/([a-z0-9]+-l\d+)/);
    ctx.current = m
      ? { lectureId: m[1], activity: pathname.endsWith("/flashcards") ? "flashcards" : "reading" }
      : pathname.startsWith("/exams/") ? { lectureId: null, activity: "exam" }
      : pathname.startsWith("/assistant") ? { lectureId: null, activity: "assistant" }
      : null;
  }, [pathname]);

  useEffect(() => {
    lastActive.current = Date.now();
    const mark = () => (lastActive.current = Date.now());
    const events = ["pointerdown", "keydown", "scroll", "pointermove"] as const;
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const listening = () => document.querySelector("[data-audio-playing='true']") !== null;
    const flush = () => {
      if (ctx.current && seconds.current >= 5) {
        const s = Math.min(600, Math.round(seconds.current));
        seconds.current = 0;
        void logStudyTime({ seconds: s, lectureId: ctx.current.lectureId, activity: listening() ? "listening" : ctx.current.activity });
      }
    };
    const tick = setInterval(() => {
      const active = document.visibilityState === "visible" && (Date.now() - lastActive.current < 120_000 || listening());
      if (active && ctx.current) seconds.current += 1;
    }, 1000);
    const flusher = setInterval(flush, 60_000);
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      clearInterval(tick);
      clearInterval(flusher);
      document.removeEventListener("visibilitychange", onHide);
      events.forEach((e) => window.removeEventListener(e, mark));
    };
  }, []);
  return null;
}
