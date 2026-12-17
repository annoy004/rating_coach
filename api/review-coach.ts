// AI review coach: a serverless function (Vercel `/api/review-coach`, and the Vite dev server locally).
//
// The manager's draft review (three 1–5 scores + comment) and the employee's recent reviews go to a free
// LLM, which checks the *feedback quality*: does the comment match the scores, is it specific and
// actionable, does it follow up on issues raised before? It never changes or suggests scores.
//
// Provider is picked from env (server-side only, never VITE_-prefixed):
//   GROQ_API_KEY    → Groq (OpenAI-compatible), default model llama-3.3-70b-versatile
//   GEMINI_API_KEY  → Google Gemini, default model gemini-2.5-flash
//   AI_MODEL        → optional model override

type Dim = 'output_quality' | 'attendance' | 'teamwork'
type Scores = Record<Dim, number>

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
const DIMS: Dim[] = ['output_quality', 'attendance', 'teamwork']
const DIM_LABEL: Record<Dim, string> = {
  output_quality: 'Output Quality',
  attendance: 'Attendance',
  teamwork: 'Teamwork',
}
const SCALE = ['', 'Poor', 'Below expectations', 'Meets expectations', 'Exceeds', 'Outstanding']

// ------------------------------------------------------------------ provider

interface Provider {
  name: 'groq' | 'gemini'
  model: string
  key: string
}

function provider(): Provider | null {
  const env = process.env
  if (env.GROQ_API_KEY) return { name: 'groq', key: env.GROQ_API_KEY, model: env.AI_MODEL || 'llama-3.3-70b-versatile' }
  if (env.GEMINI_API_KEY) return { name: 'gemini', key: env.GEMINI_API_KEY, model: env.AI_MODEL || 'gemini-2.5-flash' }
  return null
}

async function complete(p: Provider, system: string, user: string): Promise<string> {
  const signal = AbortSignal.timeout(20_000)

  if (p.name === 'groq') {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: { Authorization: `Bearer ${p.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: p.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
    if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`)
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    return data.choices?.[0]?.message?.content ?? ''
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.model)}:generateContent`,
    {
      method: 'POST',
      signal,
      headers: { 'x-goog-api-key': p.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    },
  )
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
  return data.candidates?.[0]?.content?.parts?.map((x) => x.text ?? '').join('') ?? ''
}

// ------------------------------------------------------------------ prompt

const SYSTEM_PROMPT = `You are a review coach for managers at Crystal Group, a cold-chain logistics company.
A manager has drafted a monthly performance review. Before it is shared with the employee, you check the QUALITY OF THE FEEDBACK.
You never change, question or suggest scores, and you never judge the employee. You only judge whether the written comment is useful and fair.

Scores use a 1–5 scale: 1 Poor, 2 Below expectations, 3 Meets expectations, 4 Exceeds, 5 Outstanding.

Run exactly these five checks, in this order:
1. "consistency": Does the comment agree with the scores? Warn if any dimension scored 1 or 2 is not addressed in the comment (low scores must be explained), or if the comment contradicts a score (praising an area scored low, criticising an area scored 5).
2. "specificity": Does the comment mention at least one concrete event, number or example from this month? Generic phrases like "good job" or "keep it up" fail. Gibberish or placeholder text fails, and you say so plainly.
3. "actionability": If any score is 3 or below, is there at least one clear next step the employee can act on? If all scores are 4 or 5, pass.
4. "follow_up": If a previous review raised a specific issue, does this comment say whether it improved? If there is no history, or no earlier issue, pass.
5. "tone": Is it respectful and about behaviour, not personality? Warn on harsh, vague or personal criticism.

Rules for messages: speak to the manager, one sentence, at most 25 words, and name the dimension or the earlier issue concretely. A passing check gets a short confirmation.

If any check is "warn", write "suggested_comment": a 2–4 sentence rewrite in the manager's voice, addressing the employee as "you".
- Keep every fact the manager wrote. NEVER invent events, numbers or details.
- Where a specific detail is needed and you do not have it, insert a short placeholder in square brackets, e.g. [one example of a late dispatch].
- Cover every dimension scored 3 or below, and mention any earlier issue from history.
If every check passes, "suggested_comment" is null.

"summary" is one short sentence for the manager, e.g. "Clear and specific. Ready to send." or "Teamwork is scored 2 but never explained."

Respond with JSON only, in exactly this shape:
{"summary": string, "checks": [{"type": "consistency"|"specificity"|"actionability"|"follow_up"|"tone", "status": "pass"|"warn", "message": string}], "suggested_comment": string | null}`

function formatMonth(m: string) {
  const [y, mo] = m.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

function scoreLine(s: Scores) {
  return DIMS.map((d) => `${DIM_LABEL[d]} ${s[d]}/5 (${SCALE[s[d]]})`).join(', ')
}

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

const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.slice(0, n) : '')
const isScore = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 5
const isMonth = (m: unknown): m is string => typeof m === 'string' && /^\d{4}-\d{2}-01$/.test(m)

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
  const json = raw.match(/\{[\s\S]*\}/)?.[0]
  if (!json) throw new Error('The AI returned no JSON.')
  const out = JSON.parse(json) as { summary?: unknown; checks?: unknown; suggested_comment?: unknown }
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

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

// ------------------------------------------------------------------ handlers

/** Lets the UI know whether the coach is switched on. */
export function GET(): Response {
  const p = provider()
  return json({ configured: !!p, provider: p?.name ?? null, model: p?.model ?? null })
}

export async function POST(request: Request): Promise<Response> {
  const p = provider()
  if (!p) return json({ error: 'AI coach is not configured. Set GROQ_API_KEY or GEMINI_API_KEY.' }, 503)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Body must be JSON.' }, 400)
  }
  const parsed = parseRequest(body)
  if (typeof parsed === 'string') return json({ error: parsed }, 400)

  try {
    const raw = await complete(p, SYSTEM_PROMPT, userPrompt(parsed))
    return json(normalise(raw, p))
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error('[review-coach]', message)
    return json({ error: message.includes('timeout') || message.includes('aborted') ? 'The AI took too long to answer.' : message }, 502)
  }
}
