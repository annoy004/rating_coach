# Crystal People Lite

**A monthly performance check-in tool for a team of 20 employees, with an AI coach that helps managers write better feedback.**

### 🔗 Live demo: **[rating-coach.vercel.app](https://rating-coach.vercel.app/)**

Sign in as **`manager`** or as an employee such as **`diya`**. The password is **`crystal123`** for every account.

![Manager dashboard](docs/screenshots/manager-dashboard.png)

---

## 📌 About the project

Crystal Group wanted a simple internal tool to run **monthly performance check-ins**.

- A **manager** reviews each of the 20 employees once a month. They give a score from **1 to 5** for
  **Output Quality**, **Attendance** and **Teamwork** and write a feedback comment.
- An **employee** signs in and sees a **timeline** of their own scores and feedback, so they can follow
  their progress month by month.

On top of this we added two AI features:
- **AI Review Coach (for the manager):** when a review is submitted, the AI checks the written feedback,
  flags vague or unfair comments, and suggests a better version before it reaches the employee.
- **AI Growth Summary (for the employee):** the AI reads all of an employee's reviews and explains the
  pattern across the months: what's going well, and 1–2 areas to focus on next, each with a next step.

The manager also gets **Team insights**: one screen showing who is **trending down** and whose written
**feedback has been thin**, with a one-click link to fix each one.

| | |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS |
| **Database** | Supabase (PostgreSQL) |
| **AI** | Groq free API (`openai/gpt-oss-120b`), with Google Gemini as an option |
| **Hosting** | Vercel (frontend and a serverless API function) |

---

## ✅ What we built

| Feature | What it does | How it helps |
|---|---|---|
| **Login** | Manager and employee accounts with one-click demo logins | Each person sees only their own screens |
| **Manager dashboard** | Team list with search, **To do / Done** filters, progress for the month and ← → navigation | The manager can see who's left and work through the team quickly |
| **Review form** | Score buttons (1–5) with labels, a month picker and a comment box. Create, update and delete reviews | One review per employee per month, edited in place |
| **AI Review Coach** | Checks the comment against the scores and past reviews, then suggests a rewrite | Employees get specific, fair feedback they can act on instead of "Good job." |
| **Team insights** | Lists who is trending down (with exactly which scores fell) and whose recent feedback was too thin, each with a one-click **Improve** | The manager spots problems early and fixes weak reviews without checking 20 people one by one |
| **Coach stats** | "AI coach checked N reviews, flagged X, and Y were improved" | Shows whether the AI is actually making reviews better |
| **AI Growth Summary** | Reads every review an employee has had and writes the overall pattern, strengths and 1–2 focus areas with a next step | The employee sees the big picture that no single monthly review shows, and knows what to work on |
| **Employee dashboard** | Latest score, change since last month, all-time average, a trend line for each score | The employee sees at a glance how they're doing |
| **Progress chart** | Overall score over time, with a tooltip on hover or tap | Makes trends easy to spot |
| **Feedback timeline** | Every past review with its scores and the manager's comment | A full history in one place |
| **Responsive design** | Works on phone, tablet and desktop. On a phone the team list slides up from the bottom | Managers can do reviews from anywhere |
| **Demo mode** | Runs without a database using browser storage and sample data | Anyone can try it in one command |

---

## 🚀 Setup guide

