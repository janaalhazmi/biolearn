import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { aiEnabled } from "@/lib/ai/client";
import { AssistantChat } from "@/components/assistant/chat";
import { PageHeader } from "@/components/shell/topbar";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Study Assistant");

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { supabase, user } = await requireUser();
  const { t } = await getT();
  const { data: rows } = await supabase
    .from("assistant_messages")
    .select("thread_id, role, content, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(400);

  const threads: { id: string; title: string }[] = [];
  for (const r of [...(rows ?? [])].reverse()) {
    if (r.role === "user" && !threads.some((x) => x.id === r.thread_id)) threads.push({ id: r.thread_id, title: r.content.slice(0, 60) });
  }
  const latestFirst = threads.reverse().slice(0, 30);

  const requested = z.string().uuid().safeParse(sp.t);
  const threadId = requested.success && latestFirst.some((x) => x.id === requested.data) ? requested.data : sp.new || sp.lecture ? crypto.randomUUID() : (latestFirst[0]?.id ?? crypto.randomUUID());

  const { data: history } = await supabase
    .from("assistant_messages")
    .select("role, content, citations")
    .eq("user_id", user.id)
    .eq("thread_id", threadId)
    .order("created_at");

  let focus: { lectureId?: string; slideId?: string; label?: string } = {};
  const lec = z.string().regex(/^[a-z0-9]+-l\d+$/).safeParse(sp.lecture);
  if (lec.success) {
    const { data } = await supabase.from("lectures").select("id, number, title, courses(code)").eq("id", lec.data).maybeSingle();
    if (data) {
      const slide = z.string().regex(/^[a-z0-9]+-\d{3}$/).safeParse(sp.slide);
      const pos = slide.success ? (await supabase.from("slides").select("position").eq("id", slide.data).eq("lecture_id", data.id).maybeSingle()).data?.position : null;
      const code = (data.courses as unknown as { code: string }).code;
      focus = { lectureId: data.id, slideId: slide.success ? slide.data : undefined, label: `${code} · L${data.number} ${data.title}${pos ? ` · slide ${pos}` : ""}` };
    }
  }

  return (
    <>
      <PageHeader eyebrow={t("AI tutor")} title={t("Study Assistant")} />
      <AssistantChat
        key={threadId}
        enabled={aiEnabled()}
        threadId={threadId}
        initial={(history ?? []).map((h) => ({ role: h.role as "user" | "assistant", content: h.content, citations: (h.citations as { label: string; href: string }[]) ?? [] }))}
        threads={latestFirst}
        focus={focus}
      />
    </>
  );
}
