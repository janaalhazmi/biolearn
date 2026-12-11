import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { FlashcardDeck } from "@/components/lecture/flashcards";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Flashcards");

export default async function FlashcardsPage({ params }: { params: Promise<{ lectureId: string }> }) {
  const { lectureId } = await params;
  const { supabase } = await requireUser();
  const { t, locale } = await getT();
  const { data: lecture } = await supabase.from("lectures").select("id, number, title, courses(code)").eq("id", lectureId).maybeSingle();
  if (!lecture) notFound();
  const [{ data: cards }, { data: slides }] = await Promise.all([
    supabase.from("flashcards").select("id, front, back, slide_id").eq("lecture_id", lectureId),
    supabase.from("slides").select("id, position, key_terms").eq("lecture_id", lectureId).order("position"),
  ]);
  const pos = new Map((slides ?? []).map((s) => [s.id, s.position]));
  // Key terms double as definition cards.
  const termCards = (slides ?? []).flatMap((s) =>
    ((s.key_terms as { term: string; definition: string; definition_ar?: string }[]) ?? []).map((k, i) => ({
      id: `${s.id}-t${i}`, front: k.term, back: locale === "ar" && k.definition_ar ? k.definition_ar : k.definition, backLang: (locale === "ar" && k.definition_ar ? "ar" : "en") as "ar" | "en", slide: s.position, kind: "term" as const,
    })),
  );
  const deck = [
    ...(cards ?? []).map((c) => ({ id: c.id, front: c.front, back: c.back, backLang: "en" as const, slide: c.slide_id ? pos.get(c.slide_id) ?? null : null, kind: "card" as const })),
    ...termCards,
  ];
  const code = (lecture.courses as unknown as { code: string }).code;
  return (
    <>
      <Link href={`/lectures/${lectureId}`} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary"><ChevronLeft className="rtl-flip size-3.5" />{t("Back to lecture")}</Link>
      <h1 className="font-display mt-1 mb-8 text-3xl font-semibold">{t("{code} · L{n} flashcards", { code, n: lecture.number })}</h1>
      <FlashcardDeck cards={deck} lectureId={lectureId} />
    </>
  );
}
