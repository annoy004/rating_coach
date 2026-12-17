// AI review coach: a serverless function (Vercel `/api/review-coach`, and the Vite dev server locally).
//
// The manager's draft review (three 1–5 scores + comment) and the employee's recent reviews go to a free
// LLM, which checks the *feedback quality*: does the comment match the scores, is it specific and
// actionable, does it follow up on issues raised before? It never changes or suggests scores.
// Provider selection, retries and error handling live in ./_llm.ts.

import {
  DIMS,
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
  type Provider,
  type Scores,
} from './_llm.js'

interface PastReview extends Scores {
  review_month: string
  comment: string
}

interface CoachRequest {
  employee: { name: string; title: string }
  review_month: string
  scores: Scores
  comment: string
  history: PastReview[]
}

export type CheckType = 'consistency' | 'specificity' | 'actionability' | 'follow_up' | 'tone'

export interface CoachCheck {
  type: CheckType
  status: 'pass' | 'warn'
  message: string
}

export interface CoachResult {
  verdict: 'ready' | 'needs_work'
  summary: string
  checks: CoachCheck[]
  suggested_comment: string | null
  provider: string
  model: string
}

const CHECK_TYPES: CheckType[] = ['consistency', 'specificity', 'actionability', 'follow_up', 'tone']

// ------------------------------------------------------------------ prompt

const SYSTEM_PROMPT = `You are a review coach for managers at Crystal Group, a cold-chain logistics company.
A manager has drafted a monthly performance review. Before it is shared with the employee, you check the QUALITY OF THE FEEDBACK.
You never change, question or suggest scores, and you never judge the employee. You only judge whether the written comment is useful and fair.

Scores use a 1–5 scale: 1 Poor, 2 Below expectations, 3 Meets expectations, 4 Exceeds, 5 Outstanding.

Run exactly these five checks, in this order:
1. "consistency": Does the comment agree with the scores? Warn if any dimension scored 1 or 2 is not addressed in the comment (low scores must be explained), or if the comment contradicts a score (praising an area scored low, criticising an area scored 5).
2. "specificity": Does the comment mention at least one concrete event, number or example from this month? Generic praise like "good job" or "keep it up" fails: say it is generic and what kind of example to add. Only if the comment is gibberish or keyboard mashing (not real words), say "The comment looks like placeholder text, not feedback."
3. "actionability": If any score is 3 or below, is there at least one clear next step the employee can act on? If all scores are 4 or 5, pass.
4. "follow_up": If a previous review raised an open issue, does this comment say whether it improved? An open issue is a problem or improvement area the employee was asked to work on (e.g. "late on three mornings", "loop in dispatch earlier"). Praise, or something the earlier review already called improved or resolved, is NOT an open issue. An issue raised in one earlier review is RESOLVED if a later review says it improved (e.g. September says "loop in dispatch earlier", October says "coordination with dispatch improved"): then it is not open. If there is no history or no open issue, pass.
5. "tone": Is it respectful and about behaviour, not personality? Warn only on harsh, sarcastic or personal criticism. Gibberish or a too-short comment is NOT a tone problem; pass tone in that case.

Rules for messages: speak to the manager, one sentence, at most 25 words, and name the dimension or the earlier issue concretely. A passing check gets a short confirmation.

If any check is "warn", write "suggested_comment": a 2–4 sentence rewrite in the manager's voice, addressing the employee as "you".
The only facts you know about THIS month are the scores and the words the manager wrote. Everything else is unknown to you.
- Keep every fact the manager wrote. Do NOT invent events, causes, numbers, targets or advice details about this month.
- Wherever a detail about this month is needed, insert a short placeholder in square brackets saying what is needed, e.g. [one example of a missed handover this month] or [what to do differently next month].
- Earlier reviews describe EARLIER months only. Never present them as happening this month. Refer to them by month and leave progress as a placeholder, e.g. "In September we talked about sharing workarounds with the team; [has this improved?]".
- Cover every dimension scored 3 or below.
If every check passes, "suggested_comment" is null.

"summary" is one short sentence for the manager, e.g. "Clear and specific. Ready to send." or "Teamwork is scored 2 but never explained."

Respond with JSON only, in exactly this shape:
{"summary": string, "checks": [{"type": "consistency"|"specificity"|"actionability"|"follow_up"|"tone", "status": "pass"|"warn", "message": string}], "suggested_comment": string | null}`

