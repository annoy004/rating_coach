import type { ReviewInput } from './types.ts'

// Sample history so the employee timeline isn't empty on first run.
// Used by demo mode (no Supabase configured) and by scripts/gen-seed.ts → supabase/seed.sql.

type Row = [employee: string, month: string, oq: number, att: number, tw: number, comment: string]

const rows: Row[] = [
  ['e01', '2026-08', 3, 4, 3, 'Solid month overall. Temperature logs were complete but two handover notes were missing details for the night shift.'],
  ['e01', '2026-09', 4, 4, 3, 'Cleaner handovers this month. Still need to loop in the dispatch team earlier when a chamber goes out of range.'],
  ['e01', '2026-10', 4, 5, 4, 'Handled the Diwali volume spike well and stayed late to cover the reefer breakdown. Coordination with dispatch improved noticeably.'],
  ['e01', '2026-11', 5, 5, 4, 'Zero temperature excursions in your chambers this month. Great job mentoring the two new associates.'],

  ['e02', '2026-08', 4, 3, 4, 'Good planning on the Pune route. Late on three mornings, which delayed the first dispatch.'],
  ['e02', '2026-09', 4, 2, 4, 'Planning quality is strong, but attendance slipped further: five late arrivals and one unplanned leave. Let us talk about what is going on.'],
  ['e02', '2026-10', 4, 3, 5, 'Attendance improving after our talk. Helped Arjun rebuild the dispatch sheet, which saved the team hours.'],
  ['e02', '2026-11', 5, 4, 5, 'Excellent month. Route changes were communicated on time and attendance is back on track.'],

  ['e03', '2026-09', 3, 5, 2, 'Reliable and always on time. Repairs were completed but two vehicles came back with the same fault, and other technicians were not told about the workaround.'],
  ['e03', '2026-10', 3, 5, 2, 'Good job.'],
  ['e03', '2026-11', 4, 5, 3, 'Repeat faults dropped. Started documenting fixes in the shared log, keep that going and share it in the Monday huddle.'],

  ['e04', '2026-08', 5, 4, 4, 'Caught the mislabelled batch before it shipped, which avoided a customer complaint. Reports are thorough.'],
  ['e04', '2026-09', 5, 4, 3, 'Audit prep was excellent. A couple of teammates felt the feedback on their checklists was harsh; try framing it as suggestions.'],
  ['e04', '2026-10', 4, 4, 4, 'Steady month. The new sampling checklist is being adopted across both warehouses.'],
  ['e04', '2026-11', 5, 4, 4, 'Led the FSSAI audit walk-through with no major findings. Well done.'],

  ['e05', '2026-10', 2, 3, 3, 'Picking errors were higher than the team average (14 this month). Please use the scanner confirmation step every time.'],
  ['e05', '2026-11', 3, 4, 3, 'Picking errors down to 6. Keep going, and ask Aarav if anything in the scanner flow is unclear.'],

  ['e06', '2026-09', 4, 4, 4, 'Cycle counts done on schedule with accurate variance notes.'],
  ['e06', '2026-10', 4, 4, 5, 'Keep it up!'],
  ['e06', '2026-11', 4, 3, 4, 'Counts were accurate, but two of them were submitted late because of absences. Let me know early if you need cover.'],
]

export const SAMPLE_REVIEWS: (ReviewInput & { created_at: string })[] = rows.map(
  ([employee_id, month, output_quality, attendance, teamwork, comment]) => ({
    employee_id,
    manager_id: 'm01',
    review_month: `${month}-01`,
    output_quality,
    attendance,
    teamwork,
    comment,
    // Pretend each review was written on the 28th of its month.
    created_at: `${month}-28T10:00:00.000Z`,
  }),
)
