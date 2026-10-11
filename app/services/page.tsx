import { requireAdmin } from '@/lib/auth'
import ServicesManager from '@/components/ServicesManager'

export const dynamic = 'force-dynamic'

export default async function ServicesPage() {
  const session = await requireAdmin()
  return <ServicesManager session={session} />
}
