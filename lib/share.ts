// Tạo link hóa đơn và chia sẻ — dùng chung cho dashboard và trang đơn hàng.
import { toast } from '@/lib/toast'
// Ưu tiên navigator.share; không hỗ trợ thì copy link (caller hiện "Đã copy ✓").
import type { Booking } from '@/lib/types'

export async function shareBooking(
  booking: Pick<Booking, 'id' | 'customerName'>,
): Promise<'shared' | 'copied' | 'failed'> {
  let url = ''
  try {
    const res = await fetch(`/api/bookings/${booking.id}/share`, { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(data.error || 'Không thể tạo link chia sẻ.')
      return 'failed'
    }
    url = data.shareUrl ?? ''
  } catch {
    toast.error('Không thể kết nối máy chủ.')
    return 'failed'
  }

  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({
        title: 'Hóa đơn — Kaylee Beauty Studio',
        text: `Hóa đơn dịch vụ của ${booking.customerName}`,
        url,
      })
      return 'shared'
    }
  } catch {
    // khách/người dùng đóng khung chia sẻ hoặc không hỗ trợ — rơi xuống copy link
  }
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    toast.info(`Link hóa đơn: ${url}`)
    return 'copied'
  }
}
