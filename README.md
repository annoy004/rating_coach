# Crystal People Lite

Monthly performance check-ins for a 20-person team. A manager scores each employee from 1 to 5 on
**Output Quality**, **Attendance** and **Teamwork** and writes a comment. Each employee sees their
history as a timeline.

Stack: React 19 + Vite + TypeScript, Tailwind CSS, Supabase (Postgres).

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

## Security notes (prototype)

There is no real authentication, so the browser talks to Supabase with the public anon key and the RLS
policies allow the anon role to read and write `reviews`. Anyone holding the anon key could read or
change any review. For production: use Supabase Auth, store the role on the user, and restrict policies
so that employees can only `select` their own rows and only managers can write.

## Deploy

Vercel: import the repo, set the two `VITE_` env vars, and deploy. `vercel.json` rewrites every path
to `index.html` so client-side routes work.
