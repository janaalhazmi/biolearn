// Text normalisation & tolerant keyword matching for written answers.

export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ًͯ-ٟ]/g, "") // latin accents + Arabic diacritics
    .replace(/[^\p{L}\p{N}\s+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0];
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = tmp;
      rowMin = Math.min(rowMin, prev[j]);
    }
    if (rowMin > max) return max + 1;
  }
  return prev[b.length];
}

const STOP = new Set(["the", "a", "an", "of", "and", "or", "to", "in", "is", "are", "by", "for", "with", "on", "as", "its", "it"]);

/** True when the answer expresses the variant (exact phrase, all key words, or a close spelling). */
export function containsVariant(answerNorm: string, answerWords: string[], variant: string) {
  const v = normalize(variant);
  if (!v) return false;
  if (` ${answerNorm} `.includes(` ${v} `) || (v.length > 5 && answerNorm.includes(v))) return true;
  const words = v.split(" ").filter((w) => !STOP.has(w));
  if (!words.length) return false;
  return words.every((w) =>
    answerWords.some((aw) => aw === w || (w.length >= 5 && (aw.startsWith(w.slice(0, -1)) || levenshtein(aw, w, w.length >= 8 ? 2 : 1) <= (w.length >= 8 ? 2 : 1)))),
  );
}

export function matchTerms(answer: string, terms: { term: string; alts?: string[] }[]) {
  const norm = normalize(answer);
  const words = norm.split(" ");
  const matched: string[] = [];
  const missing: string[] = [];
  for (const t of terms) {
    const ok = [t.term, ...(t.alts ?? [])].some((v) => containsVariant(norm, words, v));
    (ok ? matched : missing).push(t.term);
  }
  return { matched, missing };
}
