// AI review coach: a serverless function (Vercel `/api/review-coach`, and the Vite dev server locally).
//
// The manager's draft review (three 1–5 scores + comment) and the employee's recent reviews go to a free
// LLM, which checks the *feedback quality*: does the comment match the scores, is it specific and
// actionable, does it follow up on issues raised before? It never changes or suggests scores.
//
// Provider is picked from env (server-side only, never VITE_-prefixed):
//   GROQ_API_KEY    → Groq (OpenAI-compatible), default model openai/gpt-oss-120b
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
  if (env.GROQ_API_KEY) return { name: 'groq', key: env.GROQ_API_KEY, model: env.AI_MODEL || 'openai/gpt-oss-120b' }
  if (env.GEMINI_API_KEY) return { name: 'gemini', key: env.GEMINI_API_KEY, model: env.AI_MODEL || 'gemini-2.5-flash' }
  return null
}

/** Thrown for provider failures; `message` is safe to show the manager, `detail` goes to the server log. */
class ProviderError extends Error {
  detail: string
  constructor(message: string, detail: string) {
    super(message)
    this.detail = detail
  }
}

/**
 * POST to the provider. Free tiers have per-minute limits (Groq: 8,000 tokens/min ≈ 5 checks), so on a
 * 429 wait for the time the provider asks for (up to 8 s) and try once more.
 */
async function post(url: string, headers: Record<string, string>, body: unknown, label: string): Promise<Response> {
  const deadline = Date.now() + 25_000
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(Math.max(1_000, deadline - Date.now())),
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) return res
    const text = (await res.text()).slice(0, 500)
    if (res.status === 429) {
      const wait =
        Number(res.headers.get('retry-after')) || Number(text.match(/try again in ([\d.]+)s/i)?.[1]) || 3
      if (attempt === 0 && wait <= 8 && Date.now() + wait * 1000 < deadline) {
        await new Promise((r) => setTimeout(r, wait * 1000 + 250))
        continue
      }
      throw new ProviderError('The free AI plan’s per-minute limit was reached. Try again in a few seconds.', `${label} 429: ${text}`)
    }
    if (res.status === 401 || res.status === 403)
      throw new ProviderError('The AI key was rejected. Check GROQ_API_KEY / GEMINI_API_KEY.', `${label} ${res.status}: ${text}`)
    if (res.status === 404 || /model/i.test(text))
      throw new ProviderError('The AI model is unavailable. Set AI_MODEL to a model your key can use.', `${label} ${res.status}: ${text}`)
    throw new ProviderError(`The AI service returned an error (${res.status}).`, `${label} ${res.status}: ${text}`)
  }
}

async function complete(p: Provider, system: string, user: string): Promise<string> {
  if (p.name === 'groq') {
    const res = await post(
      'https://api.groq.com/openai/v1/chat/completions',
      { Authorization: `Bearer ${p.key}` },
      {
        model: p.model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        // gpt-oss models think before answering. "medium" is noticeably more reliable at reading the
        // review history than "low" and still answers in a couple of seconds on Groq.
        ...(p.model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'medium' } : {}),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      },
      'Groq',
    )
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    return data.choices?.[0]?.message?.content ?? ''
  }

  const res = await post(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.model)}:generateContent`,
    { 'x-goog-api-key': p.key },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
    },
    'Gemini',
  )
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
    if (e instanceof ProviderError) {
      console.error('[review-coach]', e.detail)
      return json({ error: e.message }, 502)
    }
    const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    console.error('[review-coach]', message)
    const timedOut = /timeout|abort/i.test(message)
    return json({ error: timedOut ? 'The AI took too long to answer.' : 'The AI reply could not be read.' }, 502)
  }
}
