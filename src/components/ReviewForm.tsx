import { Fragment, useRef, useState, type FormEvent } from 'react'
import { CHECK_LABELS, hasPlaceholders, PLACEHOLDER, runCoach, type CoachResult } from '../lib/coach.ts'
import { saveReview } from '../lib/reviews.ts'
import {
  currentMonthValue,
  DIMENSIONS,
  formatMonth,
  type CoachVerdict,
  type DimensionKey,
  type Review,
} from '../lib/types.ts'
import type { User } from '../lib/users.ts'
import { IconAlert, IconCheck, IconSparkle } from './icons.tsx'
import { Card, ScoreInput } from './ui.tsx'

type Scores = Record<DimensionKey, number>

type Coach =
  | { phase: 'idle' }
  | { phase: 'checking' }
  | { phase: 'result'; result: CoachResult; forKey: string }
  | { phase: 'error'; error: string }

/**
 * Manager's review form. With the AI coach on, "Check & submit" first sends the draft to the coach:
 * a clean draft is saved straight away; otherwise the coach's notes and a suggested rewrite appear,
 * and the manager can apply it, edit, re-check, or submit anyway.
 */
export function ReviewForm({
  employee,
  managerId,
  month,
  onMonthChange,
  existing,
  history,
  coachEnabled,
  onSaved,
}: {
  employee: User
  managerId: string
  month: string
  onMonthChange: (m: string) => void
  existing?: Review
  history: Review[]
  coachEnabled: boolean
  onSaved: (r: Review) => void
}) {
  const [scores, setScores] = useState<Scores>({
    output_quality: existing?.output_quality ?? 0,
    attendance: existing?.attendance ?? 0,
    teamwork: existing?.teamwork ?? 0,
  })
  const [comment, setComment] = useState(existing?.comment ?? '')
  const [coach, setCoach] = useState<Coach>({ phase: 'idle' })
  const [firstVerdict, setFirstVerdict] = useState<CoachVerdict | null>(existing?.ai_first_verdict ?? null)
  const [suggestionUsed, setSuggestionUsed] = useState(existing?.ai_suggestion_used ?? false)
  const [saving, setSaving] = useState(false)
  const [savedNote, setSavedNote] = useState('')
  const [error, setError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const firstName = employee.name.split(' ')[0]
  const reviewMonth = `${month}-01`
  const draftKey = JSON.stringify([scores.output_quality, scores.attendance, scores.teamwork, comment.trim()])
  const checked = coach.phase === 'result' && coach.forKey === draftKey ? coach.result : null
  const busy = saving || coach.phase === 'checking'

  const missing = DIMENSIONS.filter((d) => !scores[d.key]).map((d) => d.label)
  const placeholders = comment.match(PLACEHOLDER) ?? []
  const canSubmit = missing.length === 0 && comment.trim().length > 0 && !busy

  const touched = () => {
    setSavedNote('')
    setError('')
  }

  const save = async (finalVerdict: CoachVerdict | null, first: CoachVerdict | null, note: string) => {
    setSaving(true)
    try {
      const saved = await saveReview({
        employee_id: employee.id,
        manager_id: managerId,
        review_month: reviewMonth,
        ...scores,
        comment: comment.trim(),
        ai_first_verdict: first,
        ai_final_verdict: finalVerdict,
        ai_suggestion_used: suggestionUsed,
      })
      onSaved(saved)
      setSavedNote(note)
    } catch (err) {
      setError(`Couldn't save: ${(err as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    if (hasPlaceholders(comment)) {
      setError('Fill in or remove the [bracketed] details first.')
      textareaRef.current?.focus()
      return
    }
    touched()

    // Already checked this exact draft and the manager chose to go ahead ("Submit anyway").
    if (!coachEnabled || checked) {
      const note = checked?.verdict === 'needs_work' ? 'Review saved without the coach’s changes' : 'Review saved'
      return save(checked?.verdict ?? null, firstVerdict, note)
    }

    setCoach({ phase: 'checking' })
    try {
      const result = await runCoach({
        employee: { name: employee.name, title: employee.title },
        review_month: reviewMonth,
        scores,
        comment: comment.trim(),
        history,
      })
      const first = firstVerdict ?? result.verdict
      setFirstVerdict(first)
      setCoach({ phase: 'result', result, forKey: draftKey })
      if (result.verdict === 'ready') await save('ready', first, 'Review saved · AI coach: ready to send')
    } catch (err) {
      // The coach is a helper, never a gate: if it's down, save anyway and say so.
      setCoach({ phase: 'error', error: (err as Error).message })
      await save(null, firstVerdict, 'Review saved · AI coach was unavailable')
    }
  }

  const applySuggestion = (text: string) => {
    setComment(text)
    setSuggestionUsed(true)
    touched()
    // Put the cursor on the first [placeholder] so the manager can type over it.
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      const m = new RegExp(PLACEHOLDER.source).exec(text)
      if (m) el.setSelectionRange(m.index, m.index + m[0].length)
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  const primaryLabel = saving
    ? 'Saving…'
    : coach.phase === 'checking'
      ? 'Checking…'
      : coachEnabled && !checked
        ? existing
          ? 'Check & update'
          : 'Check & submit'
        : checked?.verdict === 'needs_work'
          ? 'Submit anyway'
          : existing
            ? 'Update review'
            : 'Submit review'
  const primaryIsSecondary = !!checked && checked.verdict === 'needs_work' && !saving

  return (
    <Card>
      <form onSubmit={submit}>
        {/* ---------------------------------------------- header */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">{existing ? 'Update review' : 'New review'}</h2>
              <CoachChip enabled={coachEnabled} />
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              {existing
                ? `${firstName} already has a review for ${formatMonth(reviewMonth)}. Saving updates it.`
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

        {/* ---------------------------------------------- body */}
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
              ref={textareaRef}
              value={comment}
              onChange={(e) => {
                setComment(e.target.value)
                touched()
              }}
              rows={5}
              placeholder={`What went well for ${firstName} this month, and what should they focus on next? Mention a concrete example.`}
              className="w-full resize-y rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            />
            {placeholders.length > 0 && (
              <span className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-700">
                <IconAlert width={14} height={14} className="mt-px shrink-0" />
                Replace {placeholders.length === 1 ? 'the placeholder' : `the ${placeholders.length} placeholders`}{' '}
                {placeholders.join(', ')} with what actually happened.
              </span>
            )}
          </label>

          {coach.phase === 'checking' && <CoachLoading />}
          {coach.phase === 'error' && (
            <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              <IconAlert width={14} height={14} className="mt-px shrink-0" />
              The AI coach couldn't check this review ({coach.error}). It was saved without a check.
            </p>
          )}
          {coach.phase === 'result' && (
            <CoachPanel
              result={coach.result}
              stale={coach.forKey !== draftKey}
              onUse={applySuggestion}
            />
          )}
        </div>

        {/* ---------------------------------------------- footer */}
        <div className="flex flex-col-reverse gap-3 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="text-sm" aria-live="polite">
            {savedNote && (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <IconCheck width={16} height={16} /> {savedNote}
              </span>
            )}
            {error && <span className="text-rose-600">{error}</span>}
            {!savedNote && !error && !busy && (missing.length > 0 || !comment.trim()) && (
              <span className="text-xs text-slate-500">
                {missing.length > 0 ? `Still to score: ${missing.join(', ')}` : 'Add a comment to submit'}
              </span>
            )}
          </div>
          <button
            disabled={!canSubmit}
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm transition focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-white disabled:shadow-none sm:w-auto ${
              primaryIsSecondary
                ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus:ring-slate-200'
                : 'bg-brand-600 text-white hover:bg-brand-700 focus:ring-brand-200'
            }`}
          >
            {coachEnabled && !checked && !saving && <IconSparkle width={16} height={16} />}
            {primaryLabel}
          </button>
        </div>
      </form>
    </Card>
  )
}

// ------------------------------------------------------------------ coach UI

function CoachChip({ enabled }: { enabled: boolean }) {
  return enabled ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-inset ring-violet-600/20">
      <IconSparkle width={12} height={12} /> AI coach on
    </span>
  ) : (
    <span
      title="Add GROQ_API_KEY or GEMINI_API_KEY to .env.local to turn on the AI review coach"
      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500"
    >
      <IconSparkle width={12} height={12} /> AI coach off
    </span>
  )
}

function CoachLoading() {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50/60 p-4 text-sm text-violet-800">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-300 border-t-violet-700" />
      The coach is reading your review and the earlier ones…
    </div>
  )
}

