import { createContext, useContext, useState, type ReactNode } from 'react'
import { findUser, type User } from './users.ts'

const STORAGE_KEY = 'cpl.session.userId'

interface Session {
  user: User | null
  signIn: (user: User) => void
  signOut: () => void
}

const SessionContext = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(
    () => findUser(localStorage.getItem(STORAGE_KEY)) ?? null,
  )

  const signIn = (u: User) => {
    localStorage.setItem(STORAGE_KEY, u.id)
    setUser(u)
  }
  const signOut = () => {
    localStorage.removeItem(STORAGE_KEY)
    setUser(null)
  }

  return <SessionContext value={{ user, signIn, signOut }}>{children}</SessionContext>
}

export function useSession(): Session {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>')
  return ctx
}
