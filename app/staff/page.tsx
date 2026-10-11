import { requireAdmin } from '@/lib/auth'
import StaffManager from '@/components/StaffManager'

export const dynamic = 'force-dynamic'

export default async function StaffPage() {
  const session = await requireAdmin()
  return <StaffManager session={session} />
}
