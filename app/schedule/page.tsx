import { requireAdmin } from '@/lib/auth'
import ScheduleManager from '@/components/ScheduleManager'

export const dynamic = 'force-dynamic'

export default async function SchedulePage() {
  const session = await requireAdmin()
  return <ScheduleManager session={session} />
}
