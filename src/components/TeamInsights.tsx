import type { ReactNode } from 'react'
import { MIN_WORDS, type ThinFeedback, type TrendingDown } from '../lib/insights.ts'
import { formatMonth } from '../lib/types.ts'
import { findUser } from '../lib/users.ts'
import { IconAlert, IconCheck, IconChevronRight, IconPencil } from './icons.tsx'
import { Sparkline } from './TrendChart.tsx'
import { Avatar, Card } from './ui.tsx'

/**
 * Manager's team insights: who is trending down, and whose written feedback has been thin. Each row opens
 * that employee (and, for thin feedback, the review to improve) in the review form.
 */
export function TeamInsights({
  down,
  thin,
  reviewedCount,
  onOpen,
}: {
  down: TrendingDown[]
  thin: ThinFeedback[]
  reviewedCount: number
  onOpen: (employeeId: string, reviewMonth?: string) => void
}) {
  return (
    <div className="space-y-4 sm:space-y-6">
      <Card className="p-4 sm:p-5">
        <h1 className="text-lg font-semibold sm:text-xl">Team insights</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Based on the reviews of {reviewedCount} people. Updates as soon as you save a review.
        </p>
        <dl className="mt-4 grid grid-cols-2 divide-x divide-slate-100 rounded-xl bg-slate-50 py-3 text-center">
          <Count label="Trending down" value={down.length} tone="rose" />
          <Count label="Thin feedback" value={thin.length} tone="amber" />
        </dl>
      </Card>

      <Section
        title="Trending down"
        hint="Overall score fell by 0.5 or more since the last review, a single score fell by 2 or more, or three reviews in a row each lower than the last."
        empty="Nobody's scores have dropped since their last review."
        count={down.length}
      >
        {down.map((d) => {
          const person = findUser(d.employeeId)
          if (!person) return null
          return (
            <Row key={d.employeeId} onClick={() => onOpen(d.employeeId)} label={`Open ${person.name}`}>
              <Avatar id={person.id} name={person.name} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{person.name}</span>
                  <span className="truncate text-xs text-slate-500">{person.title}</span>
                </div>
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {d.reasons.map((r) => (
                    <li key={r} className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-xs text-rose-800">
                      <span aria-hidden>↓</span> {r}
                    </li>
                  ))}
                </ul>
              </div>
              <span className="hidden sm:block">
                <Sparkline values={d.overall} />
              </span>
            </Row>
          )
        })}
      </Section>

      <Section
        title="Thin feedback"
        hint={`A comment under ${MIN_WORDS} words, one the AI coach flagged that was sent anyway, or a low score with little explanation. Flagged when it's the latest review, or 2 of the last 3.`}
        empty="Every recent review has enough written feedback."
        count={thin.length}
      >
        {thin.map((t) => {
          const person = findUser(t.employeeId)
          if (!person) return null
          return (
            <Row
              key={t.employeeId}
              onClick={() => onOpen(t.employeeId, t.review.review_month)}
              label={`Improve ${person.name}'s ${formatMonth(t.review.review_month)} review`}
              action={
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                  <IconPencil width={14} height={14} /> Improve
                </span>
              }
            >
              <Avatar id={person.id} name={person.name} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{person.name}</span>
                  <span className="text-xs text-slate-500">{formatMonth(t.review.review_month)}</span>
                </div>
                <p className="mt-1 truncate text-sm italic text-slate-500">“{t.review.comment}”</p>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {t.reasons.map((r) => (
                    <li key={r} className="rounded-md bg-amber-50 px-2 py-0.5 text-xs text-amber-900">
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </li>
                  ))}
                </ul>
              </div>
            </Row>
          )
        })}
      </Section>
    </div>
  )
}

function Count({ label, value, tone }: { label: string; value: number; tone: 'rose' | 'amber' }) {
  const color = value === 0 ? 'text-emerald-700' : tone === 'rose' ? 'text-rose-700' : 'text-amber-700'
  return (
    <div className="px-2">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{value}</dd>
    </div>
  )
}

function Section({
  title,
  hint,
  empty,
  count,
  children,
}: {
  title: string
  hint: string
  empty: string
  count: number
  children: ReactNode
}) {
  return (
    <section>
      <h2 className="flex items-baseline gap-2 text-sm font-semibold text-slate-700">
        {title} <span className="font-normal text-slate-400">{count}</span>
      </h2>
      <p className="mb-3 mt-0.5 text-xs text-slate-500">{hint}</p>
      {count === 0 ? (
        <div className="flex items-center gap-2 rounded-2xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
          <IconCheck width={16} height={16} className="text-emerald-600" /> {empty}
        </div>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">{children}</ul>
        </Card>
      )}
    </section>
  )
}

function Row({
  onClick,
  label,
  action,
  children,
}: {
  onClick: () => void
  label: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 sm:items-center sm:px-5"
      >
        {children}
        <span className="shrink-0 self-center">{action ?? <IconChevronRight width={18} height={18} className="text-slate-400" />}</span>
      </button>
    </li>
  )
}

/** Small banner for the review view: how many people need a look. */
export function InsightsBadge({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-1.5 text-[11px] font-semibold tabular-nums text-rose-700">
      <IconAlert width={11} height={11} /> {count}
    </span>
  )
}
