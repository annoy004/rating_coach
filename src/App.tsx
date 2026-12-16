import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { SessionProvider, useSession } from './lib/session.tsx'
import { homeFor, type Role } from './lib/users.ts'
import Login from './pages/Login.tsx'
import ManagerDashboard from './pages/ManagerDashboard.tsx'
import EmployeeDashboard from './pages/EmployeeDashboard.tsx'

function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user } = useSession()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={homeFor(user.role)} replace />
  return children
}

function Home() {
  const { user } = useSession()
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />
}

export default function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/manager"
            element={
              <RequireRole role="manager">
                <ManagerDashboard />
              </RequireRole>
            }
          />
          <Route
            path="/me"
            element={
              <RequireRole role="employee">
                <EmployeeDashboard />
              </RequireRole>
            }
          />
          <Route path="*" element={<Home />} />
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  )
}
