// Hardcoded users (the brief says no auth system is needed).
// Every account uses the same demo password.

export type Role = 'manager' | 'employee'

export interface User {
  id: string
  username: string
  name: string
  role: Role
  title: string
}

export const DEMO_PASSWORD = 'crystal123'

export const MANAGER: User = {
  id: 'm01',
  username: 'manager',
  name: 'Meera Kapoor',
  role: 'manager',
  title: 'Operations Manager',
}

const employeeSeed: [string, string][] = [
  ['Aarav Sharma', 'Cold Storage Supervisor'],
  ['Diya Patel', 'Logistics Coordinator'],
  ['Rohan Verma', 'Fleet Technician'],
  ['Ananya Iyer', 'Quality Analyst'],
  ['Kabir Singh', 'Warehouse Associate'],
  ['Ishita Nair', 'Inventory Controller'],
  ['Vihaan Reddy', 'Refrigeration Engineer'],
  ['Saanvi Gupta', 'Customer Success Executive'],
  ['Arjun Mehta', 'Dispatch Planner'],
  ['Kiara Joshi', 'HR Generalist'],
  ['Aditya Rao', 'Maintenance Lead'],
  ['Myra Das', 'Procurement Executive'],
  ['Reyansh Kulkarni', 'Driver Lead'],
  ['Tara Menon', 'Data Analyst'],
  ['Krish Malhotra', 'Warehouse Associate'],
  ['Aisha Khan', 'Compliance Officer'],
  ['Dev Chatterjee', 'Fleet Technician'],
  ['Nisha Pillai', 'Accounts Executive'],
  ['Yash Bansal', 'Route Planner'],
  ['Zara Fernandes', 'Sales Executive'],
]

export const EMPLOYEES: User[] = employeeSeed.map(([name, title], i) => {
  const n = String(i + 1).padStart(2, '0')
  return {
    id: `e${n}`,
    username: name.split(' ')[0].toLowerCase(),
    name,
    role: 'employee',
    title,
  }
})

export const USERS: User[] = [MANAGER, ...EMPLOYEES]

export function findUser(id: string | null | undefined): User | undefined {
  return USERS.find((u) => u.id === id)
}

export function authenticate(username: string, password: string): User | null {
  const user = USERS.find((u) => u.username === username.trim().toLowerCase())
  return user && password === DEMO_PASSWORD ? user : null
}

export const homeFor = (role: Role) => (role === 'manager' ? '/manager' : '/me')
