// Client for the AI review coach (/api/review-coach). Shapes mirror api/review-coach.ts.
import type { CoachVerdict, DimensionKey, Review } from './types.ts'

export type CheckType = 'consistency' | 'specificity' | 'actionability' | 'follow_up' | 'tone'

export interface CoachCheck {
  type: CheckType
  status: 'pass' | 'warn'
  message: string
}

export interface CoachResult {
  verdict: CoachVerdict
  summary: string
  checks: CoachCheck[]
  suggested_comment: string | null
  provider: string
  model: string
}

export const CHECK_LABELS: Record<CheckType, string> = {
  consistency: 'Matches the scores',
  specificity: 'Specific',
  actionability: 'Clear next step',
  follow_up: 'Follows up on past feedback',
  tone: 'Respectful tone',
}

export async function getCoachStatus(): Promise<{ configured: boolean; provider: string | null }> {
  try {
    const res = await fetch('/api/review-coach')
    if (!res.ok) return { configured: false, provider: null }
    const data = (await res.json()) as { configured?: boolean; provider?: string | null }
    return { configured: !!data.configured, provider: data.provider ?? null }
  } catch {
    return { configured: false, provider: null }
  }
}

export async function runCoach(input: {
  employee: { name: string; title: string }
  review_month: string
  scores: Record<DimensionKey, number>
  comment: string
  history: Review[]
}): Promise<CoachResult> {
  const res = await fetch('/api/review-coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...input,
      // Only earlier months, most recent first, and only the fields the coach needs.
      history: input.history
        .filter((r) => r.review_month < input.review_month)
        .slice(0, 4)
        .map(({ review_month, output_quality, attendance, teamwork, comment }) => ({
          review_month,
          output_quality,
          attendance,
          teamwork,
          comment,
        })),
    }),
  })
  const data = (await res.json().catch(() => ({}))) as CoachResult & { error?: string }
  if (!res.ok) throw new Error(data.error || `AI coach failed (${res.status})`)
  return data
}

/** Square-bracket placeholders the coach leaves for details only the manager knows. */
export const PLACEHOLDER = /\[[^\]\n]{2,80}\]/g
export const hasPlaceholders = (text: string) => new RegExp(PLACEHOLDER.source).test(text)