function userPrompt(r: CoachRequest) {
  const history = r.history.length
    ? r.history.map((h) => `- ${formatMonth(h.review_month)}: ${scoreLine(h)}. Comment: "${h.comment}"`).join('\n')
    : '(no earlier reviews)'
  return `Employee: ${r.employee.name}, ${r.employee.title}
Review month: ${formatMonth(r.review_month)}

DRAFT REVIEW
Scores: ${scoreLine(r.scores)}
Comment: "${r.comment}"

EARLIER REVIEWS (most recent first)
${history}`
}

// ------------------------------------------------------------------ validation

function parseRequest(body: unknown): CoachRequest | string {
  const b = body as Partial<CoachRequest> | null
  if (!b || typeof b !== 'object') return 'Body must be JSON.'
  if (!b.scores || !DIMS.every((d) => isScore(b.scores![d]))) return 'All three scores must be whole numbers from 1 to 5.'
  if (!isMonth(b.review_month)) return 'review_month must look like 2026-12-01.'
  const comment = clip(b.comment, 2000).trim()
  if (!comment) return 'Comment is empty.'
  const history = (Array.isArray(b.history) ? b.history : [])
    .filter((h) => h && isMonth(h.review_month) && DIMS.every((d) => isScore(h[d])))
    .slice(0, 6)
    .map((h) => ({ ...h, comment: clip(h.comment, 600) }))
  return {
    employee: { name: clip(b.employee?.name, 80) || 'the employee', title: clip(b.employee?.title, 80) },
    review_month: b.review_month,
    scores: b.scores,
    comment,
    history,
  }
}

/** Never trust the model's shape: keep known checks, fill gaps, and derive the verdict ourselves. */
function normalise(raw: string, p: Provider): CoachResult {
  const out = extractJson(raw) as { summary?: unknown; checks?: unknown; suggested_comment?: unknown }
  const given = Array.isArray(out.checks) ? (out.checks as Partial<CoachCheck>[]) : []

  const checks: CoachCheck[] = CHECK_TYPES.map((type) => {
    const c = given.find((x) => x?.type === type)
    return {
      type,
      status: c?.status === 'warn' ? 'warn' : 'pass',
      message: clip(c?.message, 240) || (c?.status === 'warn' ? 'Needs attention.' : 'Looks fine.'),
    }
  })
  const verdict = checks.some((c) => c.status === 'warn') ? 'needs_work' : 'ready'
  const suggestion = verdict === 'needs_work' ? clip(out.suggested_comment, 1200).trim() || null : null

  return {
    verdict,
    summary: clip(out.summary, 200) || (verdict === 'ready' ? 'Ready to send.' : 'A few things could be clearer.'),
    checks,
    suggested_comment: suggestion,
    provider: p.name,
    model: p.model,
  }
}

// ------------------------------------------------------------------ handlers

/** Lets the UI know whether the coach is switched on. */
export function GET(): Response {
  const p = provider()
  return json({ configured: !!p, provider: p?.name ?? null, model: p?.model ?? null })
}

export async function POST(request: Request): Promise<Response> {
  const p = provider()
  if (!p) return json({ error: 'AI coach is not configured. Set GROQ_API_KEY or GEMINI_API_KEY.' }, 503)

  const body = await readJson(request)
  if (body === undefined) return json({ error: 'Body must be JSON.' }, 400)
  const parsed = parseRequest(body)
  if (typeof parsed === 'string') return json({ error: parsed }, 400)

  try {
    const raw = await complete(p, SYSTEM_PROMPT, userPrompt(parsed))
    return json(normalise(raw, p))
  } catch (e) {
    return aiError(e, 'review-coach')
  }
}
