"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, Loader2, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { stripMarkdown } from "@/lib/sentences";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/provider";

export type VoiceOption = { id: string; label: string; lang: "en" | "ar" };
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/**
 * Device voices vary enormously in quality. Rank the natural/neural ones that some
 * browsers and systems ship (e.g. "Microsoft Hamed Online (Natural)", "Google العربية",
 * macOS "Majed (Enhanced)") above the old formant voices so the default sounds human.
 */
const NATURAL = /natural|neural|online|premium|enhanced|siri|google/i;
const voiceScore = (v: SpeechSynthesisVoice) =>
  (NATURAL.test(v.name) ? 10 : 0) + (/natural|neural/i.test(v.name) ? 5 : 0) + (/premium|enhanced/i.test(v.name) ? 3 : 0) + (v.localService ? 0 : 1);
const isNaturalDevice = (v?: SpeechSynthesisVoice) => !!v && NATURAL.test(v.name);

/**
 * Sentence-by-sentence narration. With a neural provider configured, each
 * sentence is synthesized server-side (cached) so highlighting is exact.
 * Without one, it falls back to the device's built-in voice — clearly labelled.
 */
export function AudioPlayer({
  slideId, lang, sentences, sectionStarts, voices, defaultVoice, onSentence, seek,
}: {
  seek?: { i: number; n: number } | null;
  slideId: string;
  lang: "en" | "ar";
  sentences: string[];
  sectionStarts: number[];
  voices: VoiceOption[];
  defaultVoice?: string | null;
  onSentence: (i: number | null) => void;
}) {
  const t = useT();
  const neural = voices.length > 0;
  const langVoices = useMemo(() => voices.filter((v) => v.lang === lang), [voices, lang]);
  const [voice, setVoice] = useState<string>("");
  const [deviceVoices, setDeviceVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speed, setSpeed] = useState(1);
  const [index, setIndex] = useState(0);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0); // invalidates in-flight playback when the user jumps/stops
  const cache = useRef(new Map<string, string>());

  const effectiveVoice = voice || (neural ? (langVoices.find((v) => v.id === defaultVoice) ?? langVoices[0])?.id ?? "" : "");
  // Without a neural provider, default to the most natural voice the device offers.
  const deviceVoice = deviceVoices.find((v) => v.name === voice) ?? deviceVoices[0];

  // Device voices (fallback only).
  useEffect(() => {
    if (neural || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () =>
      setDeviceVoices(
        window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang)).sort((a, b) => voiceScore(b) - voiceScore(a)),
      );
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, [neural, lang]);

  const stop = useCallback(() => {
    run.current++;
    audio.current?.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setState("idle");
    onSentence(null);
  }, [onSentence]);

  // Reset when the slide or language changes: state during render, audio in an effect.
  const [resetKey, setResetKey] = useState(`${slideId}|${lang}`);
  if (resetKey !== `${slideId}|${lang}`) {
    setResetKey(`${slideId}|${lang}`);
    setIndex(0);
    setError(null);
    setState("idle");
  }
  useEffect(() => {
    run.current++;
    audio.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, [slideId, lang]);
  useEffect(() => () => stop(), [stop]);

  const urlFor = useCallback(async (i: number) => {
    const key = `${slideId}|${lang}|${effectiveVoice}|${i}`;
    const hit = cache.current.get(key);
    if (hit) return hit;
    const res = await fetch(`/api/tts?slide=${slideId}&lang=${lang}&i=${i}&voice=${encodeURIComponent(effectiveVoice)}`);
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Audio unavailable");
    const url = URL.createObjectURL(await res.blob());
    cache.current.set(key, url);
    return url;
  }, [slideId, lang, effectiveVoice]);

  const playFrom = useCallback(async (start: number) => {
    const token = ++run.current;
    setError(null);
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    for (let i = start; i < sentences.length; i++) {
      if (token !== run.current) return;
      setIndex(i);
      onSentence(i);
      try {
        if (neural) {
          setState("loading");
          const url = await urlFor(i);
          if (token !== run.current) return;
          if (i + 1 < sentences.length) void urlFor(i + 1).catch(() => {}); // prefetch
          const el = (audio.current ??= new Audio());
          el.src = url;
          el.playbackRate = speed;
          setState("playing");
          await new Promise<void>((resolve, reject) => {
            el.onended = () => resolve();
            el.onerror = () => reject(new Error("Playback failed"));
            el.play().catch(reject);
          });
        } else {
          if (!("speechSynthesis" in window)) throw new Error(t("Your browser doesn't support speech."));
          setState("playing");
          await new Promise<void>((resolve) => {
            const u = new SpeechSynthesisUtterance(stripMarkdown(sentences[i]));
            u.lang = deviceVoice?.lang ?? (lang === "ar" ? "ar-SA" : "en-US");
            u.rate = speed;
            if (deviceVoice) u.voice = deviceVoice;
            u.onend = () => resolve();
            u.onerror = () => resolve();
            window.speechSynthesis.speak(u);
          });
        }
      } catch (e) {
        if (token !== run.current) return;
        setError(e instanceof Error ? t(e.message) : t("Audio unavailable"));
        setState("idle");
        return;
      }
    }
    if (token === run.current) {
      setState("idle");
      setIndex(0);
      onSentence(null);
    }
  }, [sentences, neural, urlFor, speed, lang, deviceVoice, onSentence, t]);

  const toggle = () => {
    if (state === "playing") {
      if (neural) audio.current?.pause();
      else window.speechSynthesis.pause();
      setState("paused");
    } else if (state === "paused") {
      if (neural) void audio.current?.play();
      else window.speechSynthesis.resume();
      setState("playing");
    } else void playFrom(index);
  };

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed;
  }, [speed]);

  // Clicking a sentence in the text starts narration from there.
  useEffect(() => {
    // Starting playback drives an external system (audio element / speech engine).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (seek) void playFrom(seek.i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seek?.n]);

  const section = Math.max(0, sectionStarts.findLastIndex((s) => s <= index));
  const jumpSection = (d: number) => {
    const target = sectionStarts[Math.min(sectionStarts.length - 1, Math.max(0, section + d))] ?? 0;
    void playFrom(target);
  };

  if (!sentences.length) return null;
  const progress = ((index + (state === "idle" ? 0 : 1)) / sentences.length) * 100;

  return (
    <div className="rounded-2xl border bg-gradient-to-br from-accent/70 to-card p-4" data-audio-playing={state === "playing"}>
      <div className="flex items-center gap-3">
        <button onClick={() => jumpSection(-1)} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("Previous section")}><SkipBack className="rtl-flip size-4" /></button>
        <button onClick={toggle} className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_20px_-8px_var(--primary)] transition hover:scale-105" aria-label={state === "playing" ? t("Pause") : state === "paused" ? t("Resume") : t("Play")}>
          {state === "loading" ? <Loader2 className="size-5 animate-spin" /> : state === "playing" ? <Pause className="size-5" /> : <Play className="rtl-flip ms-0.5 size-5" />}
        </button>
        <button onClick={() => jumpSection(1)} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("Next section")}><SkipForward className="rtl-flip size-4" /></button>
        <button onClick={() => void playFrom(0)} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("Replay from start")}><RotateCcw className="size-4" /></button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium">
              <AudioLines className={cn("size-3.5 text-primary", state === "playing" && "animate-pulse")} />
              {t("Section {a}/{b} · sentence {c}/{d}", { a: section + 1, b: sectionStarts.length, c: index + 1, d: sentences.length })}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="flex rounded-lg border bg-background p-0.5" role="group" aria-label={t("Playback speed")}>
          {SPEEDS.map((s) => (
            <button key={s} onClick={() => setSpeed(s)} className={cn("rounded-md px-2 py-1 font-medium tabular-nums", speed === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{s}x</button>
          ))}
        </div>
        <label className="flex items-center gap-1.5">
          <Volume2 className="size-3.5 text-muted-foreground" />
          <span className="sr-only">{t("Voice")}</span>
          <select
            value={neural ? effectiveVoice : (deviceVoice?.name ?? "")}
            onChange={(e) => { stop(); setVoice(e.target.value); }}
            className="h-8 max-w-52 rounded-lg border bg-background px-2 outline-none"
          >
            {neural
              ? langVoices.map((v) => <option key={v.id + v.label} value={v.id}>{v.label}</option>)
              : deviceVoices.length
                ? deviceVoices.map((v) => <option key={v.name} value={v.name}>{v.name}{isNaturalDevice(v) ? " ★" : ""}</option>)
                : [<option key="" value="">{t("Device default")}</option>]}
          </select>
        </label>
        {neural ? (
          <span className="rounded-md bg-success/12 px-2 py-1 text-success">{t("Neural voice")}</span>
        ) : isNaturalDevice(deviceVoice) ? (
          <span className="rounded-md bg-accent px-2 py-1 text-accent-foreground" title={t("Ask your administrator to configure a neural TTS provider (Azure Speech or ElevenLabs) for studio-quality narration.")}>
            {t("Natural voice from your device")}
          </span>
        ) : (
          <span className="rounded-md bg-warning/12 px-2 py-1 text-warning" title={t("Ask your administrator to configure a neural TTS provider (Azure Speech or ElevenLabs) for studio-quality narration.")}>
            {lang === "ar" && !deviceVoices.length ? t("No Arabic voice on this device — neural voice not configured") : t("Basic device voice — may sound robotic")}
          </span>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}
    </div>
  );
}
