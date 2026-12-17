# Crystal People Lite

Monthly performance check-ins for a 20-person team. A manager scores each employee from 1 to 5 on
**Output Quality**, **Attendance** and **Teamwork** and writes a comment. Each employee sees their
history as a timeline.

Stack: React 19 + Vite + TypeScript, Tailwind CSS, Supabase (Postgres), and a free LLM (Groq or Gemini) for the AI review coach.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in Supabase values, or leave empty for demo mode
npm run dev
```

Sign in with `manager` / `crystal123`, or with any employee's first name in lowercase (e.g. `aarav`)
and the same password. The login page has one-click demo accounts.

**Demo mode:** if `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` aren't set, the app stores reviews in
the browser's localStorage, seeded with sample history, and shows a yellow banner. Use it to try the
app without a database.

## Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql), then [`supabase/seed.sql`](supabase/seed.sql)
   (sample history for six employees, August to November 2026).
   If you created the table before the AI coach existed, also run
   [`supabase/migrations/002_ai_coach.sql`](supabase/migrations/002_ai_coach.sql). Reviews still save without it,
   but the coach's results aren't stored.
3. Copy **Project URL** and the **anon public** key from *Project Settings → API* into `.env.local`.

`seed.sql` is generated from `src/lib/sampleReviews.ts` with `npm run seed:sql`.

## Data model

One row per employee per month in `public.reviews`:

| column | type | notes |
|---|---|---|
| `id` | uuid | primary key |
| `employee_id`, `manager_id` | text | IDs of the hardcoded users in `src/lib/users.ts` |
| `review_month` | date | always the 1st of the month |
| `output_quality`, `attendance`, `teamwork` | smallint | `check (between 1 and 5)` |
| `comment` | text | must not be blank |
| `created_at`, `updated_at` | timestamptz | |

`unique (employee_id, review_month)` enforces one review per month. Submitting again for the same month
updates the existing review (upsert). The overall score is the average of the three, calculated in the app.

## What's built

- **Login:** hardcoded users. The session is kept in localStorage, and routes are guarded by role.
- **Manager dashboard:** team list with search, latest score per person and progress for this month;
  a review form (month picker, three 1–5 scores, comment) that creates or updates; history with edit and delete.
- **Employee dashboard:** latest overall and per-dimension scores with change since the previous month,
  plus a timeline of every review with the manager's comment.

## AI review coach

**The problem it solves:** monthly reviews fail when the written feedback is vague ("Good job") or doesn't
match the scores (Teamwork 2/5 with no explanation). The employee is left with nothing to act on.

**What it does:** when the manager clicks **Check & submit**, the draft (scores, comment, and the
employee's last four reviews) goes to an LLM, which runs five checks on the *feedback*, never the scores:

| Check | Fails when… |
|---|---|
| Matches the scores | a 1–2 score isn't explained, or the comment contradicts a score |
| Specific | there's no concrete example from this month (generic or gibberish text) |
| Clear next step | a score is 3 or below with no actionable next step |
| Follows up | an issue from an earlier review isn't mentioned |
| Respectful tone | the criticism is personal, harsh or vague |

A clean draft is saved straight away. Otherwise the coach shows what to fix and a suggested rewrite that
keeps the manager's facts and **never invents new ones**: any detail only the manager knows is left as a
`[placeholder]`, and the form won't submit until each one is filled in. The manager can always
**Submit anyway**. The coach advises and never blocks: if it's down or slow, the review saves without it.

**Measuring it:** each review stores the coach's verdict on the first draft and on the submitted text,
plus whether the rewrite was used. The manager sidebar shows "AI coach checked N reviews, flagged X, and
Y were improved before sending".

**Setup:** add one free key to `.env.local` (and to Vercel's environment variables when deploying):

```
GROQ_API_KEY=...      # https://console.groq.com/keys  (default model llama-3.3-70b-versatile)
# or
GEMINI_API_KEY=...    # https://aistudio.google.com/apikey  (default model gemini-2.5-flash)
AI_MODEL=             # optional override
```

These have no `VITE_` prefix, so they stay on the server. The coach runs in
[`api/review-coach.ts`](api/review-coach.ts), a Vercel serverless function. Locally, `npm run dev` serves
the same file through a small Vite plugin in `vite.config.ts`, so the frontend and the API start together.
The server builds the prompt, validates input, enforces the JSON shape, and works out the verdict itself
rather than trusting the model's.

## Security notes (prototype)

There is no real authentication, so the browser talks to Supabase with the public anon key and the RLS
policies allow the anon role to read and write `reviews`. Anyone holding the anon key could read or
change any review. For production: use Supabase Auth, store the role on the user, and restrict policies
so that employees can only `select` their own rows and only managers can write.

## Deploy

Vercel: import the repo, set the two `VITE_` env vars plus `GROQ_API_KEY` (or `GEMINI_API_KEY`), and
deploy. Vercel serves `api/` as serverless functions. `vercel.json` rewrites every other path to
`index.html` so client-side routes work.
