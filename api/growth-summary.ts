// AI growth summary: a serverless function (Vercel `/api/growth-summary`, and the Vite dev server locally).
//
// An employee's full review history goes to the LLM, which writes a short, supportive summary for the
// employee: the pattern across all months, what is going well, and 1–2 areas to focus on next, each with
// a concrete next step. Score trends are calculated here, not by the model, and given to it as facts, so
// the summary can't misread the numbers. It may only use what the manager actually wrote.
// Provider selection, retries and error handling live in ./_llm.ts.

import {
  DIMS,
  DIM_LABEL,
  aiError,
  clip,
  complete,
  extractJson,
  formatMonth,
  isMonth,
  isScore,
  json,
  provider,
  readJson,
  scoreLine,
  type Dim,
  type Provider,
  type Scores,
} from './_llm.js'

interface MonthReview extends Scores {
  review_month: string
  comment: string
}

interface GrowthRequest {
  employee: { name: string; title: string }
  /** Oldest first after parsing. */
  reviews: MonthReview[]
}

export interface GrowthPoint {
  title: string
  detail: string
}

export interface FocusArea {
  title: string
  why: string
  next_step: string
}

export type Trend = 'improving' | 'steady' | 'declining' | 'mixed'

export interface GrowthSummary {
  headline: string
  trend: Trend
  strengths: GrowthPoint[]
  focus_areas: FocusArea[]
  based_on: { reviews: number; from: string; to: string }
  provider: string
  model: string
}

const MAX_REVIEWS = 12

// ------------------------------------------------------------------ facts we compute ourselves

const avg = (r: Scores) => (r.output_quality + r.attendance + r.teamwork) / 3
const round1 = (n: number) => Math.round(n * 10) / 10

/** Overall direction from the first to the latest review, judged on the average of the three scores. */
function overallTrend(reviews: MonthReview[]): Trend {
  const first = avg(reviews[0])
  const last = avg(reviews[reviews.length - 1])
  const dimChanges = DIMS.map((d) => reviews[reviews.length - 1][d] - reviews[0][d])
  const ups = dimChanges.filter((c) => c > 0).length
  const downs = dimChanges.filter((c) => c < 0).length
  if (ups > 0 && downs > 0 && Math.abs(last - first) < 0.5) return 'mixed'
  if (last - first >= 0.3) return 'improving'
  if (first - last >= 0.3) return 'declining'
  return 'steady'
}

function factsBlock(reviews: MonthReview[], trend: Trend) {
  const first = reviews[0]
  const last = reviews[reviews.length - 1]
  const lines = DIMS.map((d: Dim) => {
    const values = reviews.map((r) => r[d])
    const change = last[d] - first[d]
    const mean = round1(values.reduce((s, v) => s + v, 0) / values.length)
    return `- ${DIM_LABEL[d]}: ${values.join(' → ')} (average ${mean}, ${change === 0 ? 'no change' : `${change > 0 ? '+' : ''}${change}`} from first to latest)`
  })
  return `Overall average: ${round1(avg(first))} in ${formatMonth(first.review_month)} → ${round1(avg(last))} in ${formatMonth(last.review_month)}. Overall trend: ${trend}.
${lines.join('\n')}`
}

// ------------------------------------------------------------------ prompt

const SYSTEM_PROMPT = `You write a short growth summary for an employee at Crystal Group, a cold-chain logistics company.
You are given every monthly review their manager wrote: three scores (Output Quality, Attendance, Teamwork, each 1–5: 1 Poor, 2 Below expectations, 3 Meets expectations, 4 Exceeds, 5 Outstanding) and the manager's comment.
The employee reads this summary on their own dashboard. Its job is to show the PATTERN across all months, which no single review shows, and to make clear what to focus on next.

Rules:
- Address the employee as "you". Be warm, direct and specific. No generic motivation ("keep up the great work", "you've got this").
- Use ONLY what the reviews say. Every point must be traceable to the scores or to the manager's words, and should name the month(s) it comes from, e.g. "In September and October your manager noted…".
- Never invent events, numbers, causes, targets, techniques or advice the manager did not give. A next step either repeats advice the manager actually wrote, or, when the reviews give none, asks the employee to talk to their manager about that specific area (e.g. "Ask your manager what reaching a 5 in Output Quality would look like.").
- If a score dropped and that month's comment does not explain why (or the comment is unclear or not real words), say the reason wasn't explained and make the next step "ask your manager"; never guess the cause.
- The score facts are calculated for you and are correct. Do not recompute them, and never contradict them.
- An issue is RESOLVED if a later review says it improved. A resolved issue is progress (it can be a strength); never make it a focus area and never repeat its old advice. Likewise, a score that has already recovered to 4 or 5 is not a focus area.
- Never judge personality, never compare with other people, and never mention pay, promotion or HR action.

Write:
- "headline": one sentence, at most 25 words, describing the overall pattern (e.g. "Your teamwork has climbed steadily since August, while attendance has been the one area that keeps coming up.").
- "strengths": 1 or 2 items. "title": at most 6 words. "detail": one sentence with the evidence and month(s).
- "focus_areas": 1 or 2 items, most important first, chosen from issues the manager raised that are still open, or from the lowest or falling scores. "title": at most 6 words. "why": one sentence with the evidence and month(s). "next_step": one sentence starting with a verb, something the employee can do next month.

Respond with JSON only, in exactly this shape:
{"headline": string, "strengths": [{"title": string, "detail": string}], "focus_areas": [{"title": string, "why": string, "next_step": string}]}`

