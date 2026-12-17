// Shared LLM plumbing for the /api functions. The leading underscore keeps Vercel from deploying this file
// as an endpoint of its own.
//
// Provider is picked from env (server-side only, never VITE_-prefixed):
//   GROQ_API_KEY    → Groq (OpenAI-compatible), default model openai/gpt-oss-120b
//   GEMINI_API_KEY  → Google Gemini, default model gemini-2.5-flash
//   AI_MODEL        → optional model override

export type Dim = 'output_quality' | 'attendance' | 'teamwork'
export type Scores = Record<Dim, number>

export const DIMS: Dim[] = ['output_quality', 'attendance', 'teamwork']
export const DIM_LABEL: Record<Dim, string> = {
  output_quality: 'Output Quality',
  attendance: 'Attendance',
  teamwork: 'Teamwork',
}
export const SCALE = ['', 'Poor', 'Below expectations', 'Meets expectations', 'Exceeds', 'Outstanding']

// ------------------------------------------------------------------ provider

export interface Provider {
  name: 'groq' | 'gemini'
  model: string
  key: string
}

export function provider(): Provider | null {
  const env = process.env
  if (env.GROQ_API_KEY) return { name: 'groq', key: env.GROQ_API_KEY, model: env.AI_MODEL || 'openai/gpt-oss-120b' }
  if (env.GEMINI_API_KEY) return { name: 'gemini', key: env.GEMINI_API_KEY, model: env.AI_MODEL || 'gemini-2.5-flash' }
  return null
}

/** Thrown for provider failures; `message` is safe to show the user, `detail` goes to the server log. */
export class ProviderError extends Error {
  detail: string
  constructor(message: string, detail: string) {
    super(message)
    this.detail = detail
  }
}

/**
 * POST to the provider. Free tiers have per-minute limits (Groq: 8,000 tokens/min ≈ 5 calls), so on a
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

/** One JSON-mode completion. Returns the raw text of the model's reply. */
export async function complete(p: Provider, system: string, user: string): Promise<string> {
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

/** Pull the first JSON object out of a model reply. */
export function extractJson(raw: string): unknown {
  const json = raw.match(/\{[\s\S]*\}/)?.[0]
  if (!json) throw new Error('The AI returned no JSON.')
  return JSON.parse(json)
}

// ------------------------------------------------------------------ helpers

export function formatMonth(m: string) {
  const [y, mo] = m.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export function scoreLine(s: Scores) {
  return DIMS.map((d) => `${DIM_LABEL[d]} ${s[d]}/5 (${SCALE[s[d]]})`).join(', ')
}

export const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.slice(0, n) : '')
export const isScore = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 5
export const isMonth = (m: unknown): m is string => typeof m === 'string' && /^\d{4}-\d{2}-01$/.test(m)

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

/** Turn any failure during an AI call into a safe 502 response, logging the detail on the server. */
export function aiError(e: unknown, tag: string): Response {
  if (e instanceof ProviderError) {
    console.error(`[${tag}]`, e.detail)
    return json({ error: e.message }, 502)
  }
  const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
  console.error(`[${tag}]`, message)
  const timedOut = /timeout|abort/i.test(message)
  return json({ error: timedOut ? 'The AI took too long to answer.' : 'The AI reply could not be read.' }, 502)
}
