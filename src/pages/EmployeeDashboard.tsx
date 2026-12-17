import { useEffect, useState } from 'react'
import { GrowthSummaryCard } from '../components/GrowthSummaryCard.tsx'
import { Sparkline, TrendChart } from '../components/TrendChart.tsx'
import { AppHeader, Card, Delta, DimensionScores, SCORE_HINTS, ScorePill } from '../components/ui.tsx'
import { listReviews } from '../lib/reviews.ts'
import { useSession } from '../lib/session.tsx'
import { DIMENSIONS, formatMonth, overallScore, type Review } from '../lib/types.ts'
import { findUser } from '../lib/users.ts'

export default function EmployeeDashboard() {
  const { user } = useSession()
  const [reviews, setReviews] = useState<Review[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    listReviews(user!.id)
      .then(setReviews)
      .catch((e: Error) => setError(e.message))
  }, [user])

  const firstName = user!.name.split(' ')[0]
  const latest = reviews?.[0]
  const previous = reviews?.[1]
  const oldestFirst = reviews ? [...reviews].reverse() : []
  const allTimeAvg =
    reviews && reviews.length
      ? Math.round((reviews.reduce((s, r) => s + overallScore(r), 0) / reviews.length) * 10) / 10
      : 0

  return (
    <div className="min-h-dvh">
      <AppHeader subtitle="My reviews" />
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-4 sm:space-y-6 sm:py-6">
        {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Couldn't load your reviews: {error}</p>}

        {reviews === null && !error && (
          <div className="space-y-4">
            <div className="h-40 animate-pulse rounded-2xl bg-slate-200/70" />
            <div className="grid gap-3 sm:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
              ))}
            </div>
          </div>
        )}

        {reviews?.length === 0 && (
          <Card className="p-10 text-center">
            <p className="text-lg font-semibold">Hi {firstName}, no reviews yet</p>
            <p className="mt-1 text-sm text-slate-500">Your first monthly check-in will appear here once your manager submits it.</p>
          </Card>
        )}

        {latest && reviews && (
          <>
            {/* ------------------------------------------ hero */}
            <section className="relative overflow-hidden rounded-2xl bg-slate-900 p-5 text-white shadow-sm sm:p-7">
              <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand-500/30 blur-3xl" />
              <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-sm text-slate-300">Hi {firstName} 👋</p>
                  <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">Your latest check-in</h1>
                  <p className="mt-1 text-sm text-slate-400">{formatMonth(latest.review_month)}</p>
                </div>
                <div className="flex items-end gap-6">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-slate-400">Overall</div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-5xl font-semibold tabular-nums tracking-tight">{overallScore(latest).toFixed(1)}</span>
                      <span className="text-slate-400">/ 5</span>
                    </div>
                    {previous && (
                      <div className="mt-1 text-xs text-slate-400">
                        <Delta value={overallScore(latest) - overallScore(previous)} onDark /> vs{' '}
                        {formatMonth(previous.review_month).split(' ')[0]}
                      </div>
                    )}
                  </div>
                  <div className="border-l border-white/10 pl-6">
                    <div className="text-xs uppercase tracking-wide text-slate-400">All-time avg</div>
                    <div className="text-2xl font-semibold tabular-nums">{allTimeAvg.toFixed(1)}</div>
                    <div className="mt-1 text-xs text-slate-400">
                      {reviews.length} review{reviews.length === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* ------------------------------------------ dimensions */}
            <div className="grid gap-3 sm:grid-cols-3">
              {DIMENSIONS.map((d) => (
                <Card key={d.key} className="p-4">
                  <div className="text-sm font-medium text-slate-600">{d.label}</div>
                  <div className="mt-2 flex items-end justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-3xl font-semibold tabular-nums">{latest[d.key]}</span>
                        <span className="text-sm text-slate-400">/ 5</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                        <span>{SCORE_HINTS[latest[d.key]]}</span>
                        {previous && <Delta value={latest[d.key] - previous[d.key]} />}
                      </div>
                    </div>
                    <Sparkline values={oldestFirst.map((r) => r[d.key])} />
                  </div>
                </Card>
              ))}
            </div>

            {/* ------------------------------------------ AI growth summary (needs a pattern: 2+ reviews) */}
            {reviews.length >= 2 && <GrowthSummaryCard employee={user!} reviews={reviews} />}

            {/* ------------------------------------------ trend */}
            {reviews.length >= 2 && (
              <Card className="p-4 sm:p-5">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-semibold">Overall score over time</h2>
                  <span className="text-xs text-slate-500">Average of the three scores · hover or tap a month</span>
                </div>
                <TrendChart reviews={reviews} />
              </Card>
            )}

            {/* ------------------------------------------ timeline */}
            <section>
              <h2 className="mb-3 flex items-baseline gap-2 text-sm font-semibold text-slate-700">
                Timeline <span className="font-normal text-slate-400">{reviews.length}</span>
              </h2>
              <ol className="relative space-y-4 before:absolute before:bottom-4 before:left-[7px] before:top-4 before:w-0.5 before:bg-slate-200 sm:before:left-[9px]">
                {reviews.map((r, i) => (
                  <li key={r.id} className="relative pl-7 sm:pl-9">
                    <span
                      className={`absolute left-0 top-5 h-4 w-4 rounded-full border-[3px] border-white shadow sm:h-5 sm:w-5 ${
                        i === 0 ? 'bg-brand-500' : 'bg-slate-400'
                      }`}
                    />
                    <Card className="p-4 sm:p-5">
                      <header className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold">{formatMonth(r.review_month)}</h3>
                          {i === 0 && (
                            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-700">Latest</span>
                          )}
                        </div>
                        <ScorePill score={overallScore(r)} />
                      </header>

                      <div className="mt-4">
                        <DimensionScores scores={r} />
                      </div>

                      <blockquote className="mt-4 rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-700 sm:p-4">
                        “{r.comment}”
                      </blockquote>
                      <footer className="mt-2 text-xs text-slate-400">
                        {findUser(r.manager_id)?.name ?? 'Manager'} ·{' '}
                        {new Date(r.updated_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </footer>
                    </Card>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
