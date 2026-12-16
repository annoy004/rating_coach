import { useEffect, useState } from 'react'
import { AppHeader, ScoreBar, ScorePill } from '../components/ui.tsx'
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

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
        <div>
          <h1 className="text-xl font-semibold">Hi {firstName}</h1>
          <p className="text-sm text-slate-500">Your monthly scores and feedback from your manager.</p>
        </div>

        {error && <p className="rounded-md bg-rose-50 p-3 text-sm text-rose-700">Couldn't load your reviews: {error}</p>}

        {reviews === null && !error && <p className="text-sm text-slate-500">Loading…</p>}

        {reviews?.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="font-medium">No reviews yet</p>
            <p className="text-sm text-slate-500">Your first monthly check-in will show up here.</p>
          </div>
        )}

        {latest && (
          <>
            {/* -------------------------------------------- latest snapshot */}
            <div className="grid gap-3 sm:grid-cols-4">
              <SummaryCard
                label="Overall"
                value={overallScore(latest)}
                delta={previous ? overallScore(latest) - overallScore(previous) : undefined}
                sub={formatMonth(latest.review_month)}
                strong
              />
              {DIMENSIONS.map((d) => (
                <SummaryCard
                  key={d.key}
                  label={d.label}
                  value={latest[d.key]}
                  delta={previous ? latest[d.key] - previous[d.key] : undefined}
                />
              ))}
            </div>

            {/* -------------------------------------------- timeline */}
            <div>
              <h2 className="mb-3 text-sm font-semibold text-slate-700">
                Timeline <span className="font-normal text-slate-400">· {reviews!.length} reviews</span>
              </h2>
              <ol className="relative space-y-4 border-l-2 border-slate-200 pl-6">
                {reviews!.map((r) => (
                  <li key={r.id} className="relative">
                    <span className="absolute -left-[31px] top-5 h-3 w-3 rounded-full border-2 border-white bg-slate-800 ring-2 ring-slate-200" />
                    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <header className="mb-3 flex items-center justify-between">
                        <h3 className="font-semibold">{formatMonth(r.review_month)}</h3>
                        <ScorePill score={overallScore(r)} />
                      </header>
                      <dl className="mb-3 grid gap-2 sm:grid-cols-3">
                        {DIMENSIONS.map((d) => (
                          <div key={d.key}>
                            <dt className="text-xs text-slate-500">{d.label}</dt>
                            <dd className="mt-1 flex items-center gap-2">
                              <ScoreBar score={r[d.key]} />
                              <span className="text-xs font-semibold tabular-nums">{r[d.key]}/5</span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <blockquote className="border-l-2 border-slate-300 pl-3 text-sm text-slate-700">
                        {r.comment}
                      </blockquote>
                      <footer className="mt-2 text-xs text-slate-400">
                        {findUser(r.manager_id)?.name ?? 'Manager'} ·{' '}
                        {new Date(r.updated_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </footer>
                    </article>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

function SummaryCard({
  label,
  value,
  delta,
  sub,
  strong,
}: {
  label: string
  value: number
  delta?: number
  sub?: string
  strong?: boolean
}) {
  const d = delta === undefined ? null : Math.round(delta * 10) / 10
  return (
    <div className={`rounded-xl border p-4 ${strong ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white'}`}>
      <div className={`text-xs ${strong ? 'text-slate-300' : 'text-slate-500'}`}>{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{strong ? value.toFixed(1) : value}</span>
        <span className={`text-xs ${strong ? 'text-slate-400' : 'text-slate-400'}`}>/ 5</span>
        {d !== null && d !== 0 && (
          <span className={`text-xs font-semibold ${d > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
            {d > 0 ? '▲' : '▼'} {Math.abs(d)}
          </span>
        )}
      </div>
      {sub && <div className={`mt-0.5 text-xs ${strong ? 'text-slate-400' : 'text-slate-500'}`}>{sub}</div>}
    </div>
  )
}