### What you need
- **Node.js 20 or newer.** Check with `node -v`; download it from [nodejs.org](https://nodejs.org).
- A free **[Supabase](https://supabase.com)** account (for the database).
- A free **[Groq](https://console.groq.com)** account (for the AI).

> 💡 Just want to look around? Do **Step 1** and **Step 5** only. The app runs in demo mode with sample data.

### Step 1: Download and install

```bash
git clone https://github.com/annoy004/rating_coach.git
cd rating_coach
npm install
```

### Step 2: Create the database in Supabase

1. Go to [supabase.com](https://supabase.com), click **New project**, give it a name and a password,
   and wait about a minute for it to be ready.
2. In the left menu, open **SQL Editor → New query**.
3. Paste in each of these files from the repo and click **Run**, one at a time, in this order:

   | File | What it does |
   |---|---|
   | [`supabase/schema.sql`](supabase/schema.sql) | Creates the `reviews` table and its rules |
   | [`supabase/seed.sql`](supabase/seed.sql) | Adds 20 sample reviews (August–November 2026) |
   | [`supabase/migrations/002_ai_coach.sql`](supabase/migrations/002_ai_coach.sql) | Adds the columns that store the AI coach results |
   | [`supabase/migrations/003_growth_summaries.sql`](supabase/migrations/003_growth_summaries.sql) | Creates the `growth_summaries` table that saves the AI growth summaries |

   The two migration files are already included in `schema.sql`. Run them only if your database was created
   before they existed. They're safe to run again.

4. Go to **Project Settings → API Keys** and copy:
   - the **Project URL**
   - the **anon / publishable** key (never the `service_role` secret key)

### Step 3: Get a free AI key from Groq

1. Sign in at [console.groq.com](https://console.groq.com). No credit card is needed.
2. Open **API Keys → Create API Key** and copy the key (it starts with `gsk_`).

### Step 4: Add your keys

Make a copy of the example settings file:

```bash
cp .env.example .env.local
```

Open `.env.local` and paste in your values:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
GROQ_API_KEY=your-groq-key
```

`.env.local` is never uploaded to GitHub. The Groq key is used only on the server, never in the browser.

### Step 5: Run the app

```bash
npm run dev
```

Open **http://localhost:5173**. This one command starts both the website and the AI backend.

### Step 6 (optional): Put it online with Vercel

1. Go to [vercel.com](https://vercel.com), click **Add New → Project**, and import this GitHub repo.
2. Under **Environment Variables**, add the same 3 keys from Step 4.
3. Click **Deploy**. Vercel gives you a public link.

---

## 📖 How to use it

### Signing in

All accounts use the password **`crystal123`**. You can also click a name under **Demo accounts** to fill it in.

| Role | Username |
|---|---|
| Manager | `manager` |
| Employee | the employee's first name in lowercase: `aarav`, `diya`, `rohan`, `ananya`, `kabir`… |

![Login page](docs/screenshots/login.png)

---

### 👩‍💼 As a manager

**1. Choose an employee.** The team list on the left shows everyone, with a ✓ for people already
reviewed this month. Use **To do** to see who's left, or the search box to find someone.

**2. Fill in the review.** Pick the month, click a score for each of the three areas, and write your
comment. The employee's past reviews are shown underneath, so you can check what you said last time.

![Manager dashboard](docs/screenshots/manager-dashboard.png)

**3. Click "✨ Check & submit".** The AI coach reads your comment:

- ✅ **Ready to send:** the review is saved straight away.
- ⚠️ **Needs work:** the coach explains what's missing and suggests a better comment. You can then:
  - **edit** your comment and check again,
  - click **Use this rewrite**, fill in the highlighted `[blanks]` with real details, and submit, or
  - click **Submit anyway**. You always make the final decision.

In this example the manager wrote only *"Good job."* next to a Teamwork score of 2. The coach points out
that the low score isn't explained, there's no example and no next step, and an issue from September
wasn't followed up:

![AI review coach](docs/screenshots/ai-coach.png)

**4. Move on.** Use the **← →** buttons to go to the next employee. To change an old review, click the ✏️ pencil icon on it
in the history. To delete one, click the 🗑 bin icon and confirm.

**5. Check Team insights.** Click the **Team insights** tab at the top. The red number shows how many
people need a look.

- **Trending down** lists anyone whose overall score fell by 0.5 or more since their last review, who had a
  single score fall by 2 or more, or whose overall score slipped three reviews in a row. Each person shows
  exactly what dropped (e.g. *Output Quality 5 → 1*) and a small trend line. Click the row to open them.
- **Thin feedback** lists recent reviews whose comment is under 8 words, was flagged by the AI coach and
  sent anyway, or gives a low score with little explanation. Click **Improve** to open that exact review
  in the form, rewrite it, and save. The flag disappears straight away.

![Team insights](docs/screenshots/team-insights.png)

**On a phone:** tap **Team** to open the employee list from the bottom of the screen.

| Review form on a phone | Choosing an employee | Team insights |
|---|---|---|
| <img src="docs/screenshots/mobile-manager.png" width="260" alt="Manager on mobile"> | <img src="docs/screenshots/mobile-team-sheet.png" width="260" alt="Team list on mobile"> | <img src="docs/screenshots/mobile-team-insights.png" width="260" alt="Team insights on mobile"> |

---

### 🧑‍💻 As an employee

**1. See your latest result.** The top card shows your overall score for the latest month, how it changed
since the month before, and your all-time average. Below it, each of the three scores has its own card
with a small trend line.

![Employee dashboard](docs/screenshots/employee-dashboard.png)

**2. Read your AI growth summary.** Under your scores, the AI explains the pattern across all your
reviews: an overall trend (**Improving**, **Steady**, **Declining** or **Mixed**), **what's going well**,
and 1–2 things to **focus on next**, each with a concrete **next step**. Every point names the month it
comes from, so you can check it against your timeline. It's saved, so it looks the same on every device, and it
updates by itself when a new review arrives. The ↻ button writes it again.

![AI growth summary](docs/screenshots/ai-growth-summary.png)

**3. Read your feedback.** Scroll down for the chart of your overall score (hover over or tap a point to
see that month) and the **timeline** of every review with your manager's comments.

![Employee timeline](docs/screenshots/employee-timeline.png)

**On a phone:**

| Your dashboard | Your growth summary |
|---|---|
| <img src="docs/screenshots/mobile-employee.png" width="280" alt="Employee on mobile"> | <img src="docs/screenshots/mobile-growth-summary.png" width="280" alt="Growth summary on mobile"> |

**Score guide:** 1 = Poor · 2 = Below expectations · 3 = Meets expectations · 4 = Exceeds · 5 = Outstanding

---

## 🤖 About the AI features

Both features run on the free Groq API through small serverless functions (`/api/review-coach` and
`/api/growth-summary`). They share one module (`api/_llm.ts`) for the provider, retries and error handling.

### 1. AI Review Coach (manager)

#### Why we used AI here
In performance reviews, the score is quick to give but the **comment is what actually helps the employee**,
and it's usually where reviews fall short: "Good job", "Keep it up", or nothing about a low score.
So we used AI **at the moment the manager writes feedback**, to improve what the employee receives.
A chatbot or summary added on later wouldn't do that.

#### What it checks
| Check | What it looks for |
|---|---|
| Matches the scores | Is a low score explained? Does the comment contradict a score? |
| Specific | Is there a real example, or only general praise? |
| Clear next step | For a score of 3 or below, does the employee know what to do next? |
| Follows up | Was an issue from an earlier month dropped without a mention? |
| Respectful tone | Is the comment free of harsh, sarcastic or personal remarks? |

#### How we kept it safe and reliable
- **It never changes scores.** It only reviews the written feedback.
- **It never makes up facts.** Anything only the manager knows becomes a `[blank]` to fill in, and the form
  won't submit until every blank is filled.
- **It's never in the way.** If the AI is slow, down or over its limit, the review still saves.
- **The key is kept on the server** (`/api/review-coach`), never in the browser.
- **The server checks the AI's answer** before showing it, and decides the final verdict itself.
- **We tested it on real cases**, such as vague praise, gibberish, a strong review and a dropped issue,
  and improved the prompt where it got things wrong.

### 2. AI Growth Summary (employee)

#### Why we used AI here
A monthly review only describes one month. The employee's real question is *"Am I getting better, and what
should I work on?"* Answering it means reading every review together, matching the scores to the comments,
and noticing which issues were fixed and which keep coming back. That's slow to do by hand and a good fit
for an AI.

#### What it writes
| Part | What it shows |
|---|---|
| Headline | One sentence describing the overall pattern |
| Trend | Improving, Steady, Declining or Mixed |
| What's going well | 1–2 strengths, each with the evidence and the month(s) |
| Focus next | 1–2 areas, why they matter (with months), and a concrete next step |

#### How we kept it safe and reliable
- **The numbers are calculated by our code, not the AI.** The server works out the trend and each score's
  change and gives them to the AI as facts, so it can't misread the scores.
- **It only uses what the manager wrote.** Every point has to name the month it comes from. If a score
  dropped and the comment doesn't say why, it says the reason wasn't explained and suggests asking the
  manager, instead of guessing.
- **It doesn't bring back fixed problems.** An issue that a later review says has improved counts as progress,
  not a focus area.
- **It's saved in the database.** Each summary is stored in Supabase (`growth_summaries`) together with a
  signature of the reviews it was written from. Every device shows the same summary, it survives clearing
  the browser, and the AI is only called again when a review is added, changed or deleted. Older summaries
  are kept as history.
- **It never gets in the way.** If the AI is off, the card is hidden. If the AI fails, the card shows the reason
  with a **Try again** button, and the rest of the dashboard works as normal.
- **We tested it on real employees**, including a strong performer, a teamwork issue the manager kept
  raising, and a sudden drop with an unclear comment, and tightened the prompt where it guessed.

### Why Team insights uses rules, not AI
"Aarav is trending down" is something a manager acts on, so it has to be **exact and explainable**. Team
insights uses clear rules on the saved scores and comments, and every flag says exactly which number
changed or what was missing. An AI could word it differently each time, or make a mistake about the
numbers. The AI still helps: a review the AI coach flagged but that was sent anyway counts as thin feedback.
The rules and their limits are all in `src/lib/insights.ts`, so they are easy to read and adjust.

---

## 🗂️ Project structure

```
api/review-coach.ts        AI review coach backend (serverless function)
api/growth-summary.ts      AI growth summary backend (serverless function)
api/_llm.ts                shared AI code: Groq / Gemini, retries, errors
src/pages/                 Login, ManagerDashboard, EmployeeDashboard
src/components/            ReviewForm (with the coach panel), GrowthSummaryCard, TeamInsights, TrendChart, shared UI
src/lib/                   database access, AI clients, team insight rules, users, sign-in state
supabase/                  schema.sql, seed.sql, migrations/
docs/screenshots/          images used in this README
```

**Database tables**
- **`reviews`:** one row per employee per month. It holds three scores (each 1–5, checked by the database),
  the comment, the manager's ID, and the AI coach's result (verdict on the first draft, verdict on the
  submitted text, and whether the rewrite was used).
- **`growth_summaries`:** the AI growth summaries. There's one row per employee per set of reviews, so a new or
  edited review gets a fresh summary and the older ones stay as history.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and the AI backend at http://localhost:5173 |
| `npm run build` | Checks types and makes a production build |
| `npm run lint` | Checks the code for problems |

---

## ⚠️ Limitations and what we'd improve next

**Current limitations**
- The free Groq plan allows about 5 AI calls per minute. Growth summaries are saved, so the AI only runs when reviews change.

**With more time we would add**
- **Automatic tests for the AI prompt,** so changing the prompt or model doesn't make results worse.
