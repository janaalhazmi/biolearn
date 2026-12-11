// Real security tests against a running Supabase stack (local or staging) — no mocks.
//   npm run test:security                      (database / RLS / auth / storage / bundle)
//   BASE_URL=http://localhost:3000 npm run test:security   (also tests the web app's HTTP surface)
// Creates two throwaway student accounts and removes them afterwards.
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { adminClient } from "./env.mjs";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BASE = process.env.BASE_URL;
const svc = adminClient();
const anonClient = () => createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } });

let passed = 0, failed = 0;
const results = [];
async function test(name, fn) {
  try { await fn(); passed++; results.push(`  ✓ ${name}`); }
  catch (e) { failed++; results.push(`  ✗ ${name}\n      ${e.message}`); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const denied = (r) => !!r.error || (Array.isArray(r.data) && r.data.length === 0) || r.data === null;

const stamp = Date.now();
const PASSWORD = `Sec-Test-${stamp}-Aa1!`;
const emailA = `sec-a-${stamp}@example.com`;
const emailB = `sec-b-${stamp}@example.org`;
const created = [];

async function makeUser(email, name) {
  const { data, error } = await svc.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } });
  if (error) throw error;
  created.push(data.user.id);
  const c = anonClient();
  const s = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (s.error) throw s.error;
  return { id: data.user.id, c };
}

