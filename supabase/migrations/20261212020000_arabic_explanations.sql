-- Arabic companions to the generated slide explanation (UI language = Arabic).
alter table public.slides add column if not exists exam_points_ar jsonb not null default '[]';
-- key_terms items may also carry "definition_ar"; no schema change needed (jsonb).
