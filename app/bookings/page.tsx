import { requireAdmin } from '@/lib/auth'
import AllBookings from '@/components/AllBookings'

export const dynamic = 'force-dynamic'

export default async function BookingsPage() {
  const session = await requireAdmin()
  return <AllBookings session={session} />
}
