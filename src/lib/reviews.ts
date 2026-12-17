import { createClient } from '@supabase/supabase-js'
import { SAMPLE_REVIEWS } from './sampleReviews.ts'
import type { Review, ReviewInput } from './types.ts'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && anonKey ? createClient(url, anonKey) : null

/** True when no Supabase credentials are set: data lives in localStorage instead. */
export const isDemoMode = supabase === null

const TABLE = 'reviews'

// ---------------------------------------------------------------- public API

export async function listReviews(employeeId?: string): Promise<Review[]> {
  if (supabase) {
    let query = supabase.from(TABLE).select('*').order('review_month', { ascending: false })
    if (employeeId) query = query.eq('employee_id', employeeId)
    const { data, error } = await query
    if (error) throw new Error(error.message)
    return data as Review[]
  }
  const all = local.read()
  return (employeeId ? all.filter((r) => r.employee_id === employeeId) : all).sort((a, b) =>
    b.review_month.localeCompare(a.review_month),
  )
}

/** Creates the review, or updates it if this employee already has one for that month. */
export async function saveReview(input: ReviewInput): Promise<Review> {
  const now = new Date().toISOString()
  if (supabase) {
    const upsert = (row: Partial<ReviewInput>) =>
      supabase!
        .from(TABLE)
        .upsert({ ...row, updated_at: now }, { onConflict: 'employee_id,review_month' })
        .select()
        .single()
    let { data, error } = await upsert(input)
    // The AI columns come from supabase/migrations/002_ai_coach.sql. If that hasn't been run yet,
    // save the review without them rather than failing.
    if (error && /ai_(first_verdict|final_verdict|suggestion_used)/.test(error.message)) {
      console.warn('Run supabase/migrations/002_ai_coach.sql to store AI coach results.', error.message)
      const { ai_first_verdict: _a, ai_final_verdict: _b, ai_suggestion_used: _c, ...rest } = input
      ;({ data, error } = await upsert(rest))
    }
    if (error) throw new Error(error.message)
    return data as Review
  }
  const all = local.read()
  const existing = all.find(
    (r) => r.employee_id === input.employee_id && r.review_month === input.review_month,
  )
  const saved: Review = existing
    ? { ...existing, ...input, updated_at: now }
    : { ...input, id: crypto.randomUUID(), created_at: now, updated_at: now }
  local.write([saved, ...all.filter((r) => r.id !== saved.id)])
  return saved
}

export async function deleteReview(id: string): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from(TABLE).delete().eq('id', id)
    if (error) throw new Error(error.message)
    return
  }
  local.write(local.read().filter((r) => r.id !== id))
}

// ------------------------------------------------- demo mode (localStorage)

const STORAGE_KEY = 'cpl.reviews.v1'

const local = {
  read(): Review[] {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as Review[]
    const seeded: Review[] = SAMPLE_REVIEWS.map((r) => ({
      ...r,
      id: crypto.randomUUID(),
      updated_at: r.created_at,
    }))
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
    return seeded
  },
  write(reviews: Review[]) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews))
  },
}
