"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, Bot, BookOpen, Loader2, Plus, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Markdown } from "./markdown";
import { btn } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { deleteThreadAction } from "@/app/actions/assistant";
import { useLocale, useT } from "@/components/i18n/provider";

type Cite = { label: string; href: string };
type Msg = { role: "user" | "assistant"; content: string; citations: Cite[] };
type Thread = { id: string; title: string };

const SUGGESTIONS = {
  en: [
    "Explain the difference between competitive and non-competitive enzyme inhibition",
    "Quiz me on the structure of prokaryotic cells — one question at a time",
    "Summarise the key exam points of glycolysis",
    "اشرح لي الفرق بين الميتوزيس والميوزيس",
  ],
  ar: [
    "اشرح لي الفرق بين التثبيط التنافسي وغير التنافسي للإنزيمات",
    "اختبرني في تركيب الخلية بدائية النواة — سؤال واحد في كل مرة",
    "لخّص أهم نقاط الاختبار في تحلل الجلوكوز (glycolysis)",
    "Explain the difference between mitosis and meiosis",
  ],
};

export function AssistantChat(p: { enabled: boolean; threadId: string; initial: Msg[]; threads: Thread[]; focus: { lectureId?: string; slideId?: string; label?: string } }) {
  const t = useT();
  const locale = useLocale();
  const [messages, setMessages] = useState<Msg[]>(p.initial);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content: message, citations: [] }, { role: "assistant", content: "", citations: [] }]);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: p.threadId, message, lectureId: p.focus.lectureId, slideId: p.focus.slideId }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Something went wrong." }));
        throw new Error(t(err.error));
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let header = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        if (!header) {
          const nl = buf.indexOf("\n");
          if (nl === -1) continue;
          const { citations } = JSON.parse(buf.slice(0, nl)) as { citations: Cite[] };
          buf = buf.slice(nl + 1);
          header = true;
          setMessages((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, citations } : x)));
        }
        const text = buf;
        setMessages((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, content: text } : x)));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        toast.error((e as Error).message);
        setMessages((m) => m.slice(0, -2));
        setInput(message);
      }
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }

  return (
    <div className="grid grid-cols-1 h-[calc(100dvh-9.5rem)] min-h-[520px] gap-4 lg:grid-cols-[240px_1fr]">
      <aside className="surface hidden flex-col gap-2 overflow-y-auto p-3 lg:flex">
        <Link href="/assistant?new=1" className={cn(btn("primary", "sm"), "justify-center")}><Plus className="size-4" />{t("New chat")}</Link>
        <p className="mt-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t("Recent")}</p>
        {p.threads.map((th) => (
          <div key={th.id} className={cn("group flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm", th.id === p.threadId ? "bg-primary/10 text-primary" : "hover:bg-muted")}>
            <Link href={`/assistant?t=${th.id}`} dir="auto" className="flex-1 truncate">{th.title}</Link>
            <form action={deleteThreadAction}>
              <input type="hidden" name="threadId" value={th.id} />
              <button aria-label={t("Delete chat")} className="rounded p-1 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100"><Trash2 className="size-3.5" /></button>
            </form>
          </div>
        ))}
        {!p.threads.length && <p className="px-1 text-xs text-muted-foreground">{t("No conversations yet.")}</p>}
      </aside>

      <section className="surface flex min-h-0 flex-col overflow-hidden">
        {p.focus.label && (
          <div className="flex items-center gap-2 border-b bg-muted/40 px-4 py-2 text-xs">
            <BookOpen className="size-3.5 text-primary" />{t("Focused on")} <b lang="en">{p.focus.label}</b>
            <Link href="/assistant?new=1" className="ms-auto text-muted-foreground hover:text-foreground">{t("Clear")}</Link>
          </div>
        )}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {!messages.length && (
            <div className="mx-auto flex max-w-xl flex-col items-center pt-8 text-center">
              <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Bot className="size-7" /></div>
              <h2 className="mt-4 font-display text-2xl">{t("Ask anything about your lectures")}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{t("Answers are grounded in your uploaded slides and cite the lecture and slide they come from. Ask in English or Arabic.")}</p>
              {p.enabled ? (
                <div className="mt-6 grid grid-cols-1 w-full gap-2 sm:grid-cols-2">
                  {SUGGESTIONS[locale].map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-xl border p-3 text-start text-sm hover:border-primary/40 hover:bg-muted/50" dir="auto">{s}</button>
                  ))}
                </div>
              ) : (
                <p className="mt-6 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">{t("The study assistant hasn't been switched on for this site yet. Your administrator needs to connect an AI provider.")}</p>
              )}
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={cn("flex gap-3", m.role === "user" && "justify-end")}>
              {m.role === "assistant" && <div className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Bot className="size-4" /></div>}
              <div className={cn("max-w-[85%] rounded-2xl px-4 py-3", m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted/40")}>
                {m.role === "user" ? <p className="whitespace-pre-wrap text-[15px]" dir="auto">{m.content}</p> : m.content ? <Markdown text={m.content} cites={m.citations} /> : <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="border-t p-3">
          <div className="flex items-end gap-2 rounded-2xl border bg-background p-2 focus-within:ring-2 focus-within:ring-ring/40">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
              rows={1}
              maxLength={4000}
              dir="auto"
              disabled={!p.enabled}
              placeholder={p.enabled ? t("Ask about a concept, request a quiz, compare topics…") : t("Assistant unavailable")}
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none field-sizing-content"
            />
            {busy ? (
              <button type="button" onClick={() => abort.current?.abort()} className={btn("outline", "sm")} aria-label={t("Stop")}><Square className="size-3.5" /></button>
            ) : (
              <button type="submit" disabled={!input.trim() || !p.enabled} className={btn("primary", "sm")} aria-label={t("Send")}><ArrowUp className="size-4" /></button>
            )}
          </div>
          <p className="mt-1.5 px-2 text-[11px] text-muted-foreground">{t("AI can make mistakes — check cited slides. Content outside your lectures is marked “Beyond your slides”.")}</p>
        </form>
      </section>
    </div>
  );
}
