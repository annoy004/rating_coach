import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  IconCalendar,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconPencil,
  IconSearch,
  IconTrash,
  IconX,
} from '../components/icons.tsx'
import { AppHeader, Avatar, Card, DimensionScores, ScoreInput, ScorePill } from '../components/ui.tsx'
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

type Filter = 'all' | 'todo' | 'done'

export default function ManagerDashboard() {
  const { user: manager } = useSession()
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selectedId, setSelectedId] = useState(EMPLOYEES[0].id)
  const [month, setMonth] = useState(currentMonthValue())
  const [sheetOpen, setSheetOpen] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)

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
  const doneIds = new Set(
    EMPLOYEES.filter((e) => byEmployee.get(e.id)?.some((r) => r.review_month === thisMonth)).map((e) => e.id),
  )

  const index = EMPLOYEES.findIndex((e) => e.id === selectedId)
  const selected = EMPLOYEES[index]
  const history = byEmployee.get(selectedId) ?? []
  const existing = history.find((r) => r.review_month === `${month}-01`)

  const select = (id: string) => {
    setSelectedId(id)
    setMonth(currentMonthValue())
    setSheetOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const step = (dir: 1 | -1) => select(EMPLOYEES[(index + dir + EMPLOYEES.length) % EMPLOYEES.length].id)

  const upsertLocal = (saved: Review) => setReviews((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)])

  const remove = async (r: Review) => {
    await deleteReview(r.id)
    setReviews((prev) => prev.filter((x) => x.id !== r.id))
  }

  const edit = (r: Review) => {
    setMonth(r.review_month.slice(0, 7))
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const teamPanel = (
    <TeamPanel byEmployee={byEmployee} doneIds={doneIds} selectedId={selectedId} onSelect={select} thisMonth={thisMonth} />
  )

  return (
    <div className="min-h-dvh">
      <AppHeader subtitle="Team reviews" />

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-4 sm:py-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* ---------------------------------------- team list: sidebar on desktop */}
        <aside className="hidden lg:block">
          <div className="sticky top-20">{teamPanel}</div>
        </aside>

        <section className="min-w-0 space-y-4 sm:space-y-6">
          {/* -------------------------------------- team picker: phones & tablets */}
          <button
            onClick={() => setSheetOpen(true)}
            className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm lg:hidden"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {formatMonth(thisMonth)}
              </div>
              <div className="text-sm font-semibold">
                {doneIds.size} of {EMPLOYEES.length} reviewed
              </div>
              <ProgressBar value={doneIds.size / EMPLOYEES.length} className="mt-1.5" />
            </div>
            <span className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700">
              Team <IconChevronDown width={16} height={16} />
            </span>
          </button>

          {loadError && (
            <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Couldn't load reviews: {loadError}</p>
          )}

          {/* -------------------------------------- employee header */}
          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-3 sm:gap-4">
              <Avatar id={selected.id} name={selected.name} size="lg" />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-lg font-semibold sm:text-xl">{selected.name}</h1>
                <p className="truncate text-sm text-slate-500">{selected.title}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <IconButton label="Previous employee" onClick={() => step(-1)}>
                  <IconChevronLeft />
                </IconButton>
                <IconButton label="Next employee" onClick={() => step(1)}>
                  <IconChevronRight />
                </IconButton>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-slate-50 py-3 text-center">
              <Stat label="Latest">
                {history[0] ? <ScorePill score={overallScore(history[0])} /> : <span className="text-slate-400">–</span>}
              </Stat>
              <Stat label="Reviews">{history.length}</Stat>
              <Stat label="This month">
                {doneIds.has(selected.id) ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <IconCheck width={16} height={16} /> Done
                  </span>
                ) : (
                  <span className="text-amber-700">To do</span>
                )}
              </Stat>
            </dl>
          </Card>

          {/* -------------------------------------- form */}
          <div ref={formRef} className="scroll-mt-20">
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
          </div>

          {/* -------------------------------------- history */}
          <div>
            <h2 className="mb-3 flex items-baseline gap-2 text-sm font-semibold text-slate-700">
              Review history
              {history.length > 0 && <span className="font-normal text-slate-400">{history.length}</span>}
            </h2>
            {loading ? (
              <Card className="p-6 text-sm text-slate-500">Loading…</Card>
            ) : history.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                No reviews yet for {selected.name.split(' ')[0]}.
              </div>
            ) : (
              <Card>
                <ul className="divide-y divide-slate-100">
                  {history.map((r) => (
                    <HistoryItem
                      key={r.id}
                      review={r}
                      editing={r.review_month === `${month}-01`}
                      onEdit={() => edit(r)}
                      onDelete={() => remove(r)}
                    />
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </section>
      </main>

      {/* ---------------------------------------- bottom sheet (phones & tablets) */}
      {sheetOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Choose employee">
          <div className="animate-fade-in absolute inset-0 bg-slate-900/40" onClick={() => setSheetOpen(false)} />
          <div className="animate-sheet-up absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-3xl bg-slate-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="mb-3 flex items-center justify-between">
              <span className="mx-auto h-1.5 w-10 rounded-full bg-slate-300" />
            </div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Choose employee</h2>
              <IconButton label="Close" onClick={() => setSheetOpen(false)}>
                <IconX />
              </IconButton>
            </div>
            <div className="min-h-0 flex-1">{teamPanel}</div>
          </div>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ team panel

function TeamPanel({
  byEmployee,
  doneIds,
  selectedId,
  onSelect,
  thisMonth,
}: {
  byEmployee: Map<string, Review[]>
  doneIds: Set<string>
  selectedId: string
  onSelect: (id: string) => void
  thisMonth: string
}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const list = EMPLOYEES.filter((e) => `${e.name} ${e.title}`.toLowerCase().includes(search.toLowerCase())).filter(
    (e) => (filter === 'all' ? true : filter === 'done' ? doneIds.has(e.id) : !doneIds.has(e.id)),
  )

  const tabs: [Filter, string, number][] = [
    ['all', 'All', EMPLOYEES.length],
    ['todo', 'To do', EMPLOYEES.length - doneIds.size],
    ['done', 'Done', doneIds.size],
  ]

  return (
    <div className="flex h-full flex-col gap-3">
      <Card className="hidden p-4 lg:block">
        <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
          <IconCalendar width={14} height={14} /> {formatMonth(thisMonth)}
        </div>
        <div className="mt-1 text-2xl font-semibold tabular-nums">
          {doneIds.size}
          <span className="text-base font-normal text-slate-500"> / {EMPLOYEES.length} reviewed</span>
        </div>
        <ProgressBar value={doneIds.size / EMPLOYEES.length} className="mt-2" />
      </Card>

      <div className="relative">
        <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={16} height={16} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search team"
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        />
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1 text-xs font-medium">
        {tabs.map(([key, label, n]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-lg py-1.5 transition ${filter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {label} <span className="text-slate-400">{n}</span>
          </button>
        ))}
      </div>

      <Card className="min-h-0 flex-1 overflow-hidden">
        <ul className="scroll-thin h-full overflow-y-auto lg:max-h-[calc(100dvh-380px)]">
          {list.map((e) => {
            const latest = byEmployee.get(e.id)?.[0]
            const active = e.id === selectedId
            return (
              <li key={e.id}>
                <button
                  onClick={() => onSelect(e.id)}
                  className={`relative flex w-full items-center gap-3 px-3 py-2.5 text-left transition ${
                    active ? 'bg-brand-50' : 'hover:bg-slate-50'
                  }`}
                >
                  {active && <span className="absolute inset-y-2 left-0 w-1 rounded-r bg-brand-500" />}
                  <Avatar id={e.id} name={e.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{e.name}</span>
                    <span className="block truncate text-xs text-slate-500">{e.title}</span>
                  </span>
                  {doneIds.has(e.id) ? (
                    <span title="Reviewed this month" className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <IconCheck width={14} height={14} />
                    </span>
                  ) : latest ? (
                    <ScorePill score={overallScore(latest)} />
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">New</span>
                  )}
                </button>
              </li>
            )
          })}
          {list.length === 0 && <li className="p-6 text-center text-sm text-slate-500">No one matches.</li>}
        </ul>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ history row

function HistoryItem({
  review: r,
  editing,
  onEdit,
  onDelete,
}: {
  review: Review
  editing: boolean
  onEdit: () => void
  onDelete: () => Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const doDelete = async () => {
    setBusy(true)
    setError('')
    try {
      await onDelete()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <li className={`p-4 sm:p-5 ${editing ? 'bg-brand-50/50' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate font-semibold">{formatMonth(r.review_month)}</h3>
          <ScorePill score={overallScore(r)} />
          {editing && (
            <span className="hidden rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-700 sm:inline">
              In the form
            </span>
          )}
        </div>
        {confirming ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden text-xs text-slate-500 sm:inline">Delete this review?</span>
            <button
              onClick={doDelete}
              disabled={busy}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {busy ? 'Deleting…' : 'Delete'}
            </button>
            <button
              onClick={() => setConfirming(false)}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 gap-1">
            <IconButton label="Edit review" onClick={onEdit}>
              <IconPencil width={16} height={16} />
            </IconButton>
            <IconButton label="Delete review" onClick={() => setConfirming(true)} tone="danger">
              <IconTrash width={16} height={16} />
            </IconButton>
          </div>
        )}
      </div>

      <div className="mt-3">
        <DimensionScores scores={r} />
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-700">{r.comment}</p>
      {error && <p className="mt-2 text-xs text-rose-600">Couldn't delete: {error}</p>}
    </li>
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
  const firstName = employee.name.split(' ')[0]
  const touched = () => {
    setStatus('idle')
    setError('')
  }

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

  return (
    <Card>
      <form onSubmit={submit}>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
          <div className="min-w-0">
            <h2 className="font-semibold">{existing ? 'Update review' : 'New review'}</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {existing
                ? `${firstName} already has a review for ${formatMonth(`${month}-01`)}. Saving updates it.`
                : `Score ${firstName} from 1 to 5 and add your feedback.`}
            </p>
          </div>
          <label className="block shrink-0 text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-500">Month</span>
            <input
              type="month"
              value={month}
              max={currentMonthValue()}
              onChange={(e) => e.target.value && onMonthChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100 sm:w-auto"
            />
          </label>
        </div>

        <div className="space-y-5 p-4 sm:p-5">
          <div className="grid gap-4 md:grid-cols-3">
            {DIMENSIONS.map((d) => (
              <ScoreInput
                key={d.key}
                label={d.label}
                value={scores[d.key]}
                onChange={(n) => {
                  setScores((s) => ({ ...s, [d.key]: n }))
                  touched()
                }}
              />
            ))}
          </div>

          <label className="block">
            <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium">
              Comment
              <span className="text-xs font-normal tabular-nums text-slate-400">{comment.trim().length} characters</span>
            </span>
            <textarea
              value={comment}
              onChange={(e) => {
                setComment(e.target.value)
                touched()
              }}
              rows={4}
              placeholder={`What went well for ${firstName} this month, and what should they focus on next?`}
              className="w-full resize-y rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            />
          </label>
        </div>

        <div className="flex flex-col-reverse gap-3 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="text-sm" aria-live="polite">
            {status === 'saved' && (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <IconCheck width={16} height={16} /> Review saved
              </span>
            )}
            {error && <span className="text-rose-600">Couldn't save: {error}</span>}
            {status === 'idle' && !error && (missing.length > 0 || !comment.trim()) && (
              <span className="text-xs text-slate-500">
                {missing.length > 0 ? `Still to score: ${missing.join(', ')}` : 'Add a comment to submit'}
              </span>
            )}
          </div>
          <button
            disabled={!canSubmit}
            className="w-full rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-200 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none sm:w-auto"
          >
            {status === 'saving' ? 'Saving…' : existing ? 'Update review' : 'Submit review'}
          </button>
        </div>
      </form>
    </Card>
  )
}

// ------------------------------------------------------------------ bits

function IconButton({
  label,
  onClick,
  children,
  tone = 'default',
}: {
  label: string
  onClick: () => void
  children: ReactNode
  tone?: 'default' | 'danger'
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
        tone === 'danger' ? 'text-slate-500 hover:bg-rose-50 hover:text-rose-600' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      {children}
    </button>
  )
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="px-2">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">{children}</dd>
    </div>
  )
}

function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-slate-100 ${className}`}>
      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${value * 100}%` }} />
    </div>
  )
}
