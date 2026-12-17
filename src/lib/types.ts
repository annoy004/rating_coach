export const DIMENSIONS = [
  { key: 'output_quality', label: 'Output Quality' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'teamwork', label: 'Teamwork' },
] as const

export type DimensionKey = (typeof DIMENSIONS)[number]['key']

export interface ReviewInput {
  employee_id: string
  manager_id: string
  /** First day of the month, YYYY-MM-01 */
  review_month: string
  output_quality: number
  attendance: number
  teamwork: number
  comment: string
  /** AI review coach outcome: verdict on the first draft, on the submitted text, and whether its rewrite was used. */
  ai_first_verdict?: CoachVerdict | null
  ai_final_verdict?: CoachVerdict | null
  ai_suggestion_used?: boolean
}

export type CoachVerdict = 'ready' | 'needs_work'

export interface Review extends ReviewInput {
  id: string
  created_at: string
  updated_at: string
}

export function overallScore(r: Pick<Review, DimensionKey>): number {
  return Math.round(((r.output_quality + r.attendance + r.teamwork) / 3) * 10) / 10
}

/** "2026-11-01" → "November 2026" */
export function formatMonth(reviewMonth: string): string {
  const [y, m] = reviewMonth.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

/** Current month as YYYY-MM (the value format of <input type="month">) */
export function currentMonthValue(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
