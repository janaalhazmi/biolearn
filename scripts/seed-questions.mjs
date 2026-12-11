// Loads the curated, slide-grounded question bank from content/seed/<course>.json.
// Idempotent: question ids are derived from course + prompt, so re-running updates in place.
//   node scripts/seed-questions.mjs [--course bch103]
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { adminClient } from "./env.mjs";

const manifest = JSON.parse(readFileSync("content/data/manifest.json", "utf8"));
const only = process.argv.includes("--course") ? process.argv[process.argv.indexOf("--course") + 1] : null;
const db = adminClient();

const hash = (s) => createHash("sha256").update(s).digest();
function uuidFrom(s) {
  const h = hash(s).toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
const terms = (list) => list.map((t) => { const [term, ...alts] = t.split("|"); return { term, alts, weight: 1 }; });
/** Deterministic shuffle so the correct option isn't always first in stored order. */
function shuffleOptions(opts, correctIdx, seed) {
  const order = opts.map((_, i) => i);
  const h = hash(seed);
  for (let i = order.length - 1; i > 0; i--) { const j = h[i] % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const options = order.map((src, k) => ({ id: "abcdef"[k], text: opts[src] }));
  return { options, correct: "abcdef"[order.indexOf(correctIdx)] };
}

let total = 0;
for (const file of readdirSync("content/seed").filter((f) => f.endsWith(".json"))) {
  const courseId = file.replace(".json", "");
  if (only && only !== courseId) continue;
  const course = manifest.courses.find((c) => c.id === courseId);
  const lectureOf = (page) => course.lectures.find((l) => page >= l.page_start && page <= l.page_end);
  const slideId = (p) => `${courseId}-${String(p).padStart(3, "0")}`;
  const rows = [];
  for (const q of JSON.parse(readFileSync(`content/seed/${file}`, "utf8"))) {
    const lec = lectureOf(q.p[0]);
    if (!lec) throw new Error(`No lecture for page ${q.p[0]} in ${courseId}: ${q.q}`);
    const id = uuidFrom(`${courseId}|${q.q}`);
    // Explanations are authored with PDF page numbers; show the lecture-relative slide numbers students see.
    const explanation = q.e.replace(/\b(Slides?) (\d+(?:\s*(?:,|and|–|-)\s*\d+)*)/g, (_, word, nums) =>
      `${word.toLowerCase().startsWith("slides") ? "Slides" : "Slide"} ${nums.replace(/\d+/g, (n) => {
        const l = lectureOf(Number(n));
        if (!l) return n;
        const pos = Number(n) - l.page_start + 1;
        return l.number === lec.number ? String(pos) : `${pos} (L${l.number})`;
      })}`);
    let options = null, answer;
    if (q.t === "image" && q.task === "label") {
      options = q.o.map((text, i) => ({ id: "abcdefgh"[i], text }));
      answer = { labels: q.labels.map(([marker, correct]) => ({ marker, correct })) };
    } else if (q.t === "mcq" || q.t === "image") {
      const s = shuffleOptions(q.o, q.a, id);
      options = s.options;
      answer = { correct: s.correct };
    } else if (q.t === "tf") answer = { correct: q.a };
    else if (q.t === "short") answer = { model_answer: q.m, keywords: terms(q.k) };
    else if (q.t === "essay") answer = { model_answer: q.m, rubric: q.r.map(([criterion, points, kp]) => ({ criterion, points, key_points: terms(kp).map(({ term, alts }) => ({ term, alts })) })) };
    else throw new Error(`Unknown type ${q.t}`);
    rows.push({
      id, course_id: courseId, lecture_id: `${courseId}-l${lec.number}`, type: q.t, difficulty: q.d, cognitive_level: q.c,
      topic: q.topic, prompt: q.q, options, answer, explanation, source: "curated", published: true,
      source_slide_ids: q.p.map(slideId),
      image_slide_id: q.t === "image" ? slideId(q.img) : null,
      image_task: q.t === "image" ? q.task : null,
    });
  }
  const { error } = await db.from("questions").upsert(rows, { onConflict: "id" });
  if (error) throw error;
  total += rows.length;
  console.log(`${courseId}: ${rows.length} curated questions`);
}
console.log(`Done — ${total} questions.`);
