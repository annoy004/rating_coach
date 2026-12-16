import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AppHeader, Initials, ScoreBar, ScoreInput, ScorePill } from '../components/ui.tsx'
import { deleteReview, listReviews, saveReview } from '../lib/reviews.ts'
import { useSession } from '../lib/session.tsx'
import {
  currentMonthValue,
  DIMENSIONS,
  formatMonth,
  overallScore,
  type DimensionKey,
  type Review,
} from '../lib/types.ts'
import { EMPLOYEES, type User } from '../lib/users.ts'

export default function ManagerDashboard() {
  const { user: manager } = useSession()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selectedId, setSelectedId] = useState(EMPLOYEES[0].id)
  const [month, setMonth] = useState(currentMonthValue())
  const [search, setSearch] = useState('')

  useEffect(() => {
    listReviews()
      .then(setReviews)
      .catch((e: Error) => setLoadError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const byEmployee = useMemo(() => {
    const map = new Map<string, Review[]>()
    for (const r of reviews) map.set(r.employee_id, [...(map.get(r.employee_id) ?? []), r])
    for (const list of map.values()) list.sort((a, b) => b.review_month.localeCompare(a.review_month))
    return map
  }, [reviews])

  const thisMonth = `${currentMonthValue()}-01`
  const reviewedThisMonth = EMPLOYEES.filter((e) =>
    byEmployee.get(e.id)?.some((r) => r.review_month === thisMonth),
  ).length

  const selected = EMPLOYEES.find((e) => e.id === selectedId)!
  const history = byEmployee.get(selectedId) ?? []
  const existing = history.find((r) => r.review_month === `${month}-01`)

  const filtered = EMPLOYEES.filter((e) =>
    `${e.name} ${e.title}`.toLowerCase().includes(search.toLowerCase()),
  )

  const upsertLocal = (saved: Review) =>
    setReviews((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)])

  const remove = async (r: Review) => {
    if (!confirm(`Delete ${selected.name}'s review for ${formatMonth(r.review_month)}? This can't be undone.`)) return
    try {
      await deleteReview(r.id)
      setReviews((prev) => prev.filter((x) => x.id !== r.id))
    } catch (e) {
      alert(`Couldn't delete the review: ${(e as Error).message}`)
    }
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 md:grid-cols-[280px_1fr]">
        {/* ------------------------------------------------ team list */}
        <aside className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {formatMonth(thisMonth)}
            </div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">
              {reviewedThisMonth}
              <span className="text-base font-normal text-slate-500"> / {EMPLOYEES.length} reviewed</span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-slate-100">
              <div
                className="h-1.5 rounded-full bg-emerald-500"
                style={{ width: `${(reviewedThisMonth / EMPLOYEES.length) * 100}%` }}
              />
            </div>
          </div>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team…"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
          />

          <ul className="max-h-[calc(100vh-260px)] overflow-y-auto rounded-xl border border-slate-200 bg-white">
            {filtered.map((e) => {
              const latest = byEmployee.get(e.id)?.[0]
              const done = latest?.review_month === thisMonth
              return (
                <li key={e.id}>
                  <button
                    onClick={() => setSelectedId(e.id)}
                    className={`flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 ${
                      e.id === selectedId ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <Initials name={e.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{e.name}</span>
                      <span className="block truncate text-xs text-slate-500">{e.title}</span>
                    </span>
                    {done ? (
                      <span title="Reviewed this month" className="text-emerald-600">✓</span>
                    ) : latest ? (
                      <ScorePill score={overallScore(latest)} />
                    ) : (
                      <span className="text-xs text-slate-400">New</span>
                    )}
                  </button>
                </li>
              )
            })}
            {filtered.length === 0 && <li className="p-4 text-sm text-slate-500">No one matches.</li>}
          </ul>
        </aside>

        {/* ------------------------------------------------ selected employee */}
        <section className="space-y-6">
          <div className="flex items-center gap-3">
            <Initials name={selected.name} />
            <div>
              <h1 className="text-xl font-semibold">{selected.name}</h1>
              <p className="text-sm text-slate-500">{selected.title}</p>
            </div>
          </div>

          {loadError && (
            <p className="rounded-md bg-rose-50 p-3 text-sm text-rose-700">Couldn't load reviews: {loadError}</p>
          )}

          <ReviewForm
            // Remount (and re-prefill) when the employee or month changes, or once reviews finish loading.
            key={`${selectedId}:${month}:${loading ? 'loading' : 'ready'}`}
            employee={selected}
            managerId={manager!.id}
            month={month}
            onMonthChange={setMonth}
            existing={existing}
            onSaved={upsertLocal}
          />

          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Review history</h2>
            {loading ? (
              <p className="text-sm text-slate-500">Loading…</p>
            ) : history.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                No reviews yet for {selected.name.split(' ')[0]}.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {history.map((r) => (
                  <li key={r.id} className="flex gap-4 p-4">
                    <div className="w-28 shrink-0">
                      <div className="text-sm font-medium">{formatMonth(r.review_month)}</div>
                      <ScorePill score={overallScore(r)} className="mt-1" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                        {DIMENSIONS.map((d) => (
                          <span key={d.key} className="flex items-center gap-1.5">
                            {d.label} <ScoreBar score={r[d.key]} />
                          </span>
                        ))}
                      </div>
                      <p className="text-sm text-slate-700">{r.comment}</p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1 text-xs">
                      <button
                        onClick={() => setMonth(r.review_month.slice(0, 7))}
                        className="rounded px-2 py-1 font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => remove(r)}
                        className="rounded px-2 py-1 font-medium text-rose-600 hover:bg-rose-50"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

// ------------------------------------------------------------------ form

type Scores = Record<DimensionKey, number>

function ReviewForm({
  employee,
  managerId,
  month,
  onMonthChange,
  existing,
  onSaved,
}: {
  employee: User
  managerId: string
  month: string
  onMonthChange: (m: string) => void
  existing?: Review
  onSaved: (r: Review) => void
}) {
  const [scores, setScores] = useState<Scores>({
    output_quality: existing?.output_quality ?? 0,
    attendance: existing?.attendance ?? 0,
    teamwork: existing?.teamwork ?? 0,
  })
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState('')

  const missing = DIMENSIONS.filter((d) => !scores[d.key]).map((d) => d.label)
  const canSubmit = missing.length === 0 && comment.trim().length > 0 && status !== 'saving'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setStatus('saving')
    setError('')
    try {
      const saved = await saveReview({
        employee_id: employee.id,
        manager_id: managerId,
        review_month: `${month}-01`,
        ...scores,
        comment: comment.trim(),
      })
      onSaved(saved)
      setStatus('saved')
    } catch (err) {
      setError((err as Error).message)
      setStatus('idle')
    }
  }

  const firstName = employee.name.split(' ')[0]

  return (
    <form onSubmit={submit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold">{existing ? 'Update review' : 'New review'}</h2>
          <p className="text-sm text-slate-500">
            {existing
              ? `${firstName} already has a review for ${formatMonth(`${month}-01`)}. Saving will update it.`
              : `Score ${firstName} from 1 to 5 on each dimension and add your feedback.`}
          </p>
        </div>
        <label className="text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-500">Month</span>
          <input
            type="month"
            value={month}
            max={currentMonthValue()}
            onChange={(e) => e.target.value && onMonthChange(e.target.value)}
            className="rounded-md border border-slate-300 px-2 py-1.5 outline-none focus:border-slate-900"
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {DIMENSIONS.map((d) => (
          <ScoreInput
            key={d.key}
            label={d.label}
            value={scores[d.key]}
            onChange={(n) => {
              setScores((s) => ({ ...s, [d.key]: n }))
              setStatus('idle')
            }}
          />
        ))}
      </div>

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Comment</span>
        <textarea
          value={comment}
          onChange={(e) => {
            setComment(e.target.value)
            setStatus('idle')
          }}
          rows={4}
          placeholder={`What went well for ${firstName} this month, and what should they focus on next?`}
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={!canSubmit}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {status === 'saving' ? 'Saving…' : existing ? 'Update review' : 'Submit review'}
        </button>
        {status === 'saved' && <span className="text-sm text-emerald-700">Review saved.</span>}
        {error && <span className="text-sm text-rose-600">Couldn't save: {error}</span>}
        {status === 'idle' && !error && missing.length > 0 && (
          <span className="text-xs text-slate-500">Still to score: {missing.join(', ')}</span>
        )}
      </div>
    </form>
  )
}
