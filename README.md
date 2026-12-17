# Crystal People Lite: monthly check-ins with an AI review coach

A small internal tool for monthly performance check-ins for a team of 20.
A **manager** scores each person from 1 to 5 on **Output Quality**, **Attendance** and **Teamwork** and writes
feedback. Each **employee** sees their scores and feedback as a timeline.

The AI feature is a **review coach**. Before a review is saved, it checks whether the written feedback is
specific, fair and consistent with the scores, and helps the manager fix it.

**Stack:** React 19 · Vite · TypeScript · Tailwind CSS · Supabase (Postgres) · Groq (free LLM API) · Vercel

![Manager dashboard](docs/screenshots/manager-dashboard.png)

---

## Contents

1. [What it does](#what-it-does)
2. [The AI review coach](#the-ai-review-coach)
3. [Screenshots](#screenshots)
4. [Quick start (5 minutes)](#quick-start-5-minutes)
5. [Full setup guide](#full-setup-guide)
6. [How to use it](#how-to-use-it)
7. [How it works](#how-it-works)
8. [Project structure](#project-structure)
9. [Security notes and limitations](#security-notes-and-limitations)
10. [Why AI was used this way, and what's next](#why-ai-was-used-this-way-and-whats-next)

---

## What it does

| For the **manager** | For the **employee** |
|---|---|
| See the whole team and how many people are reviewed this month | See their latest overall score and the change since last month |
| Filter the team by **To do** / **Done**, search, and step through people with ← → | See a card for each score with a small trend line |
| Score 1–5 on three dimensions and write a comment | See a chart of their overall score month by month |
| **AI coach** checks the feedback before it's saved | Read every review in a clean timeline with the manager's comments |
| Edit or delete past reviews (one review per person per month) | |

It works on phone, tablet and desktop. On small screens the team list opens as a panel that slides up
from the bottom.

## The AI review coach

### The problem
Performance reviews usually fail in the comment box, not the score. *"Good job."* next to a
Teamwork score of 2 tells the employee nothing: what went wrong, or what to do next. Over 20 people
every month, rushed feedback like that is the norm.

### What the coach does
When the manager clicks **✨ Check & submit**, the draft (three scores, the comment, and the employee's
last four reviews) goes to an LLM that runs five checks **on the feedback, never on the scores**:

| Check | It flags… |
|---|---|
| **Matches the scores** | a score of 1–2 that isn't explained, or a comment that contradicts a score |
| **Specific** | generic praise ("good job", "keep it up") or gibberish with no concrete example |
| **Clear next step** | a score of 3 or below with nothing the employee can act on |
| **Follows up on past feedback** | an issue raised in an earlier month that's silently dropped |
| **Respectful tone** | harsh, sarcastic or personal criticism |

![AI review coach](docs/screenshots/ai-coach.png)

Then:
- **All good?** The review saves straight away ("AI coach: ready to send").
- **Something to fix?** The coach lists the issues and suggests a rewrite. **It never invents facts.**
  Anything only the manager knows becomes a highlighted `[placeholder]`, such as
  `[one example of a missed handover]`. **Use this rewrite** puts the cursor on the first one, and the form won't
  submit until every placeholder is filled in.
- **The manager stays in charge.** **Submit anyway** is always there, the AI never changes a score, and if
  the AI is down or rate-limited the review still saves.

### Measuring whether it helps
Every review records the coach's verdict on the **first draft**, the verdict on the **submitted text**, and
whether the **rewrite was used**. The manager sidebar sums this up as:
> *AI coach checked 12 reviews, flagged 7, and 5 were improved before sending.*

### Example results (real model output)
| Draft | Verdict | What it caught |
|---|---|---|
| Teamwork 2, comment "Good job." | Needs work | Low Teamwork not explained, generic comment, no next step, a September issue not followed up |
| 5/5/4 with "Zero temperature excursions… mentoring two new associates" | ✅ Ready | Nothing to fix |
| Output Quality 1, comment "JIAENFRA. FAINF AEIFA" | Needs work | "The comment looks like placeholder text, not feedback." |
| Attendance 3, comment never mentions attendance | Needs work | Attendance needs a next step and a follow-up on September's lateness |

## Screenshots

| Login | Employee dashboard |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Employee dashboard](docs/screenshots/employee-dashboard.png) |

**Employee timeline**

![Employee timeline](docs/screenshots/employee-timeline.png)

**On a phone**

| Manager | Choose an employee | Employee |
|---|---|---|
| <img src="docs/screenshots/mobile-manager.png" width="260" alt="Manager on mobile"> | <img src="docs/screenshots/mobile-team-sheet.png" width="260" alt="Team picker on mobile"> | <img src="docs/screenshots/mobile-employee.png" width="260" alt="Employee on mobile"> |

---

## Quick start (5 minutes)

You need **Node.js 20+** (check with `node -v`).

```bash
git clone https://github.com/annoy004/rating_coach.git
cd rating_coach
npm install
npm run dev
```

Open **http://localhost:5173** and sign in with:

| Role | Username | Password |
|---|---|---|
| Manager | `manager` | `crystal123` |
| Employee | an employee's first name in lowercase, e.g. `aarav`, `diya`, `rohan` | `crystal123` |

The login page also has one-click demo account buttons.

> **No setup needed to try it.** Without Supabase keys the app runs in **demo mode** (yellow banner):
> reviews are saved in your browser and sample history is preloaded. Without an AI key the form shows
> **"AI coach off"** and saves reviews normally. Follow the guide below to turn both on.

`npm run dev` starts **both the frontend and the AI backend**: the `/api` functions run inside the
Vite dev server.

---

## Full setup guide

### Step 1: Supabase (the database)

1. Create a free project at **[supabase.com](https://supabase.com)**: click **New project**, choose a name and a region
   near you, and wait about a minute.
2. Open **SQL Editor → New query**, then paste and **Run** each file in this order:
   1. [`supabase/schema.sql`](supabase/schema.sql) creates the `reviews` table, its rules and access policies
   2. [`supabase/seed.sql`](supabase/seed.sql) adds 20 sample reviews (August–November 2026)
   3. [`supabase/migrations/002_ai_coach.sql`](supabase/migrations/002_ai_coach.sql) adds the AI coach columns
      (only needed if you created the table before this file existed; safe to run again)
3. Go to **Project Settings → API Keys** and copy the **Project URL** and the **anon / publishable** key.
   ⚠️ Never use the `service_role` / secret key in this app.

### Step 2: Groq (the free AI)

1. Sign in at **[console.groq.com](https://console.groq.com)**. It's free, with no card needed.
2. Go to **API Keys → Create API Key** and copy it (it starts with `gsk_`; it's shown only once).

> Make sure it's **Groq** with a *q*, not Grok. Google **Gemini** also works: get a key at
> [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and set `GEMINI_API_KEY` instead.

### Step 3: Environment variables

```bash
cp .env.example .env.local
```

Then fill in `.env.local`:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...

GROQ_API_KEY=gsk_...          # server-side only: no VITE_ prefix, never sent to the browser
# GEMINI_API_KEY=...          # alternative to Groq
# AI_MODEL=openai/gpt-oss-20b # optional model override
```

Restart `npm run dev`. The demo banner disappears and the form shows **"AI coach on"**.
`.env.local` is git-ignored, so your keys never get committed.

### Step 4: Deploy to Vercel

1. Push the repo to GitHub, then go to **[vercel.com](https://vercel.com) → Add New → Project → Import** it.
   Vercel detects Vite automatically.
2. Under **Environment Variables**, add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `GROQ_API_KEY`.
3. Click **Deploy**. Vercel serves `api/review-coach.ts` as a serverless function, and `vercel.json` sends every
   other path to the React app.

### Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Frontend and AI API at http://localhost:5173 |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the production build (frontend only) |
| `npm run lint` | Lint with oxlint |
| `npm run seed:sql` | Regenerate `supabase/seed.sql` from `src/lib/sampleReviews.ts` |

---

## How to use it

### As a manager
1. Sign in as `manager`.
2. Pick someone from the team list. On a phone, tap **Team**. **To do** shows who still needs a review
   this month.
3. Choose the **month** (defaults to this month), click a score from **1 to 5** for each dimension, and write a
   comment with at least one concrete example.
4. Click **✨ Check & submit**.
   - If the coach says **Ready to send**, it's saved.
   - Otherwise, read its notes. Either **edit** your comment and click **Check & submit** again, or click
     **Use this rewrite**, fill in the highlighted `[placeholders]`, and submit, or click **Submit anyway**.
5. Use **← →** to move to the next person. To change an older review, click ✏️ in the history (or pick
   that month). 🗑 deletes a review after you confirm.

**Score guide:** 1 Poor · 2 Below expectations · 3 Meets expectations · 4 Exceeds · 5 Outstanding

### As an employee
1. Sign in with your first name (e.g. `diya`).
2. The top shows your latest overall score, the change since last month, and your all-time average.
3. Each score card shows its trend. Hover or tap the chart to see any month's three scores.
4. Scroll the **timeline** to read every review and the manager's feedback.

---

## How it works

```
Browser (React + Vite)
  ├─ Supabase JS ──────────────►  Supabase Postgres: public.reviews (one row per employee per month)
  └─ POST /api/review-coach ──►  Serverless function (Vercel; the Vite dev server locally)
                                    ├─ validates input, builds the prompt with the review history
                                    ├─ calls Groq (openai/gpt-oss-120b) or Gemini in JSON mode
                                    └─ normalises the reply and works out the verdict itself
```

### Data model: `public.reviews`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | primary key |
| `employee_id`, `manager_id` | text | IDs of the hardcoded users in `src/lib/users.ts` |
| `review_month` | date | always the 1st of the month |
| `output_quality`, `attendance`, `teamwork` | smallint | `check (between 1 and 5)` |
| `comment` | text | must not be blank |
| `ai_first_verdict`, `ai_final_verdict` | text | `ready` / `needs_work`: the coach on the first draft and on the submitted text |
| `ai_suggestion_used` | boolean | the manager applied the coach's rewrite |
| `created_at`, `updated_at` | timestamptz | |

`unique (employee_id, review_month)` allows one review per month. Saving again for the same month updates it
(upsert). The overall score is the average of the three, calculated in the app.

### AI design choices
- **Key stays on the server.** The browser only calls `/api/review-coach`, and the LLM key has no `VITE_` prefix.
- **Grounded in data.** The prompt includes the real scores and the employee's last four reviews, so the coach
  can catch an issue that was dropped.
- **Doesn't trust the model.** The server validates the input, extracts and checks the JSON, fills in any
  missing checks, and decides `ready` / `needs_work` from the checks itself.
- **No invented facts.** The rules say only the manager's words and scores are facts about this month.
  Earlier reviews are referred to by month, and unknown details become `[placeholders]`, which the UI blocks
  until they're filled in.
- **Never a gate.** A timeout, rate limit or bad reply just means the review saves without a check. On a 429
  the server waits the time the provider asks for and retries once. (Groq's free tier allows 8,000
  tokens per minute, about 5 checks.)
- **Tuned on real cases.** The prompt was adjusted after real outputs showed problems: presenting an
  earlier month's issue as this month's, flagging issues already marked resolved, and confusing generic
  praise with gibberish.

---

## Project structure

```
api/
  review-coach.ts          AI coach serverless function (prompt, providers, validation, retry)
src/
  pages/
    Login.tsx              split-screen login with demo accounts
    ManagerDashboard.tsx   team list / mobile panel, employee header, history
    EmployeeDashboard.tsx  summary, score cards, trend chart, timeline
  components/
    ReviewForm.tsx         scoring form and AI coach panel
    TrendChart.tsx         SVG line chart (hover/tap tooltip) and sparklines
    ui.tsx, icons.tsx      shared UI pieces
  lib/
    reviews.ts             Supabase access (with a localStorage demo mode)
    coach.ts               client for /api/review-coach
    users.ts               the 21 hardcoded users
    session.tsx            sign-in state
    types.ts, sampleReviews.ts
supabase/
  schema.sql, seed.sql, migrations/002_ai_coach.sql
vite.config.ts             also serves /api/* locally during `npm run dev`
docs/screenshots/          images used in this README
```

---

## Security notes and limitations

- **No real login (by design for this prototype).** Users are hardcoded, so the browser uses the public anon
  key and the database access rules allow it to read and write `reviews`. Anyone with the anon key could edit
  any review. **For production:** use Supabase Auth, store each user's role, let employees `select`
  only their own rows, and let only managers write.
- **The AI can still be wrong.** It's an assistant: the manager reviews every suggestion, and
  "Submit anyway" is always available. LLM output varies a little from run to run.
- **Free-tier limits.** About 5 checks a minute on Groq's free plan. That's fine for one manager, but a
  bigger team would need a paid tier.

---

## Why AI was used this way, and what's next

**Why a review coach?** The tool's job is feedback, and feedback quality is where monthly reviews break
down. An AI that improves the comment *at the moment it's written* changes what the employee actually
receives. A chatbot or a summary bolted on afterwards wouldn't. The coach is grounded in the real scores
and history (it catches "you raised this in September and dropped it"), it can't change scores (avoiding AI
judging people), it never invents facts, and its impact is measured (first-draft vs submitted verdicts).

**With more time:**
- **Growth summary for employees:** an AI-written summary of patterns across all of an employee's reviews,
  with one or two focus areas.
- **Team insights for the manager:** flag falling trends and people whose feedback has been thin for months.
- **Real authentication and role-based access rules** in Supabase.
- **An evaluation set:** a fixed set of good and bad drafts run against the prompt in CI, to catch
  regressions when the prompt or model changes.
- **Streaming responses** and a per-manager rate limit.
