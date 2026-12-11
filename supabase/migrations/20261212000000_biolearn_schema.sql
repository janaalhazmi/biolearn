-- BioLearn core schema
-- Shared content (courses, lectures, slides, questions) is readable by any
-- active, authenticated student. Private data (attempts, answers, progress,
-- chat history) is readable only by its owner. Grades are written only by the
-- server (service role) after grading, so students cannot forge scores.

create extension if not exists pgcrypto;

-- ───────────────────────── Profiles & roles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  role text not null default 'student' check (role in ('student', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  preferred_voice text check (char_length(preferred_voice) <= 80),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Helper functions are SECURITY DEFINER so policies can consult profiles
-- without recursive RLS evaluation. search_path is pinned to avoid hijacking.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active'
  );
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_active_user() to authenticated;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Students may only change these columns; role/status are never client-writable.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, preferred_voice, preferred_language) on public.profiles to authenticated;

-- Defence in depth: even a privileged SQL path cannot self-promote unless it
-- runs as service_role / postgres.
create or replace function public.guard_profile_privileges()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status)
     and coalesce(current_setting('request.jwt.claim.role', true), '') not in ('service_role')
     and current_user not in ('postgres', 'supabase_admin', 'service_role') then
    raise exception 'role and status can only be changed by the server';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_privileges();

-- Create a profile for every new auth user. Role is always 'student'.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Shared content ─────────────────────────
create table public.courses (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  code text not null,
  title text not null,
  title_ar text,
  description text,
  color text not null default '#0f766e',
  sort_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.lectures (
  id text primary key,
  course_id text not null references public.courses (id) on delete cascade,
  number int not null,
  title text not null,
  page_start int not null,
  page_end int not null,
  summary text,
  objectives jsonb not null default '[]',
  published boolean not null default true,
  created_at timestamptz not null default now(),
  unique (course_id, number)
);
create index on public.lectures (course_id);

create table public.slides (
  id text primary key,
  lecture_id text not null references public.lectures (id) on delete cascade,
  course_id text not null references public.courses (id) on delete cascade,
  page_number int not null,
  position int not null,
  image_path text not null,
  title text,
  raw_text text not null default '',
  not_required boolean not null default false,
  explanation_en text,
  explanation_ar text,
  key_terms jsonb not null default '[]',
  exam_points jsonb not null default '[]',
  generated_at timestamptz,
  generation_model text,
  unique (course_id, page_number)
);
create index on public.slides (lecture_id, position);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  lecture_id text not null references public.lectures (id) on delete cascade,
  slide_id text references public.slides (id) on delete set null,
  front text not null,
  back text not null,
  created_at timestamptz not null default now()
);
create index on public.flashcards (lecture_id);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  course_id text not null references public.courses (id) on delete cascade,
  lecture_id text not null references public.lectures (id) on delete cascade,
  source_slide_ids text[] not null default '{}',
  type text not null check (type in ('mcq', 'tf', 'short', 'essay', 'image')),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'extreme')),
  cognitive_level text not null default 'understanding'
    check (cognitive_level in ('memorization', 'understanding', 'application', 'analysis', 'comparison', 'critical')),
  topic text,
  prompt text not null,
  options jsonb,                 -- [{id, text}] for mcq / image
  image_slide_id text references public.slides (id) on delete set null,
  image_task text check (image_task in ('identify', 'label', 'match', 'error', 'interpret')),
  answer jsonb not null,         -- SECRET until graded: never granted to students
  explanation text not null default '',
  source text not null default 'curated' check (source in ('curated', 'ai', 'admin')),
  published boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.questions (lecture_id, type, difficulty);
create index on public.questions (course_id);

alter table public.courses enable row level security;
alter table public.lectures enable row level security;
alter table public.slides enable row level security;
alter table public.flashcards enable row level security;
alter table public.questions enable row level security;

create policy "courses: active users read published" on public.courses
  for select to authenticated using (public.is_active_user() and (published or public.is_admin()));
create policy "lectures: active users read published" on public.lectures
  for select to authenticated using (public.is_active_user() and (published or public.is_admin()));
create policy "slides: active users read" on public.slides
  for select to authenticated using (public.is_active_user());
create policy "flashcards: active users read" on public.flashcards
  for select to authenticated using (public.is_active_user());
create policy "questions: active users read published" on public.questions
  for select to authenticated using (public.is_active_user() and (published or public.is_admin()));

-- Content writes go through server actions that verify admin role and use the
-- service role. No direct client writes.
revoke insert, update, delete on public.courses, public.lectures, public.slides,
  public.flashcards, public.questions from anon, authenticated;
revoke all on public.courses, public.lectures, public.slides, public.flashcards,
  public.questions from anon;
grant select on public.courses, public.lectures, public.slides, public.flashcards to authenticated;

-- Column-level grant hides answers/explanations from the Data API.
revoke select on public.questions from authenticated;
grant select (id, course_id, lecture_id, source_slide_ids, type, difficulty, cognitive_level,
  topic, prompt, options, image_slide_id, image_task, source, published, created_at)
  on public.questions to authenticated;

