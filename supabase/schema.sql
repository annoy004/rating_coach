-- Crystal People Lite: schema
-- Run in the Supabase SQL editor (Dashboard → SQL → New query).

create table if not exists public.reviews (
  id              uuid primary key default gen_random_uuid(),
  employee_id     text not null,
  manager_id      text not null,
  review_month    date not null check (extract(day from review_month) = 1),
  output_quality  smallint not null check (output_quality between 1 and 5),
  attendance      smallint not null check (attendance between 1 and 5),
  teamwork        smallint not null check (teamwork between 1 and 5),
  comment         text not null check (length(trim(comment)) > 0),
  -- AI review coach outcome (see migrations/002_ai_coach.sql)
  ai_first_verdict   text check (ai_first_verdict in ('ready', 'needs_work')),
  ai_final_verdict   text check (ai_final_verdict in ('ready', 'needs_work')),
  ai_suggestion_used boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- one review per employee per month
  unique (employee_id, review_month)
);

create index if not exists reviews_employee_month_idx
  on public.reviews (employee_id, review_month desc);

-- Users are hardcoded in the app (no Supabase Auth), so requests arrive with the
-- anon key and RLS cannot tell users apart. These policies let the anon role use
-- the table. That's fine for a prototype; see README → "Security notes".
alter table public.reviews enable row level security;

drop policy if exists "anon read reviews" on public.reviews;
create policy "anon read reviews" on public.reviews
  for select to anon using (true);

drop policy if exists "anon insert reviews" on public.reviews;
create policy "anon insert reviews" on public.reviews
  for insert to anon with check (true);

drop policy if exists "anon update reviews" on public.reviews;
create policy "anon update reviews" on public.reviews
  for update to anon using (true) with check (true);

drop policy if exists "anon delete reviews" on public.reviews;
create policy "anon delete reviews" on public.reviews
  for delete to anon using (true);

-- ------------------------------------------------------------------ AI growth summaries
-- (also in migrations/003_growth_summaries.sql for databases created before it)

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
