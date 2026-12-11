// Loads courses, lectures and slides (text + rendered slide images) into Supabase.
// Usage: node scripts/ingest-content.mjs [--skip-images]
// Expects content/data/manifest.json, content/data/<course>.json and
// content/slides/<course>/<NNN>.webp (rendered from the original PDFs).
import { readFileSync, existsSync } from "node:fs";
import { adminClient } from "./env.mjs";

const db = adminClient();
const skipImages = process.argv.includes("--skip-images");
const manifest = JSON.parse(readFileSync("content/data/manifest.json", "utf8"));

const pad = (n) => String(n).padStart(3, "0");
function goodTitle(t) {
  if (!t) return null;
  const letters = (t.match(/[A-Za-z؀-ۿ]/g) ?? []).length;
  if (letters < t.length * 0.6 || !/[aeiouAEIOU؀-ۿ]/.test(t)) return null;
  if (/[|;{}_]/.test(t)) return null;
  return t.slice(0, 120);
}

async function check(res, what) {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

for (const course of manifest.courses) {
  const pages = JSON.parse(readFileSync(`content/data/${course.id}.json`, "utf8"));
  console.log(`\n▸ ${course.code} — ${pages.length} slides`);
  await check(
    await db.from("courses").upsert({
      id: course.id, code: course.code, title: course.title, title_ar: course.title_ar,
      description: course.description, color: course.color, sort_order: course.sort_order,
    }),
    "course",
  );

  for (const lec of course.lectures) {
    const lectureId = `${course.id}-l${lec.number}`;
    await check(
      await db.from("lectures").upsert({
        id: lectureId, course_id: course.id, number: lec.number, title: lec.title,
        page_start: lec.page_start, page_end: lec.page_end,
      }),
      "lecture",
    );
    const rows = [];
    for (let p = lec.page_start; p <= lec.page_end; p++) {
      const page = pages[p - 1];
      const id = `${course.id}-${pad(p)}`;
      const imagePath = `${course.id}/${pad(p)}.webp`;
      rows.push({
        id, lecture_id: lectureId, course_id: course.id, page_number: p, position: p - lec.page_start + 1,
        image_path: imagePath, title: goodTitle(page.title), raw_text: page.text ?? "", not_required: !!page.not_required,
      });
      if (!skipImages) {
        const file = `content/slides/${imagePath}`;
        if (!existsSync(file)) throw new Error(`missing slide image ${file}`);
        const { error } = await db.storage.from("slides").upload(imagePath, readFileSync(file), {
          contentType: "image/webp", upsert: true, cacheControl: "31536000",
        });
        if (error) throw new Error(`upload ${imagePath}: ${error.message}`);
      }
    }
    // Upsert without clobbering previously generated explanations.
    await check(await db.from("slides").upsert(rows, { onConflict: "id", ignoreDuplicates: false }), "slides");
    process.stdout.write(`  L${lec.number} ✓ (${rows.length})`);
  }
}
console.log("\n\nDone.");