function CoachPanel({
  result,
  stale,
  onUse,
}: {
  result: CoachResult
  stale: boolean
  onUse: (text: string) => void
}) {
  const ready = result.verdict === 'ready'
  const warns = result.checks.filter((c) => c.status === 'warn')
  const passes = result.checks.filter((c) => c.status === 'pass')

  return (
    <section
      aria-label="AI review coach"
      className={`rounded-xl border p-4 transition ${
        ready ? 'border-emerald-200 bg-emerald-50/50' : 'border-amber-200 bg-amber-50/50'
      } ${stale ? 'opacity-60' : ''}`}
    >
      <header className="flex flex-wrap items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600 text-white">
          <IconSparkle width={15} height={15} />
        </span>
        <h3 className="text-sm font-semibold">Review coach</h3>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            ready ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {ready ? 'Ready to send' : `${warns.length} thing${warns.length === 1 ? '' : 's'} to improve`}
        </span>
        {stale && <span className="text-[11px] text-slate-500">Edited since this check. Submitting checks again.</span>}
      </header>
      <p className="mt-2 text-sm text-slate-700">{result.summary}</p>

      {warns.length > 0 && (
        <ul className="mt-3 space-y-2">
          {warns.map((c) => (
            <li key={c.type} className="flex gap-2.5 rounded-lg bg-white p-2.5 text-sm shadow-sm ring-1 ring-amber-200/70">
              <IconAlert width={16} height={16} className="mt-0.5 shrink-0 text-amber-600" />
              <span>
                <span className="font-medium">{CHECK_LABELS[c.type]}:</span>{' '}
                <span className="text-slate-700">{c.message}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {passes.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {passes.map((c) => (
            <li
              key={c.type}
              title={c.message}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200"
            >
              <IconCheck width={12} height={12} /> {CHECK_LABELS[c.type]}
            </li>
          ))}
        </ul>
      )}

      {result.suggested_comment && !stale && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Suggested rewrite</div>
          <p className="text-sm leading-relaxed text-slate-800">
            <Highlighted text={result.suggested_comment} />
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => onUse(result.suggested_comment!)}
              className="rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-700"
            >
              Use this rewrite
            </button>
            <span className="text-xs text-slate-500">
              You can edit it first. Anything in <mark className="rounded bg-amber-100 px-1 text-amber-900">[brackets]</mark> is
              a detail only you know.
            </span>
          </div>
        </div>
      )}

      <p className="mt-3 text-[11px] text-slate-400">
        Checked by {result.model}. The coach comments on the feedback only and never changes scores.
      </p>
    </section>
  )
}

/** Renders text with [placeholders] highlighted. */
function Highlighted({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]\n]{2,80}\])/g)
  return (
    <>
      {parts.map((p, i) =>
        /^\[.*\]$/.test(p) ? (
          <mark key={i} className="rounded bg-amber-100 px-1 text-amber-900">
            {p}
          </mark>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}
