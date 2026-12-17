// Client for the AI growth summary (/api/growth-summary). Shapes mirror api/growth-summary.ts.
import type { Review } from './types.ts'

export interface GrowthSummary {
  headline: string
  trend: 'improving' | 'steady' | 'declining' | 'mixed'
  strengths: { title: string; detail: string }[]
  focus_areas: { title: string; why: string; next_step: string }[]
  based_on: { reviews: number; from: string; to: string }
  provider: string
  model: string
}

/** Thrown when the server has no AI key, so the UI can hide the card instead of showing an error. */
export class AiNotConfigured extends Error {}

const CACHE_PREFIX = 'cpl.growth.v1.'

/**
 * A summary only changes when a review is added, edited or deleted, so it is cached in the browser
 * against a signature of the reviews. This keeps page loads instant and the free AI plan's
 * per-minute limit for real changes.
 */
const signature = (reviews: Review[]) =>
  reviews
    .map((r) => `${r.id}:${r.updated_at}`)
    .sort()
    .join('|')

function readCache(employeeId: string, sig: string): GrowthSummary | null {
  try {
    const hit = JSON.parse(localStorage.getItem(CACHE_PREFIX + employeeId) ?? 'null') as
      | { sig: string; summary: GrowthSummary }
      | null
    return hit?.sig === sig ? hit.summary : null
  } catch {
    return null
  }
}

/** One request per signature at a time (React's dev mode runs effects twice). */
const inFlight = new Map<string, Promise<GrowthSummary>>()

export function cachedGrowthSummary(employeeId: string, reviews: Review[]): GrowthSummary | null {
  return readCache(employeeId, signature(reviews))
}

export function getGrowthSummary(
  employee: { id: string; name: string; title: string },
  reviews: Review[],
  { refresh = false } = {},
): Promise<GrowthSummary> {
  const sig = signature(reviews)
  if (!refresh) {
    const cached = readCache(employee.id, sig)
    if (cached) return Promise.resolve(cached)
  }
  const key = `${employee.id}#${sig}#${refresh}`
  const pending = inFlight.get(key)
  if (pending) return pending

  const request = (async () => {
    const res = await fetch('/api/growth-summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee: { name: employee.name, title: employee.title },
        reviews: reviews.map(({ review_month, output_quality, attendance, teamwork, comment }) => ({
          review_month,
          output_quality,
          attendance,
          teamwork,
          comment,
        })),
      }),
    })
    // In production a missing /api route returns the SPA's HTML, so treat anything non-JSON as "off".
    const data = (await res.json().catch(() => null)) as (GrowthSummary & { error?: string }) | null
    if (res.status === 503 || res.status === 404 || data === null) throw new AiNotConfigured()
    if (!res.ok) throw new Error(data.error || `AI summary failed (${res.status})`)
    try {
      localStorage.setItem(CACHE_PREFIX + employee.id, JSON.stringify({ sig, summary: data }))
    } catch {
      // Storage full or blocked: the summary still shows, it just won't be cached.
    }
    return data
  })().finally(() => inFlight.delete(key))

  inFlight.set(key, request)
  return request
}