-- ───────────────────────── Private student data ─────────────────────────
create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('practice', 'exam', 'challenge', 'weakness', 'final')),
  title text not null,
  config jsonb not null default '{}',
  question_ids uuid[] not null,
  duration_seconds int,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  score numeric(8, 2),
  max_score numeric(8, 2),
  percentage numeric(5, 2),
  grade text
);
create index on public.exam_attempts (user_id, started_at desc);

create table public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  response jsonb,
  score numeric(6, 2) not null default 0,
  max_score numeric(6, 2) not null default 1,
  is_correct boolean,
  feedback jsonb not null default '{}',
  flagged boolean not null default false,
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);
create index on public.attempt_answers (user_id, question_id);

create table public.slide_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  slide_id text not null references public.slides (id) on delete cascade,
  lecture_id text not null references public.lectures (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, slide_id)
);
create index on public.slide_progress (user_id, lecture_id);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lecture_id text references public.lectures (id) on delete set null,
  activity text not null default 'reading' check (activity in ('reading', 'listening', 'flashcards', 'exam', 'assistant')),
  seconds int not null check (seconds between 1 and 3600),
  created_at timestamptz not null default now()
);
create index on public.study_sessions (user_id, created_at desc);

create table public.bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  slide_id text not null references public.slides (id) on delete cascade,
  note text check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  primary key (user_id, slide_id)
);

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  thread_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 20000),
  citations jsonb not null default '[]',
  context jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.assistant_messages (user_id, thread_id, created_at);

alter table public.exam_attempts enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.slide_progress enable row level security;
alter table public.study_sessions enable row level security;
alter table public.bookmarks enable row level security;
alter table public.assistant_messages enable row level security;

-- Attempts & answers: owner may read; only the server writes (grading).
create policy "attempts: read own" on public.exam_attempts
  for select to authenticated using (user_id = auth.uid());
create policy "answers: read own" on public.attempt_answers
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.exam_attempts, public.attempt_answers from anon, authenticated;
grant select on public.exam_attempts, public.attempt_answers to authenticated;

-- Low-stakes personal data: owner may read and write their own rows.
create policy "progress: read own" on public.slide_progress
  for select to authenticated using (user_id = auth.uid());
create policy "progress: insert own" on public.slide_progress
  for insert to authenticated with check (user_id = auth.uid() and public.is_active_user());
create policy "progress: delete own" on public.slide_progress
  for delete to authenticated using (user_id = auth.uid());

create policy "sessions: read own" on public.study_sessions
  for select to authenticated using (user_id = auth.uid());
create policy "sessions: insert own" on public.study_sessions
  for insert to authenticated with check (user_id = auth.uid() and public.is_active_user());

create policy "bookmarks: read own" on public.bookmarks
  for select to authenticated using (user_id = auth.uid());
create policy "bookmarks: insert own" on public.bookmarks
  for insert to authenticated with check (user_id = auth.uid() and public.is_active_user());
create policy "bookmarks: update own" on public.bookmarks
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "bookmarks: delete own" on public.bookmarks
  for delete to authenticated using (user_id = auth.uid());

create policy "assistant: read own" on public.assistant_messages
  for select to authenticated using (user_id = auth.uid());
create policy "assistant: delete own" on public.assistant_messages
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.exam_attempts, public.attempt_answers, public.slide_progress,
  public.study_sessions, public.bookmarks, public.assistant_messages from anon;
grant select, insert, delete on public.slide_progress to authenticated;
grant select, insert on public.study_sessions to authenticated;
grant select, insert, update, delete on public.bookmarks to authenticated;
grant select, delete on public.assistant_messages to authenticated;
revoke update on public.slide_progress, public.study_sessions from authenticated;
revoke insert, update on public.assistant_messages from authenticated;

-- ───────────────────────── Server-only tables ─────────────────────────
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.admin_audit_log enable row level security;
create policy "audit: admins read" on public.admin_audit_log
  for select to authenticated using (public.is_admin());
revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;

create table public.rate_limit_hits (
  id bigint generated always as identity primary key,
  key text not null,
  created_at timestamptz not null default now()
);
create index on public.rate_limit_hits (key, created_at desc);
alter table public.rate_limit_hits enable row level security;
revoke all on public.rate_limit_hits from anon, authenticated;

create table public.tts_cache (
  hash text primary key,
  storage_path text not null,
  provider text not null,
  voice text not null,
  created_at timestamptz not null default now()
);
alter table public.tts_cache enable row level security;
revoke all on public.tts_cache from anon, authenticated;

-- ───────────────────────── Storage ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('slides', 'slides', false, 5242880, array['image/webp', 'image/png', 'image/jpeg']),
  ('audio', 'audio', false, 10485760, array['audio/mpeg'])
on conflict (id) do nothing;

create policy "slides bucket: active users read" on storage.objects
  for select to authenticated using (bucket_id = 'slides' and public.is_active_user());
create policy "audio bucket: active users read" on storage.objects
  for select to authenticated using (bucket_id = 'audio' and public.is_active_user());
-- No insert/update/delete policies: only the service role writes to storage.
