-- Crystal People Lite: record what the AI review coach said about each review.
-- Run once in the Supabase SQL editor (safe to re-run).
--   ai_first_verdict   → the coach's verdict on the manager's first draft
--   ai_final_verdict   → the verdict on the text that was actually submitted
--   ai_suggestion_used → the manager applied the coach's rewrite
-- "Improved by the coach" = first verdict 'needs_work' and final verdict 'ready'.

alter table public.reviews
  add column if not exists ai_first_verdict text
    check (ai_first_verdict in ('ready', 'needs_work')),
  add column if not exists ai_final_verdict text
    check (ai_final_verdict in ('ready', 'needs_work')),
  add column if not exists ai_suggestion_used boolean not null default false;
