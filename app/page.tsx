import { requireSession } from '@/lib/auth'
import AdminDashboard from '@/components/AdminDashboard'
import StaffDashboard from '@/components/StaffDashboard'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const session = await requireSession()
  if (session.role === 'staff') return <StaffDashboard session={session} />
  return <AdminDashboard session={session} />
}
