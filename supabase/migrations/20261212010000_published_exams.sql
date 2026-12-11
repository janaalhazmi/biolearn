-- Official exams that administrators publish for all students.
create table public.published_exams (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 160),
  description text check (char_length(description) <= 1000),
  config jsonb not null,
  published boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.published_exams enable row level security;
create policy "published exams: active users read published" on public.published_exams
  for select to authenticated using (public.is_active_user() and (published or public.is_admin()));
revoke all on public.published_exams from anon, authenticated;
grant select (id, title, description, config, published, created_at) on public.published_exams to authenticated;
-- Writes happen only through admin server actions using the service role.

alter table public.exam_attempts add column if not exists published_exam_id uuid references public.published_exams (id) on delete set null;
