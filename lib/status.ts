// Nhãn / màu trạng thái + helper hiển thị dùng chung cho dashboard, trang đơn hàng và dashboard staff
import type { BookingStatus } from '@/lib/types'

export const STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
}

export const STATUS_STYLE: Record<BookingStatus, string> = {
  PENDING: 'bg-amber-500 text-white',
  CONFIRMED: 'bg-emerald-600 text-white',
  COMPLETED: 'bg-violet-600 text-white',
  CANCELLED: 'bg-red-600 text-white',
}

export const STATUS_OPTIONS: { value: '' | BookingStatus; label: string; dot: string }[] = [
  { value: '', label: 'Tất cả trạng thái', dot: 'bg-camel-300' },
  { value: 'PENDING', label: 'Chờ xác nhận', dot: 'bg-amber-400' },
  { value: 'CONFIRMED', label: 'Đã xác nhận', dot: 'bg-emerald-500' },
  { value: 'COMPLETED', label: 'Hoàn thành', dot: 'bg-camel-700' },
  { value: 'CANCELLED', label: 'Đã hủy', dot: 'bg-red-400' },
]

export function pad(value: number) {
  return String(value).padStart(2, '0')
}

/** '2026-09-30' → '30/09/2026' */
export function formatDate(value: string) {
  return value.split('-').reverse().join('/')
}

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

/** '2026-09-30' → 'T3' (thứ trong tuần, tách chuỗi để tránh lệch múi giờ) */
export function weekdayShort(value: string) {
  const [y, m, d] = value.split('-').map(Number)
  return WEEKDAY_SHORT[new Date(y, m - 1, d).getDay()]
}

export function formatMoney(value: number) {
  return `${value.toLocaleString('vi-VN')}₫`
}

export function formatCreatedAt(value: string) {
  const date = new Date(value)
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function monthLabel(month: string) {
  const [year, m] = month.split('-').map(Number)
  return `Tháng ${m} Năm ${year}`
}

export function shiftMonth(month: string, delta: number) {
  const [year, m] = month.split('-').map(Number)
  const date = new Date(year, m - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}
