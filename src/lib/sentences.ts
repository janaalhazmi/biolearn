// Shared by the client (highlighting) and the TTS route (what to synthesize),
// so sentence indexes always line up.

export type Section = { sentences: string[]; start: number };

const ABBREV = /\b(e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Fig|approx|No|St|al)\.$/i;

export function stripMarkdown(s: string) {
  return s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/[*_`#>]/g, "").replace(/^\s*[-•]\s+/gm, "").trim();
}

export function splitSentences(paragraph: string): string[] {
  const parts = paragraph.match(/[^.!?؟]+(?:[.!?؟]+["')\]]*|$)/g) ?? [paragraph];
  const out: string[] = [];
  for (const raw of parts) {
    const p = raw.trim();
    if (!p) continue;
    // Re-join false splits after abbreviations or decimal numbers.
    if (out.length && (ABBREV.test(out[out.length - 1]) || /\d\.$/.test(out[out.length - 1]) && /^\d/.test(p))) {
      out[out.length - 1] += ` ${p}`;
    } else out.push(p);
  }
  // Keep each audio chunk a manageable length.
  return out.flatMap((s) => (s.length > 380 ? s.split(/(?<=[,;:،])\s+/).reduce<string[]>((acc, c) => {
    if (acc.length && (acc[acc.length - 1] + " " + c).length < 300) acc[acc.length - 1] += ` ${c}`;
    else acc.push(c);
    return acc;
  }, []) : [s]));
}

/** Paragraphs → sections of sentences (markdown kept for display). */
export function toSections(text: string): Section[] {
  const paragraphs = text.split(/\n\s*\n|\n(?=\s*[-•]\s)/).map((p) => p.trim()).filter(Boolean);
  let start = 0;
  return paragraphs.map((p) => {
    const sentences = splitSentences(p.replace(/\n/g, " "));
    const sec = { sentences, start };
    start += sentences.length;
    return sec;
  });
}

export function flatSentences(text: string) {
  return toSections(text).flatMap((s) => s.sentences);
}
