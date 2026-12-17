// Team insights for the manager: who is trending down, and whose written feedback has been thin.
//
// These are plain rules on the saved reviews, not AI: a manager acting on "Aarav is trending down" needs
// numbers that are exact and explainable. The AI coach's verdicts feed in as one signal of thin feedback.
import { DIMENSIONS, formatMonth, overallScore, type Review } from './types.ts'

/** A comment shorter than this many words is too brief to be useful feedback. */
export const MIN_WORDS = 8
/** Overall drop between the last two reviews that counts as trending down. */
const OVERALL_DROP = 0.5
/** Drop in a single score between the last two reviews that counts as trending down. */
const DIMENSION_DROP = 2

export interface TrendingDown {
  employeeId: string
  /** Size of the drop, used to sort the worst first. */
  severity: number
  reasons: string[]
  /** Overall scores, oldest first, for a sparkline. */
  overall: number[]
}

export interface ThinFeedback {
  employeeId: string
  /** The thin review to open in the form, the most recent one first. */
  review: Review
  reasons: string[]
  thinCount: number
  recentCount: number
}

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length

const month = (r: Review) => formatMonth(r.review_month).split(' ')[0]
const fmt = (n: number) => n.toFixed(1).replace(/\.0$/, '')

/** Why a single review's comment is thin, or [] if it's fine. */
export function thinReasons(r: Review): string[] {
  const reasons: string[] = []
  const words = wordCount(r.comment)
  if (words < MIN_WORDS) reasons.push(`${month(r)}'s comment is only ${words} word${words === 1 ? '' : 's'}`)
  if (r.ai_final_verdict === 'needs_work') reasons.push(`the AI coach flagged ${month(r)}'s comment and it was sent anyway`)
  const unexplained = DIMENSIONS.filter((d) => r[d.key] <= 2).map((d) => d.label)
  // Short-ish comment next to a low score: a 1 or 2 needs explaining (the same rule the AI coach uses).
  if (unexplained.length && words >= MIN_WORDS && words < MIN_WORDS * 2)
    reasons.push(`low ${unexplained.join(' and ')} score with little explanation`)
  return reasons
}

/** @param reviews one employee's reviews, newest first */
export function trendingDown(employeeId: string, reviews: Review[]): TrendingDown | null {
  if (reviews.length < 2) return null
  const [latest, previous] = reviews
  const reasons: string[] = []
  let severity = 0

  const drop = overallScore(previous) - overallScore(latest)
  if (drop >= OVERALL_DROP) {
    reasons.push(`Overall ${fmt(overallScore(previous))} → ${fmt(overallScore(latest))} since ${month(previous)}`)
    severity = drop
  }
  for (const d of DIMENSIONS) {
    const change = previous[d.key] - latest[d.key]
    if (change >= DIMENSION_DROP) {
      reasons.push(`${d.label} ${previous[d.key]} → ${latest[d.key]}`)
      severity = Math.max(severity, change / 3)
    }
  }
  // A slow slide: three reviews in a row, each lower overall than the one before.
  if (reasons.length === 0 && reviews.length >= 3) {
    const [a, b, c] = reviews.slice(0, 3).map(overallScore)
    if (a < b && b < c) {
      reasons.push(`Overall has slipped three reviews in a row (${fmt(c)} → ${fmt(b)} → ${fmt(a)})`)
      severity = (c - a) / 2
    }
  }
  if (reasons.length === 0) return null
  return { employeeId, severity, reasons, overall: [...reviews].reverse().map(overallScore) }
}

/** @param reviews one employee's reviews, newest first */
export function thinFeedback(employeeId: string, reviews: Review[]): ThinFeedback | null {
  const recent = reviews.slice(0, 3)
  const thin = recent.filter((r) => thinReasons(r).length > 0)
  // Flag when the latest review is thin, or when it's a pattern (2 of the last 3).
  const latestThin = recent[0] && thinReasons(recent[0]).length > 0
  if (!latestThin && thin.length < 2) return null
  const review = thin[0]
  const reasons = thinReasons(review)
  if (thin.length >= 2) reasons.push(`${thin.length} of the last ${recent.length} reviews were thin`)
  return { employeeId, review, reasons, thinCount: thin.length, recentCount: recent.length }
}

export function teamInsights(byEmployee: Map<string, Review[]>) {
  const down: TrendingDown[] = []
  const thin: ThinFeedback[] = []
  for (const [id, reviews] of byEmployee) {
    const t = trendingDown(id, reviews)
    if (t) down.push(t)
    const f = thinFeedback(id, reviews)
    if (f) thin.push(f)
  }
  down.sort((a, b) => b.severity - a.severity)
  thin.sort((a, b) => b.thinCount - a.thinCount || b.review.review_month.localeCompare(a.review.review_month))
  return { down, thin }
}