function userPrompt(r: GrowthRequest, trend: Trend) {
  const reviews = r.reviews
    .map((h) => `- ${formatMonth(h.review_month)}: ${scoreLine(h)}. Manager's comment: "${h.comment}"`)
    .join('\n')
  return `Employee: ${r.employee.name}${r.employee.title ? `, ${r.employee.title}` : ''}

SCORE FACTS (calculated, correct)
${factsBlock(r.reviews, trend)}

REVIEWS (oldest first)
${reviews}`
}

// ------------------------------------------------------------------ validation

function parseRequest(body: unknown): GrowthRequest | string {
  const b = body as Partial<GrowthRequest> | null
  if (!b || typeof b !== 'object') return 'Body must be JSON.'
  const reviews = (Array.isArray(b.reviews) ? b.reviews : [])
    .filter((h) => h && isMonth(h.review_month) && DIMS.every((d) => isScore(h[d])))
    .map((h) => ({
      review_month: h.review_month,
      output_quality: h.output_quality,
      attendance: h.attendance,
      teamwork: h.teamwork,
      comment: clip(h.comment, 800).trim(),
    }))
    .sort((a, z) => a.review_month.localeCompare(z.review_month))
    .slice(-MAX_REVIEWS)
  if (reviews.length < 2) return 'At least two reviews are needed to find a pattern.'
  return {
    employee: { name: clip(b.employee?.name, 80) || 'the employee', title: clip(b.employee?.title, 80) },
    reviews,
  }
}

function points<T>(value: unknown, map: (x: Record<string, unknown>) => T | null): T[] {
  return (Array.isArray(value) ? value : [])
    .map((x) => (x && typeof x === 'object' ? map(x as Record<string, unknown>) : null))
    .filter((x): x is T => x !== null)
    .slice(0, 2)
}

/** Never trust the model's shape: keep only well-formed points, cap lengths, and require a focus area. */
function normalise(raw: string, r: GrowthRequest, trend: Trend, p: Provider): GrowthSummary {
  const out = extractJson(raw) as { headline?: unknown; strengths?: unknown; focus_areas?: unknown }

  const strengths = points<GrowthPoint>(out.strengths, (x) => {
    const title = clip(x.title, 60).trim()
    const detail = clip(x.detail, 280).trim()
    return title && detail ? { title, detail } : null
  })
  const focus_areas = points<FocusArea>(out.focus_areas, (x) => {
    const title = clip(x.title, 60).trim()
    const why = clip(x.why, 280).trim()
    const next_step = clip(x.next_step, 280).trim()
    return title && why && next_step ? { title, why, next_step } : null
  })
  const headline = clip(out.headline, 240).trim()
  if (!headline || focus_areas.length === 0) throw new Error('The AI reply was missing the headline or focus areas.')

  return {
    headline,
    trend,
    strengths,
    focus_areas,
    based_on: {
      reviews: r.reviews.length,
      from: r.reviews[0].review_month,
      to: r.reviews[r.reviews.length - 1].review_month,
    },
    provider: p.name,
    model: p.model,
  }
}

// ------------------------------------------------------------------ handlers

/** Lets the UI know whether the summary is switched on. */
export function GET(): Response {
  const p = provider()
  return json({ configured: !!p, provider: p?.name ?? null, model: p?.model ?? null })
}

export async function POST(request: Request): Promise<Response> {
  const p = provider()
  if (!p) return json({ error: 'AI is not configured. Set GROQ_API_KEY or GEMINI_API_KEY.' }, 503)

  const body = await readJson(request)
  if (body === undefined) return json({ error: 'Body must be JSON.' }, 400)
  const parsed = parseRequest(body)
  if (typeof parsed === 'string') return json({ error: parsed }, 400)

  const trend = overallTrend(parsed.reviews)
  try {
    const raw = await complete(p, SYSTEM_PROMPT, userPrompt(parsed, trend))
    return json(normalise(raw, parsed, trend, p))
  } catch (e) {
    return aiError(e, 'growth-summary')
  }
}
