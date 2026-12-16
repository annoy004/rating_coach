import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { DemoBanner, Logo } from '../components/ui.tsx'
import { isDemoMode } from '../lib/reviews.ts'
import { useSession } from '../lib/session.tsx'
import { authenticate, DEMO_PASSWORD, EMPLOYEES, homeFor, MANAGER } from '../lib/users.ts'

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
      setError('Wrong username or password.')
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
    <div className="flex min-h-screen flex-col">
      {isDemoMode && <DemoBanner />}
      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex justify-center">
            <Logo />
          </div>
          <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <h1 className="text-lg font-semibold">Sign in</h1>
              <p className="text-sm text-slate-500">Monthly performance check-ins</p>
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Username</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
              />
            </label>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button className="w-full rounded-md bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800">
              Sign in
            </button>
          </form>

          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
            <p className="mb-2">
              Demo accounts. The password for all of them is{' '}
              <code className="rounded bg-slate-100 px-1 font-mono">{DEMO_PASSWORD}</code>.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => fill(MANAGER.username)} className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white">
                {MANAGER.username} (manager)
              </button>
              {EMPLOYEES.slice(0, 4).map((e) => (
                <button
                  key={e.id}
                  onClick={() => fill(e.username)}
                  className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-100"
                >
                  {e.username}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Each employee's username is their first name in lowercase, e.g. <code className="font-mono">kabir</code>.
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
