import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getActiveUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { availableVoices, synthesize, ttsProvider } from "@/lib/tts/providers";
import { flatSentences, stripMarkdown } from "@/lib/sentences";
import { hashKey, rateLimit } from "@/lib/rate-limit";

const params = z.object({
  slide: z.string().regex(/^[a-z0-9]+-\d{3}$/),
  lang: z.enum(["en", "ar"]),
  i: z.coerce.number().int().min(0).max(400),
  voice: z.string().max(80),
});

// Only synthesizes sentences of stored lecture explanations — never arbitrary
// client text — so the endpoint can't be abused as a free TTS proxy.
export async function GET(request: NextRequest) {
  const session = await getActiveUser();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const provider = ttsProvider();
  if (!provider) return NextResponse.json({ error: "Neural voice is not configured" }, { status: 503 });

  const parsed = params.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { slide, lang, i, voice: voiceId } = parsed.data;
  const voice = availableVoices().find((v) => v.id === voiceId && v.lang === lang);
  if (!voice) return NextResponse.json({ error: "Unknown voice" }, { status: 400 });

  const { data: s } = await session.supabase.from("slides").select("explanation_en, explanation_ar").eq("id", slide).single();
  const text = lang === "ar" ? s?.explanation_ar : s?.explanation_en;
  const sentence = text ? flatSentences(text)[i] : undefined;
  if (!sentence) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const spoken = stripMarkdown(sentence);

  const db = createAdminClient();
  const hash = createHash("sha256").update(`${provider}|${voice.id}|${spoken}`).digest("hex");
  const path = `${provider}/${hash.slice(0, 2)}/${hash}.mp3`;
  const headers = { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" };

  const { data: cached } = await db.from("tts_cache").select("storage_path").eq("hash", hash).maybeSingle();
  if (cached) {
    const { data } = await db.storage.from("audio").download(cached.storage_path);
    if (data) return new NextResponse(await data.arrayBuffer(), { headers });
  }

  const limit = await rateLimit(hashKey("tts", session.user.id), { max: 600, windowSeconds: 3600 });
  if (!limit.allowed) return NextResponse.json({ error: "Too many audio requests. Please wait a little." }, { status: 429 });

  try {
    const audio = await synthesize(spoken, voice);
    await db.storage.from("audio").upload(path, audio, { contentType: "audio/mpeg", upsert: true });
    await db.from("tts_cache").upsert({ hash, storage_path: path, provider, voice: voice.id });
    return new NextResponse(audio, { headers });
  } catch (e) {
    console.error("tts failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Voice synthesis failed" }, { status: 502 });
  }
}
