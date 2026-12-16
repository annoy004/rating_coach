import { useNavigate } from 'react-router-dom'
import { isDemoMode } from '../lib/reviews.ts'
import { useSession } from '../lib/session.tsx'

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
        <path d="M12 3 3 11h4l5-4.5 5 4.5h4z" fill="currentColor" />
        <path d="M12 9 6 14.5h3.5L12 12l2.5 2.5H18z" fill="currentColor" opacity=".55" />
      </svg>
      <span className="font-semibold tracking-tight">Crystal People</span>
      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
        Lite
      </span>
    </div>
  )
}

export function AppHeader() {
  const { user, signOut } = useSession()
  const navigate = useNavigate()
  return (
    <>
      {isDemoMode && <DemoBanner />}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Logo />
          {user && (
            <div className="flex items-center gap-3 text-sm">
              <div className="text-right leading-tight">
                <div className="font-medium">{user.name}</div>
                <div className="text-xs text-slate-500">{user.title}</div>
              </div>
              <button
                onClick={() => {
                  signOut()
                  navigate('/login')
                }}
                className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
    </>
  )
}

export function DemoBanner() {
  return (
    <div className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-900">
      Demo mode: Supabase isn't configured, so reviews are saved in this browser only. Set{' '}
      <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
      <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> to use the database.
    </div>
  )
}

const pillTone = (score: number) =>
  score >= 4.5
    ? 'bg-emerald-100 text-emerald-800'
    : score >= 3.5
      ? 'bg-sky-100 text-sky-800'
      : score >= 2.5
        ? 'bg-amber-100 text-amber-800'
        : 'bg-rose-100 text-rose-800'

export function ScorePill({ score, className = '' }: { score: number; className?: string }) {
  return (
    <span
      className={`inline-flex min-w-9 justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${pillTone(score)} ${className}`}
    >
      {score.toFixed(1)}
    </span>
  )
}

/** Five filled/empty segments for a 1–5 score. */
export function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex gap-0.5" aria-label={`${score} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={`h-2 w-5 rounded-sm ${n <= score ? 'bg-slate-800' : 'bg-slate-200'}`}
        />
      ))}
    </div>
  )
}

const SCORE_HINTS = ['', 'Poor', 'Below expectations', 'Meets expectations', 'Exceeds', 'Outstanding']

export function ScoreInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (n: number) => void
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 flex w-full items-baseline justify-between text-sm font-medium">
        {label}
        <span className="text-xs font-normal text-slate-500">{value ? SCORE_HINTS[value] : 'Not scored'}</span>
      </legend>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(n)}
            className={`h-10 rounded-md border text-sm font-semibold transition ${
              value === n
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Initials({ name }: { name: string }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
      {initials}
    </span>
  )
}
