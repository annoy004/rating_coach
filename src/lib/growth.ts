// Client for the AI growth summary (/api/growth-summary). Shapes mirror api/growth-summary.ts.
//
// Summaries are saved in Supabase (table growth_summaries, supabase/migrations/003_growth_summaries.sql),
// keyed by the employee and a signature of the reviews they were written from. So the summary is the same
// on every device, survives clearing the browser, and the AI is only called when a review is added,
// edited or deleted. Older summaries stay in the table as history.
//
// Without Supabase (demo mode), or before the migration has been run, summaries are kept in the browser.
import { supabase } from './reviews.ts'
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

const TABLE = 'growth_summaries'

/** Changes whenever a review is added, edited or deleted. */
const rawSignature = (reviews: Review[]) =>
  reviews
    .map((r) => `${r.id}:${r.updated_at}`)
    .sort()
    .join('|')

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// ---------------------------------------------------------------- browser copy

// A copy in the browser lets the card render instantly on a repeat visit, before Supabase answers.
// It is also the only store in demo mode or when the table doesn't exist yet.
const LOCAL_PREFIX = 'cpl.growth.v1.'

const local = {
  get(employeeId: string, sig: string): GrowthSummary | null {
    try {
      const hit = JSON.parse(localStorage.getItem(LOCAL_PREFIX + employeeId) ?? 'null') as
        | { sig: string; summary: GrowthSummary }
        | null
      return hit?.sig === sig ? hit.summary : null
    } catch {
      return null
    }
  },
  put(employeeId: string, sig: string, summary: GrowthSummary) {
    try {
      localStorage.setItem(LOCAL_PREFIX + employeeId, JSON.stringify({ sig, summary }))
    } catch {
      // Storage full or blocked: nothing to do, Supabase still has it.
    }
  },
}

// ---------------------------------------------------------------- Supabase

/** Set once we learn the table is missing, so we stop asking and fall back to the browser copy. */
let tableMissing = false

function handleDbError(message: string, action: string) {
  if (/growth_summaries/.test(message) && /(find|exist|schema cache)/i.test(message)) {
    tableMissing = true
    console.warn('Run supabase/migrations/003_growth_summaries.sql to save growth summaries in Supabase.', message)
  } else {
    console.warn(`Couldn't ${action} the growth summary in Supabase.`, message)
  }
}

const db = {
  enabled: () => supabase !== null && !tableMissing,

  async get(employeeId: string, signature: string): Promise<GrowthSummary | null> {
    const { data, error } = await supabase!
      .from(TABLE)
      .select('summary')
      .eq('employee_id', employeeId)
      .eq('reviews_signature', signature)
      .maybeSingle()
    if (error) {
      handleDbError(error.message, 'read')
      return null
    }
    return (data?.summary as GrowthSummary | undefined) ?? null
  },

  async put(employeeId: string, signature: string, summary: GrowthSummary) {
    const { error } = await supabase!
      .from(TABLE)
      .upsert(
        { employee_id: employeeId, reviews_signature: signature, summary, updated_at: new Date().toISOString() },
        { onConflict: 'employee_id,reviews_signature' },
      )
    if (error) handleDbError(error.message, 'save')
  },
}

// ---------------------------------------------------------------- public API

/** The summary already in this browser for exactly these reviews, for an instant first render. */
export function cachedGrowthSummary(employeeId: string, reviews: Review[]): GrowthSummary | null {
  return local.get(employeeId, rawSignature(reviews))
}

async function generate(employee: { name: string; title: string }, reviews: Review[]): Promise<GrowthSummary> {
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
  return data
}

/** One request per employee + reviews at a time (React's dev mode runs effects twice). */
const inFlight = new Map<string, Promise<GrowthSummary>>()

/**
 * The saved summary for these reviews, or a new one from the AI (then saved) if there is none yet.
 * `refresh` always asks the AI again and replaces the saved one.
 */
export function getGrowthSummary(
  employee: { id: string; name: string; title: string },
  reviews: Review[],
  { refresh = false } = {},
): Promise<GrowthSummary> {
  const raw = rawSignature(reviews)
  const key = `${employee.id}#${raw}#${refresh}`
  const pending = inFlight.get(key)
  if (pending) return pending

  const request = (async () => {
    const signature = await sha256(raw)

    if (!refresh) {
      if (db.enabled()) {
        const saved = await db.get(employee.id, signature)
        if (saved) {
          local.put(employee.id, raw, saved)
          return saved
        }
      }
      // Demo mode or no table yet: the browser copy is the only store.
      if (!db.enabled()) {
        const cached = local.get(employee.id, raw)
        if (cached) return cached
      }
    }

    const summary = await generate(employee, reviews)
    local.put(employee.id, raw, summary)
    if (db.enabled()) await db.put(employee.id, signature, summary)
    return summary
  })().finally(() => inFlight.delete(key))

  inFlight.set(key, request)
  return request
}
