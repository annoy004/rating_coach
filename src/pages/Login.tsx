import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { DemoBanner, Logo } from '../components/ui.tsx'
import { isDemoMode } from '../lib/reviews.ts'
import { useSession } from '../lib/session.tsx'
import { authenticate, DEMO_PASSWORD, EMPLOYEES, homeFor, MANAGER } from '../lib/users.ts'

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100'

export default function Login() {
  const { user, signIn } = useSession()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  if (user) return <Navigate to={homeFor(user.role)} replace />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const u = authenticate(username, password)
    if (!u) {
      setError('That username and password don’t match.')
      return
    }
    signIn(u)
    navigate(homeFor(u.role))
  }

  const fill = (name: string) => {
    setUsername(name)
    setPassword(DEMO_PASSWORD)
    setError('')
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {isDemoMode && <DemoBanner />}
      <div className="grid flex-1 lg:grid-cols-2">
        {/* ------------------------------------------- brand panel (desktop) */}
        <aside className="relative hidden overflow-hidden bg-slate-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-brand-500/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-sky-400/20 blur-3xl" />
          <Logo inverted />
          <div className="relative max-w-md">
            <h2 className="text-4xl font-semibold leading-tight tracking-tight">
              Monthly check-ins your team will actually read.
            </h2>
            <p className="mt-4 text-slate-300">
              Score Output Quality, Attendance and Teamwork in a minute. Everyone sees their own progress over time.
            </p>
            <ul className="mt-8 space-y-3 text-sm text-slate-200">
              {['One review per person per month', 'Clear 1–5 scoring with written feedback', 'A personal timeline for every employee'].map(
                (t) => (
                  <li key={t} className="flex items-center gap-3">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[10px]">✓</span>
                    {t}
                  </li>
                ),
              )}
            </ul>
          </div>
          <p className="relative text-xs text-slate-500">Crystal Group · Internal tool</p>
        </aside>

        {/* ------------------------------------------- form */}
        <main className="flex items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-sm">
            <div className="mb-8 lg:hidden">
              <Logo />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-500">Sign in to your performance check-ins.</p>

            <form onSubmit={submit} className="mt-8 space-y-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Username</span>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  placeholder="e.g. manager"
                  className={inputCls}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className={inputCls}
                />
              </label>
              {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
              <button className="w-full rounded-xl bg-brand-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-200">
                Sign in
              </button>
            </form>

            <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Demo accounts</p>
              <p className="mt-1 text-sm text-slate-600">
                Tap one to fill it in. The password is{' '}
                <code className="rounded bg-slate-100 px-1 font-mono text-xs">{DEMO_PASSWORD}</code>.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => fill(MANAGER.username)}
                  className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                >
                  Manager
                </button>
                {EMPLOYEES.slice(0, 4).map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => fill(e.username)}
                    className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50"
                  >
                    {e.name.split(' ')[0]}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Any employee can sign in with their first name in lowercase, e.g. <code className="font-mono">kabir</code>.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
