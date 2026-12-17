import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { isDemoMode } from '../lib/reviews.ts'
import { useSession } from '../lib/session.tsx'
import { DIMENSIONS, type DimensionKey } from '../lib/types.ts'
import { IconLogout } from './icons.tsx'

// ------------------------------------------------------------------ brand

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-lg ${inverted ? 'bg-white/10 text-white' : 'bg-slate-900 text-white'}`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
          <path d="M12 3 3 11h4l5-4.5 5 4.5h4z" fill="currentColor" />
          <path d="M12 9 6 14.5h3.5L12 12l2.5 2.5H18z" fill="currentColor" opacity=".6" />
        </svg>
      </span>
      <span className={`font-semibold tracking-tight ${inverted ? 'text-white' : ''}`}>
        Crystal People
      </span>
      <span
        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
          inverted ? 'bg-brand-500 text-white' : 'bg-brand-100 text-brand-700'
        }`}
      >
        Lite
      </span>
    </div>
  )
}

// ------------------------------------------------------------------ layout

export function AppHeader({ subtitle }: { subtitle: string }) {
  const { user, signOut } = useSession()
  const navigate = useNavigate()
  return (
    <>
      {isDemoMode && <DemoBanner />}
      <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-4">
            <Logo inverted />
            <span className="hidden h-5 w-px bg-white/15 sm:block" />
            <span className="hidden truncate text-sm text-slate-300 sm:block">{subtitle}</span>
          </div>
          {user && (
            <div className="flex items-center gap-2">
              <div className="hidden text-right leading-tight md:block">
                <div className="text-sm font-medium">{user.name}</div>
                <div className="text-xs text-slate-400">{user.title}</div>
              </div>
              <Avatar id={user.id} name={user.name} size="sm" />
              <button
                onClick={() => {
                  signOut()
                  navigate('/login')
                }}
                title="Sign out"
                className="ml-1 flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <IconLogout />
                <span className="hidden sm:inline">Sign out</span>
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
      Demo mode: reviews are saved in this browser only. Set <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
      <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> to use the database.
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</div>
}

// ------------------------------------------------------------------ people

const AVATAR_TINTS = [
  'bg-sky-100 text-sky-800',
  'bg-violet-100 text-violet-800',
  'bg-emerald-100 text-emerald-800',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-800',
  'bg-teal-100 text-teal-800',
  'bg-indigo-100 text-indigo-800',
  'bg-orange-100 text-orange-800',
]

export function Avatar({ id, name, size = 'md' }: { id: string; name: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
  const tint = AVATAR_TINTS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TINTS.length]
  const dim = size === 'lg' ? 'h-12 w-12 text-base' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-9 w-9 text-xs'
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${dim} ${tint}`}>
      {initials}
    </span>
  )
}

// ------------------------------------------------------------------ scores

const pillTone = (score: number) =>
  score >= 4.5
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
    : score >= 3.5
      ? 'bg-sky-50 text-sky-700 ring-sky-600/20'
      : score >= 2.5
        ? 'bg-amber-50 text-amber-800 ring-amber-600/25'
        : 'bg-rose-50 text-rose-700 ring-rose-600/20'

export function ScorePill({ score, className = '' }: { score: number; className?: string }) {
  return (
    <span
      className={`inline-flex min-w-10 justify-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${pillTone(score)} ${className}`}
    >
      {score.toFixed(1)}
    </span>
  )
}

/** Five segments for a 1–5 score. */
export function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex gap-0.5" role="img" aria-label={`${score} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= score ? 'bg-brand-500' : 'bg-slate-200'}`} />
      ))}
    </div>
  )
}

export const SCORE_HINTS = ['', 'Poor', 'Below expectations', 'Meets expectations', 'Exceeds', 'Outstanding']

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
    <fieldset className="min-w-0">
      <legend className="mb-2 flex w-full items-baseline justify-between gap-2 text-sm font-medium">
        <span>{label}</span>
        <span className={`truncate text-xs font-normal ${value ? 'text-brand-700' : 'text-slate-400'}`}>
          {value ? SCORE_HINTS[value] : 'Not scored'}
        </span>
      </legend>
      <div className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${label}: ${n} (${SCORE_HINTS[n]})`}
            onClick={() => onChange(n)}
            className={`h-10 rounded-lg text-sm font-semibold transition ${
              value === n
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-white hover:text-slate-900'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Delta({ value, onDark = false, className = '' }: { value: number; onDark?: boolean; className?: string }) {
  const d = Math.round(value * 10) / 10
  if (d === 0) return <span className={`text-xs text-slate-400 ${className}`}>no change</span>
  return (
    <span
      className={`text-xs font-semibold ${
        d > 0 ? (onDark ? 'text-emerald-400' : 'text-emerald-600') : onDark ? 'text-rose-400' : 'text-rose-600'
      } ${className}`}
    >
      {d > 0 ? '▲' : '▼'} {Math.abs(d)}
    </span>
  )
}

/** The three dimension scores: stacked rows on phones, three columns from `sm` up. */
export function DimensionScores({ scores }: { scores: Record<DimensionKey, number> }) {
  return (
    <dl className="grid gap-2 sm:grid-cols-3 sm:gap-6">
      {DIMENSIONS.map((d) => (
        <div key={d.key} className="flex min-w-0 items-center gap-3 sm:block">
          <dt className="flex w-28 shrink-0 items-baseline justify-between gap-1 text-xs text-slate-500 sm:w-auto">
            <span className="truncate">{d.label}</span>
            <span className="hidden font-semibold tabular-nums text-slate-700 sm:inline">{scores[d.key]}/5</span>
          </dt>
          <dd className="flex flex-1 items-center gap-2 sm:mt-1.5">
            <span className="flex-1">
              <ScoreBar score={scores[d.key]} />
            </span>
            <span className="w-7 text-right text-xs font-semibold tabular-nums text-slate-700 sm:hidden">{scores[d.key]}/5</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
