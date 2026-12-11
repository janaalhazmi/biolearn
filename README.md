# BioLearn

An AI-assisted study platform built from four university lecture files (BCH 103, BCH 202, MIC 140, ZOO 103). Students study slide by slide, listen to narrated explanations, practise with exam-grade questions, and track an evidence-based readiness score. The interface is available in **English and Arabic** (right-to-left). Exams are English-only by design.

Stack: Next.js 16 (App Router), React 19, Tailwind v4, Supabase (Auth + Postgres with row-level security + Storage), Anthropic Claude for explanations, questions and the assistant, and Azure Speech or ElevenLabs for neural narration.

## What works without any AI key

- Sign-up with any email, email verification, login, password reset, settings, admin console.
- All 984 slides (images and extracted text) and the course/lecture structure.
- 147 hand-written questions grounded in the slides (MCQ, true/false, short answer, essay, image-based), every exam mode, auto-grading, results, review and readiness.
- Narration falls back to the best voice the student's browser offers and says so on screen. Edge's "Online (Natural)" Arabic voices sound good; older system voices can sound robotic.

## What needs keys

| Feature | Needs |
|---|---|
| Slide explanations (English + Arabic), key terms, exam points, flashcards | `ANTHROPIC_API_KEY`, then `npm run content:generate` (or on demand per slide) |
| AI-generated questions, AI grading of essays | `ANTHROPIC_API_KEY` |
| Study assistant | `ANTHROPIC_API_KEY` |
| Natural neural narration (Arabic: Hamed / Zariyah, Saudi; multilingual voices for mixed English terms) | `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION`, **or** `ELEVENLABS_API_KEY` |

Without these, each feature shows a clear "not configured" state. No placeholder content is shown.

## Local development

```bash
npm install
supabase start                  # local Postgres, Auth, Storage and Mailpit
cp .env.example .env.local      # fill in the values `supabase status` prints
supabase db reset               # applies supabase/migrations
npm run content:ingest          # renders slides, uploads images, stores text
npm run content:seed            # loads the curated question bank
npm run dev
```

Verification emails arrive in Mailpit at http://127.0.0.1:54324.

## Deploying

1. Create a Supabase project and link it: `supabase link --project-ref <ref>`, then `supabase db push`.
2. In Supabase → Authentication:
   - Turn on **Confirm email**. Set the minimum password length to 10 and require lower, upper, digits and symbols. Turn on leaked-password protection.
   - Set **Site URL** to your domain, and add `https://<domain>/auth/confirm` and `https://<domain>/auth/callback` to the redirect allow-list. Add nothing else.
   - Configure a real SMTP sender, and set the email OTP / link expiry to 3600 seconds.
   - Set the JWT expiry (e.g. 3600 s). The app also signs users out after inactivity: 2 hours, or 14 days when "Remember me" is ticked.
3. Set the environment variables on your host (`.env.example` lists them). `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, the TTS keys and `RATE_LIMIT_SALT` are server-only. Never prefix them with `NEXT_PUBLIC_`.
4. Run `npm run content:ingest` and `npm run content:seed` once against the production database. If you have an Anthropic key, also run `npm run content:generate`.
5. Make the first administrator from a trusted machine: `npm run admin:grant -- someone@example.com`. Roles can only change server-side; users can't promote themselves.
6. Turn on Point-in-Time Recovery or daily backups in Supabase, and serve the site over HTTPS only (security headers and HSTS are already set in `next.config.ts`).

## Security checks

```bash
npm run test:security                                  # 30 database/RLS/auth tests
BASE_URL=http://localhost:3000 npm run test:security   # + 5 HTTP tests against a running server
```

These tests create throwaway users, check that each student can only see and change their own data, that answers and grading can't be read or forged, that admin rights can't be self-assigned, that suspended accounts lose access, and that no secret reaches the browser bundle.

## Languages

- The language switch (sidebar, top bar, auth pages) sets a cookie and the student's profile preference. First-time visitors get Arabic if their browser prefers Arabic.
- UI strings live in `src/lib/i18n/ar.json`, keyed by the English text. A missing key falls back to English.
- The explanation panel has its own EN / عربي switch. It defaults to the site language.
- Exam pages and admin tools always render in English, left to right.