try {
  // ---------- Sign-up policy ----------
  await test("sign-up rejects weak passwords (server-side policy)", async () => {
    const r = await anonClient().auth.signUp({ email: `weak-${stamp}@example.net`, password: "password1" });
    assert(r.error, "weak password was accepted");
  });
  await test("sign-up accepts any email domain and requires verification before sign-in", async () => {
    const email = `verify-${stamp}@gmail.com`;
    const c = anonClient();
    const r = await c.auth.signUp({ email, password: PASSWORD, options: { data: { full_name: "Verify Me" } } });
    assert(!r.error, `sign-up failed: ${r.error?.message}`);
    assert(!r.data.session, "a session was issued before email verification");
    if (r.data.user?.id) created.push(r.data.user.id);
    const s = await c.auth.signInWithPassword({ email, password: PASSWORD });
    assert(s.error && /confirm/i.test(s.error.message + s.error.code), "unverified account could sign in");
  });
  await test("duplicate sign-up does not reveal that the email exists", async () => {
    const email = `verify-${stamp}@gmail.com`;
    const r = await anonClient().auth.signUp({ email, password: PASSWORD });
    assert(!r.error || !/already|exists|registered/i.test(r.error.message), `revealed existing account: ${r.error?.message}`);
  });
  await test("password recovery gives the same response for unknown emails", async () => {
    const r = await anonClient().auth.resetPasswordForEmail(`nobody-${stamp}@example.com`);
    assert(!r.error || r.error.status === 429, `unexpected error reveals account state: ${r.error?.message}`);
  });

  const A = await makeUser(emailA, "Student A");
  const B = await makeUser(emailB, "Student B");

  // ---------- Profiles & privilege escalation ----------
  await test("student sees only their own profile", async () => {
    const r = await A.c.from("profiles").select("id");
    assert(!r.error && r.data.length === 1 && r.data[0].id === A.id, `saw ${r.data?.length} profiles`);
  });
  await test("student cannot make themselves admin", async () => {
    await A.c.from("profiles").update({ role: "admin" }).eq("id", A.id);
    const { data } = await svc.from("profiles").select("role").eq("id", A.id).single();
    assert(data.role === "student", "role changed to admin!");
  });
  await test("student cannot un-suspend / change their status", async () => {
    await A.c.from("profiles").update({ status: "suspended" }).eq("id", A.id);
    const { data } = await svc.from("profiles").select("status").eq("id", A.id).single();
    assert(data.status === "active", "status changed by client");
  });
  await test("student cannot modify another student's profile", async () => {
    await A.c.from("profiles").update({ full_name: "Hacked" }).eq("id", B.id);
    const { data } = await svc.from("profiles").select("full_name").eq("id", B.id).single();
    assert(data.full_name === "Student B", "other profile modified");
  });
  await test("student can update their own name (allowed column)", async () => {
    const r = await A.c.from("profiles").update({ full_name: "Student A2" }).eq("id", A.id);
    assert(!r.error, r.error?.message);
  });
  await test("forged user_metadata role on sign-up is ignored", async () => {
    const email = `forge-${stamp}@example.com`;
    const { data } = await svc.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: "Forger", role: "admin" } });
    created.push(data.user.id);
    const p = await svc.from("profiles").select("role").eq("id", data.user.id).single();
    assert(p.data.role === "student", "metadata role was honoured");
  });

  // ---------- Question bank secrecy ----------
  await test("students can read questions but not the answer key", async () => {
    const ok = await A.c.from("questions").select("id, prompt").limit(1);
    assert(!ok.error && ok.data.length === 1, `could not read questions: ${ok.error?.message}`);
    const ans = await A.c.from("questions").select("answer").limit(1);
    assert(ans.error, "answer column readable by student");
    const exp = await A.c.from("questions").select("explanation").limit(1);
    assert(exp.error, "explanation readable before grading");
    const star = await A.c.from("questions").select("*").limit(1);
    assert(star.error, "select * exposed secret columns");
  });
  await test("students cannot write questions", async () => {
    const r = await A.c.from("questions").insert({ course_id: "bch103", lecture_id: "bch103-l1", type: "tf", prompt: "x", answer: { correct: true }, explanation: "x" });
    assert(r.error, "student inserted a question");
  });

  // ---------- Exams & grades ----------
  const { data: qids } = await svc.from("questions").select("id").limit(3);
  const { data: attemptB } = await svc.from("exam_attempts").insert({ user_id: B.id, mode: "exam", title: "B private", question_ids: qids.map((q) => q.id), status: "submitted", score: 2, max_score: 3, percentage: 66.67, grade: "C" }).select("id").single();
  await svc.from("attempt_answers").insert({ attempt_id: attemptB.id, user_id: B.id, question_id: qids[0].id, response: "a", score: 1, max_score: 1 });

  await test("student cannot read another student's exam attempts", async () => {
    const r = await A.c.from("exam_attempts").select("id").eq("id", attemptB.id);
    assert(denied(r), "read another student's attempt");
  });
  await test("student cannot read another student's answers", async () => {
    const r = await A.c.from("attempt_answers").select("*").eq("attempt_id", attemptB.id);
    assert(denied(r), "read another student's answers");
  });
  await test("student can read their own attempt but cannot change its grade", async () => {
    const own = await B.c.from("exam_attempts").select("id, percentage").eq("id", attemptB.id);
    assert(!own.error && own.data.length === 1, "owner could not read own attempt");
    await B.c.from("exam_attempts").update({ percentage: 100, grade: "A+" }).eq("id", attemptB.id);
    const { data } = await svc.from("exam_attempts").select("percentage").eq("id", attemptB.id).single();
    assert(Number(data.percentage) === 66.67, "student changed their own grade");
  });
  await test("student cannot create attempts or answers directly (scores only server-side)", async () => {
    const r1 = await A.c.from("exam_attempts").insert({ user_id: A.id, mode: "exam", title: "fake", question_ids: [qids[0].id], status: "submitted", percentage: 100 });
    assert(r1.error, "client inserted an attempt");
    const r2 = await A.c.from("attempt_answers").insert({ attempt_id: attemptB.id, user_id: A.id, question_id: qids[0].id, response: "a", score: 1, max_score: 1 });
    assert(r2.error, "client inserted an answer");
  });

  // ---------- Progress, bookmarks, study history, assistant ----------
  await test("student cannot write progress / bookmarks for another user (trusting user_id is impossible)", async () => {
    const r1 = await A.c.from("slide_progress").insert({ user_id: B.id, slide_id: "bch103-004", lecture_id: "bch103-l1" });
    assert(r1.error, "wrote progress for another user");
    const r2 = await A.c.from("bookmarks").insert({ user_id: B.id, slide_id: "bch103-004" });
    assert(r2.error, "wrote bookmark for another user");
    const r3 = await A.c.from("study_sessions").insert({ user_id: B.id, seconds: 60 });
    assert(r3.error, "wrote study time for another user");
  });
  await test("student can manage their own bookmarks and progress", async () => {
    const r1 = await A.c.from("bookmarks").insert({ user_id: A.id, slide_id: "bch103-004" });
    assert(!r1.error, r1.error?.message);
    const r2 = await A.c.from("slide_progress").insert({ user_id: A.id, slide_id: "bch103-004", lecture_id: "bch103-l1" });
    assert(!r2.error, r2.error?.message);
  });
  await test("student cannot read another student's progress, bookmarks or study history", async () => {
    await svc.from("bookmarks").insert({ user_id: B.id, slide_id: "bch103-005" });
    await svc.from("study_sessions").insert({ user_id: B.id, seconds: 120 });
    for (const t of ["bookmarks", "slide_progress", "study_sessions"]) {
      const r = await A.c.from(t).select("user_id").eq("user_id", B.id);
      assert(denied(r), `read another user's ${t}`);
    }
  });
  await test("assistant history is private and only the server can write it", async () => {
    const thread = crypto.randomUUID();
    await svc.from("assistant_messages").insert({ user_id: B.id, thread_id: thread, role: "user", content: "private question" });
    const r = await A.c.from("assistant_messages").select("id").eq("user_id", B.id);
    assert(denied(r), "read another user's chat");
    const w = await A.c.from("assistant_messages").insert({ user_id: A.id, thread_id: thread, role: "assistant", content: "forged" });
    assert(w.error, "client forged an assistant message");
  });

  // ---------- Internal tables ----------
  await test("students cannot read audit log, rate-limit or TTS cache tables", async () => {
    for (const t of ["admin_audit_log", "rate_limit_hits", "tts_cache"]) {
      const r = await A.c.from(t).select("*").limit(1);
      assert(denied(r), `${t} readable`);
    }
  });
  await test("students cannot publish exams or content", async () => {
    const r1 = await A.c.from("published_exams").insert({ title: "fake exam", config: {} });
    assert(r1.error, "student published an exam");
    await A.c.from("courses").update({ published: false }).eq("id", "bch103");
    const { data } = await svc.from("courses").select("published").eq("id", "bch103").single();
    assert(data.published, "student unpublished a course");
  });

  // ---------- Anonymous access ----------
  await test("anonymous users cannot read courses, slides, questions or profiles", async () => {
    const anon = anonClient();
    for (const t of ["courses", "lectures", "slides", "questions", "profiles", "exam_attempts"]) {
      const r = await anon.from(t).select("id").limit(1);
      assert(denied(r), `anon read ${t}`);
    }
  });
  await test("slide images are private: anon denied, verified student allowed", async () => {
    const { data: slide } = await svc.from("slides").select("image_path").limit(1).single();
    const anon = await anonClient().storage.from("slides").createSignedUrl(slide.image_path, 60);
    assert(anon.error, "anon got a signed URL");
    const pub = await fetch(`${URL_}/storage/v1/object/public/slides/${slide.image_path}`);
    assert(pub.status >= 400, `public URL served the file (${pub.status})`);
    const own = await A.c.storage.from("slides").createSignedUrl(slide.image_path, 60);
    assert(!own.error, `student denied: ${own.error?.message}`);
  });
  await test("students cannot upload to storage", async () => {
    const r = await A.c.storage.from("slides").upload(`hack-${stamp}.txt`, new Blob(["x"]), { contentType: "text/plain" });
    assert(r.error, "student uploaded a file");
  });

  // ---------- Suspension ----------
  await test("suspended students lose access to shared content", async () => {
    await svc.from("profiles").update({ status: "suspended" }).eq("id", B.id);
    const r = await B.c.from("courses").select("id");
    assert(denied(r), "suspended student still reads courses");
    await svc.from("profiles").update({ status: "active" }).eq("id", B.id);
  });

  // ---------- Admin role ----------
  await test("admin role (assigned server-side) can read the audit log; still cannot edit others' roles", async () => {
    await svc.from("profiles").update({ role: "admin" }).eq("id", A.id);
    await svc.from("admin_audit_log").insert({ actor_id: A.id, action: "test.event", target: "x" });
    const r = await A.c.from("admin_audit_log").select("id").limit(1);
    assert(!r.error && r.data.length === 1, `admin could not read audit log: ${r.error?.message}`);
    await A.c.from("profiles").update({ role: "admin" }).eq("id", B.id);
    const { data } = await svc.from("profiles").select("role").eq("id", B.id).single();
    assert(data.role === "student", "admin client changed another user's role directly");
  });

  // ---------- Sessions ----------
  await test("logout revokes the refresh token", async () => {
    const c = anonClient();
    const s = await c.auth.signInWithPassword({ email: emailB, password: PASSWORD });
    const refresh = s.data.session.refresh_token;
    await c.auth.signOut();
    const r = await anonClient().auth.refreshSession({ refresh_token: refresh });
    assert(r.error, "refresh token still valid after logout");
  });
  await test("forged / tampered JWT is rejected", async () => {
    const s = await anonClient().auth.signInWithPassword({ email: emailB, password: PASSWORD });
    const [h, p] = s.data.session.access_token.split(".");
    const payload = JSON.parse(Buffer.from(p, "base64url"));
    payload.sub = A.id;
    const forged = `${h}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.invalidsig`;
    const c = createClient(URL_, ANON, { global: { headers: { Authorization: `Bearer ${forged}` } }, auth: { persistSession: false } });
    const r = await c.from("profiles").select("id");
    assert(denied(r), "forged token accepted");
  });

  // ---------- Secrets in the client bundle ----------
  await test("service-role key never appears in the browser bundle", async () => {
    const dir = ".next/static";
    if (!existsSync(dir)) throw new Error("run `npm run build` first");
    const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    for (const f of walk(dir)) {
      const s = readFileSync(f, "utf8");
      for (const secret of [SERVICE, process.env.ANTHROPIC_API_KEY, process.env.AZURE_SPEECH_KEY, process.env.ELEVENLABS_API_KEY, process.env.RATE_LIMIT_SALT]) {
        if (secret) assert(!s.includes(secret), `a server secret value was found in ${f}`);
      }
      assert(!/process\.env\.(SUPABASE_SERVICE_ROLE_KEY|ANTHROPIC_API_KEY|AZURE_SPEECH_KEY|ELEVENLABS_API_KEY)/.test(s), `server env access compiled into ${f}`);
    }
  });

  // ---------- Web app HTTP surface ----------
  if (BASE) {
    await test("protected pages redirect to login when signed out", async () => {
      for (const p of ["/dashboard", "/courses", "/exams", "/admin", "/settings", "/lectures/bch103-l1"]) {
        const r = await fetch(BASE + p, { redirect: "manual" });
        assert([302, 303, 307].includes(r.status) && r.headers.get("location")?.includes("/login"), `${p} → ${r.status}`);
      }
    });
    await test("APIs return 401 when signed out", async () => {
      for (const p of ["/api/tts", "/api/assistant"]) {
        const r = await fetch(BASE + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        assert(r.status === 401, `${p} → ${r.status}`);
      }
    });
    await test("security headers are set", async () => {
      const r = await fetch(BASE + "/login");
      for (const h of ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "strict-transport-security"]) assert(r.headers.get(h), `missing ${h}`);
      assert(!r.headers.get("x-powered-by"), "x-powered-by exposed");
    });
    await test("open redirects are blocked on the auth callback", async () => {
      const r = await fetch(`${BASE}/auth/confirm?token_hash=bad&type=email&next=//evil.example.com`, { redirect: "manual" });
      const loc = r.headers.get("location") ?? "";
      assert(!loc.includes("evil.example.com"), `redirected to ${loc}`);
    });
    await test("sign-out only accepts same-origin POST", async () => {
      const g = await fetch(BASE + "/auth/signout", { redirect: "manual" });
      assert(g.status === 405, `GET signout → ${g.status}`);
      const x = await fetch(BASE + "/auth/signout", { method: "POST", headers: { Origin: "https://evil.example.com" }, redirect: "manual" });
      assert(x.status === 403, `cross-origin POST → ${x.status}`);
    });
  }
} finally {
  for (const id of created) await svc.auth.admin.deleteUser(id).catch(() => {});
  await svc.from("admin_audit_log").delete().eq("action", "test.event");
}

console.log(results.join("\n"));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
