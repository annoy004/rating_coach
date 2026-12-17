-- Crystal People Lite: store AI growth summaries so they're the same on every device and kept over time.
-- Run once in the Supabase SQL editor (safe to re-run). One row per employee per set of reviews: when a
-- review is added, edited or deleted, the next summary is a new row and the older ones stay as history.

create table if not exists public.growth_summaries (
  id                uuid primary key default gen_random_uuid(),
  employee_id       text not null,
  -- SHA-256 of the employee's reviews (id + updated_at) the summary was written from. A new or edited
  -- review changes it, which is how the app knows the summary is out of date.
  reviews_signature text not null,
  summary           jsonb not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (employee_id, reviews_signature)
);

create index if not exists growth_summaries_employee_idx
  on public.growth_summaries (employee_id, created_at desc);

-- Same open access as public.reviews: users are hardcoded and the app uses the anon key (see README).
alter table public.growth_summaries enable row level security;

drop policy if exists "anon read growth summaries" on public.growth_summaries;
create policy "anon read growth summaries" on public.growth_summaries
  for select to anon using (true);

drop policy if exists "anon insert growth summaries" on public.growth_summaries;
create policy "anon insert growth summaries" on public.growth_summaries
  for insert to anon with check (true);

drop policy if exists "anon update growth summaries" on public.growth_summaries;
create policy "anon update growth summaries" on public.growth_summaries
  for update to anon using (true) with check (true);
