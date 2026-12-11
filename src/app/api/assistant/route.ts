import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import { getActiveUser } from "@/lib/auth/session";
import { AI_MODEL, getAI } from "@/lib/ai/client";
import { ASSISTANT_SYSTEM } from "@/lib/ai/prompts";
import { retrieveContext } from "@/lib/ai/retrieval";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashKey, rateLimit } from "@/lib/rate-limit";

const body = z.object({
  threadId: z.string().uuid(),
  message: z.string().trim().min(1).max(4000),
  lectureId: z.string().regex(/^[a-z0-9]+-l\d+$/).optional(),
  slideId: z.string().regex(/^[a-z0-9]+-\d{3}$/).optional(),
});

export async function POST(request: NextRequest) {
  const session = await getActiveUser();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const ai = getAI();
  if (!ai) return NextResponse.json({ error: "The study assistant isn't available on this site yet." }, { status: 503 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { threadId, message, lectureId, slideId } = parsed.data;
  const limit = await rateLimit(hashKey("assistant", session.user.id), { max: 60, windowSeconds: 3600 });
  if (!limit.allowed) return NextResponse.json({ error: "You've sent a lot of messages — please take a short break and try again." }, { status: 429 });

  const { supabase, user } = session;
  const { data: history } = await supabase
    .from("assistant_messages")
    .select("role, content")
    .eq("user_id", user.id)
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true })
    .limit(20);
  const excerpts = await retrieveContext(supabase, `${message} ${(history ?? []).slice(-2).map((h) => h.content).join(" ")}`.slice(0, 2000), { lectureId, slideId });
  const context = excerpts.map((e) => `<excerpt label="${e.label}">\n${e.text}\n</excerpt>`).join("\n");

  const db = createAdminClient();
  await db.from("assistant_messages").insert({ user_id: user.id, thread_id: threadId, role: "user", content: message, context: { lectureId, slideId } });

  const messages: Anthropic.MessageParam[] = [
    ...(history ?? []).map((h) => ({ role: h.role as "user" | "assistant", content: h.content })),
    { role: "user", content: `<lecture_context>\n${context || "(no matching lecture slides found)"}\n</lecture_context>\n\n<student_question>\n${message}\n</student_question>` },
  ];

  const citations = excerpts.map(({ label, lectureId: l, position }) => ({ label, href: `/lectures/${l}?s=${position}` }));
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(`${JSON.stringify({ citations })}\n`));
      let full = "";
      try {
        const s = ai.messages.stream({
          model: AI_MODEL,
          max_tokens: 8000,
          system: ASSISTANT_SYSTEM,
          output_config: { effort: "low" },
          messages,
        });
        for await (const ev of s) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
            full += ev.delta.text;
            controller.enqueue(encoder.encode(ev.delta.text));
          }
        }
        const final = await s.finalMessage();
        if (final.stop_reason === "refusal") {
          const msg = "\n\nI can't help with that request. Try asking about your lecture content.";
          full += msg;
          controller.enqueue(encoder.encode(msg));
        }
      } catch (e) {
        console.error("assistant failed", e instanceof Error ? e.message : e);
        const msg = "\n\n_Sorry — I couldn't finish that answer. Please try again._";
        full += msg;
        controller.enqueue(encoder.encode(msg));
      } finally {
        const used = citations.filter((c) => full.includes(c.label));
        await db.from("assistant_messages").insert({ user_id: user.id, thread_id: threadId, role: "assistant", content: full.slice(0, 20000), citations: used });
        controller.close();
      }
    },
  });
  return new NextResponse(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
