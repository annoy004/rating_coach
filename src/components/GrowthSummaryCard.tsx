import { useEffect, useState } from 'react'
import { AiNotConfigured, cachedGrowthSummary, getGrowthSummary, type GrowthSummary } from '../lib/growth.ts'
import { formatMonth, type Review } from '../lib/types.ts'
import type { User } from '../lib/users.ts'
import { IconAlert, IconArrowRight, IconCheck, IconRefresh, IconSparkle, IconTarget } from './icons.tsx'
import { Card } from './ui.tsx'

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; summary: GrowthSummary }
  | { kind: 'error'; message: string }
  | { kind: 'off' }

const TREND: Record<GrowthSummary['trend'], { label: string; arrow: string; className: string }> = {
  improving: { label: 'Improving', arrow: '↑', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  steady: { label: 'Steady', arrow: '→', className: 'bg-slate-100 text-slate-700 ring-slate-500/20' },
  declining: { label: 'Declining', arrow: '↓', className: 'bg-rose-50 text-rose-700 ring-rose-600/20' },
  mixed: { label: 'Mixed', arrow: '↕', className: 'bg-amber-50 text-amber-800 ring-amber-600/20' },
}

function TrendBadge({ trend, className = '' }: { trend: GrowthSummary['trend']; className?: string }) {
  return (
    <span
      className={`items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TREND[trend].className} ${className}`}
    >
      <span aria-hidden>{TREND[trend].arrow}</span> {TREND[trend].label}
    </span>
  )
}

const shortMonth = (m: string) => {
  const [month, year] = formatMonth(m).split(' ')
  return `${month.slice(0, 3)} ${year}`
}

/**
 * AI growth summary for the employee: the pattern across all their reviews, what's going well, and 1–2
 * areas to focus on next. Needs at least two reviews. Hidden when the server has no AI key.
 */
export function GrowthSummaryCard({ employee, reviews }: { employee: User; reviews: Review[] }) {
  const [state, setState] = useState<State>(() => {
    const cached = cachedGrowthSummary(employee.id, reviews)
    return cached ? { kind: 'ready', summary: cached } : { kind: 'loading' }
  })

  const load = (refresh: boolean) => {
    setState({ kind: 'loading' })
    getGrowthSummary(employee, reviews, { refresh })
      .then((summary) => setState({ kind: 'ready', summary }))
      .catch((e: Error) =>
        setState(e instanceof AiNotConfigured ? { kind: 'off' } : { kind: 'error', message: e.message }),
      )
  }

  useEffect(() => {
    let alive = true
    getGrowthSummary(employee, reviews)
      .then((summary) => alive && setState({ kind: 'ready', summary }))
      .catch((e: Error) => {
        if (alive) setState(e instanceof AiNotConfigured ? { kind: 'off' } : { kind: 'error', message: e.message })
      })
    return () => {
      alive = false
    }
  }, [employee, reviews])

  if (state.kind === 'off') return null

  const summary = state.kind === 'ready' ? state.summary : null

  return (
    <Card className="overflow-hidden">
      <header className="flex items-start justify-between gap-3 border-b border-violet-100 bg-gradient-to-r from-violet-50 via-white to-white px-4 py-3 sm:items-center sm:px-5">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
            <IconSparkle width={16} height={16} />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold leading-tight">Your growth summary</h2>
            <p className="text-xs text-slate-500">
              {summary
                ? `AI summary of your ${summary.based_on.reviews} reviews · ${shortMonth(summary.based_on.from)} – ${shortMonth(summary.based_on.to)}`
                : `AI summary of your ${reviews.length} reviews`}
            </p>
            {summary && <TrendBadge trend={summary.trend} className="mt-1.5 inline-flex sm:hidden" />}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {summary && <TrendBadge trend={summary.trend} className="hidden sm:inline-flex" />}
          <button
            type="button"
            onClick={() => load(true)}
            disabled={state.kind === 'loading'}
            title="Write the summary again"
            aria-label="Refresh growth summary"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
          >
            <IconRefresh width={16} height={16} className={state.kind === 'loading' ? 'animate-spin' : ''} />
          </button>
        </div>
      </header>

      <div className="p-4 sm:p-5">
        {state.kind === 'loading' && (
          <div aria-live="polite">
            <p className="text-sm text-violet-700">Reading your reviews…</p>
            <div className="mt-3 space-y-2">
              <div className="h-4 w-11/12 animate-pulse rounded bg-slate-200/80" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/80" />
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {[0, 1].map((i) => (
                <div key={i} className="space-y-2">
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-200/80" />
                  <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                </div>
              ))}
            </div>
          </div>
        )}

        {state.kind === 'error' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            <span className="flex items-start gap-2">
              <IconAlert width={16} height={16} className="mt-0.5 shrink-0" />
              Couldn't write your summary right now. {state.message}
            </span>
            <button
              type="button"
              onClick={() => load(true)}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
            >
              Try again
            </button>
          </div>
        )}

        {summary && (
          <>
            <p className="text-base font-medium leading-snug text-slate-800 sm:text-lg">{summary.headline}</p>

            <div className="mt-5 grid gap-5 md:grid-cols-2 md:gap-6">
              {summary.strengths.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-700">What's going well</h3>
                  <ul className="mt-2.5 space-y-3">
                    {summary.strengths.map((s, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                          <IconCheck width={14} height={14} />
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{s.title}</p>
                          <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{s.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-brand-700">Focus next</h3>
                <ol className="mt-2.5 space-y-3">
                  {summary.focus_areas.map((f, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                        {summary.focus_areas.length > 1 ? (
                          <span className="text-xs font-semibold">{i + 1}</span>
                        ) : (
                          <IconTarget width={14} height={14} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{f.title}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{f.why}</p>
                        <p className="mt-2 flex items-start gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm leading-relaxed text-brand-900">
                          <IconArrowRight width={14} height={14} className="mt-1 shrink-0 text-brand-600" />
                          <span>
                            <span className="font-medium">Next step: </span>
                            {f.next_step}
                          </span>
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            <p className="mt-5 border-t border-slate-100 pt-3 text-xs text-slate-400">
              Written by AI from your manager's reviews. If anything looks off, bring it up at your next check-in.
            </p>
          </>
        )}
      </div>
    </Card>
  )
}
