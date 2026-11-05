'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ban, CalendarDays, Check, CheckCheck, Clock3, Pencil, Phone, Wallet } from 'lucide-react'
import AdminHeader from '@/components/AdminHeader'
import Toaster from '@/components/Toaster'
import ConfirmDialog from '@/components/ConfirmDialog'
import EditServicesModal from '@/components/EditServicesModal'
import {
  formatDate,
  formatMoney,
  monthLabel,
  shiftMonth,
  STATUS_LABEL,
  STATUS_STYLE,
} from '@/lib/status'
import { toast } from '@/lib/toast'
import type { Session } from '@/lib/auth'
import type { Booking } from '@/lib/types'

type MyStats = {
  month: string
  summary: { totalCompleted: number; monthCompleted: number }
  daily: { date: string; count: number }[]
}

type TodayRoster = {
  date: string
  closed: boolean
  shifts: {
    staffId: number
    staffName: string
    startTime: string
    endTime: string
    isMe: boolean
  }[]
}

const AVAILABLE_PAGE_SIZE = 10
const MINE_PAGE_SIZE = 10

const MY_STATUS_OPTIONS = [
  { value: 'upcoming', label: 'Sắp tới' },
  { value: 'all', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'COMPLETED', label: 'Hoàn thành' },
  { value: 'CANCELLED', label: 'Đã hủy' },
]

const selectClass =
  'rounded-lg sm:rounded-xl border border-camel-200 bg-camel-50 px-2.5 py-2 text-xs text-camel-800 outline-none ring-camel-400 focus:ring-2 sm:px-3 sm:py-2.5 sm:text-sm'

export default function StaffDashboard({ session }: { session: Session }) {
  const router = useRouter()
  const myId = session.id
  const displayName = session.name ?? session.username

  const [myStats, setMyStats] = useState<MyStats | null>(null)
  const [todayRoster, setTodayRoster] = useState<TodayRoster | null>(null)
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [available, setAvailable] = useState<Booking[]>([])
  const [availablePage, setAvailablePage] = useState(1)
  const [availableTotal, setAvailableTotal] = useState(0)
  const [availableTotalPages, setAvailableTotalPages] = useState(1)
  const [mineUpcomingTotal, setMineUpcomingTotal] = useState(0)
  const [mineList, setMineList] = useState<Booking[]>([])
  const [minePage, setMinePage] = useState(1)
  const [mineTotal, setMineTotal] = useState(0)
  const [mineTotalPages, setMineTotalPages] = useState(1)
  const [mineStatus, setMineStatus] = useState('upcoming')
  const [mineDate, setMineDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [completeTarget, setCompleteTarget] = useState<Booking | null>(null)
  const [editTarget, setEditTarget] = useState<Booking | null>(null)

  // Fetch helper: 401 → về trang login
  const getJson = useCallback(
    async (url: string) => {
      const res = await fetch(url)
      if (res.status === 401) {
        router.replace('/login')
        return null
      }
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setLoadError(data?.error || 'Không thể tải dữ liệu.')
        return null
      }
      return data
    },
    [router],
  )

  const loadStats = useCallback(async () => {
    const data = await getJson(`/api/stats/mine?month=${month}`)
    if (data && !data.error) setMyStats(data)
  }, [getJson, month])

  const loadTodayRoster = useCallback(async () => {
    const data = await getJson('/api/schedule/today')
    if (data && !data.error) setTodayRoster(data)
  }, [getJson])

  const loadAvailable = useCallback(async () => {
    const data = await getJson(
      `/api/bookings/available?page=${availablePage}&pageSize=${AVAILABLE_PAGE_SIZE}`,
    )
    if (data && !data.error) {
      setAvailable(data.bookings ?? [])
      setAvailableTotal(data.total ?? 0)
      setAvailableTotalPages(data.totalPages ?? 1)
    }
  }, [getJson, availablePage])

  const loadMine = useCallback(async () => {
    // Đếm cho thẻ thống kê "Lịch sắp tới của tôi"
    const peek = await getJson('/api/bookings/mine?status=upcoming&page=1&pageSize=1')
    if (peek && !peek.error) setMineUpcomingTotal(peek.total ?? 0)
    const params = new URLSearchParams({
      status: mineStatus,
      page: String(minePage),
      pageSize: String(MINE_PAGE_SIZE),
    })
    if (mineDate) params.set('date', mineDate)
    const data = await getJson(`/api/bookings/mine?${params.toString()}`)
    if (data && !data.error) {
      setMineList(data.bookings ?? [])
      setMineTotal(data.total ?? 0)
      setMineTotalPages(data.totalPages ?? 1)
    }
  }, [getJson, mineStatus, mineDate, minePage])

  useEffect(() => {
    let alive = true
    Promise.all([loadStats(), loadTodayRoster(), loadAvailable(), loadMine()]).finally(() => {
      if (alive) setLoading(false)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, availablePage, minePage, mineStatus, mineDate])

  const reloadAll = () => {
    loadStats()
    loadTodayRoster()
    loadAvailable()
    loadMine()
  }

  const act = async (url: string, method: string, body?: unknown) => {
    const id = body ? null : Number(url.match(/(\d+)/)?.[1])
    setBusyId(id ?? -1)
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Không thể thực hiện. Vui lòng thử lại.')
        return false
      }
      return true
    } catch {
      toast.error('Không thể kết nối máy chủ.')
      return false
    } finally {
      setBusyId(null)
    }
  }

  const claim = async (booking: Booking) => {
    if (await act(`/api/bookings/${booking.id}/claim`, 'POST')) reloadAll()
  }
  const release = async (booking: Booking) => {
    if (await act(`/api/bookings/${booking.id}/release`, 'POST')) reloadAll()
  }
  const complete = async (booking: Booking) => {
    if (await act(`/api/bookings/${booking.id}`, 'PATCH', { status: 'COMPLETED' })) reloadAll()
  }

  const maxDayCount = Math.max(1, ...(myStats?.daily ?? []).map((day) => day.count))
  const today = (() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  })()

  const cards = [
    { label: 'Tổng đơn đã làm', value: String(myStats?.summary.totalCompleted ?? 0) },
    { label: 'Hoàn thành tháng này', value: String(myStats?.summary.monthCompleted ?? 0) },
    { label: 'Lịch sắp tới của tôi', value: String(mineUpcomingTotal) },
    { label: 'Lịch chờ nhận', value: String(availableTotal) },
  ]

  const renderBookingRow = (booking: Booking, mode: 'available' | 'mine') => {
    const busy = busyId === booking.id
    const services = booking.services ?? []
    const isMine = booking.staff?.id != null && booking.staff.id === myId
    return (
      <article
        key={booking.id}
        className={`rounded-2xl border p-4 transition hover:shadow-sm ${isMine ? 'border-camel-500 bg-camel-100/60' : 'border-camel-200 bg-camel-50'}`}
      >
        <div className="grid gap-3 md:grid-cols-[auto_1.4fr_1fr_auto] md:items-center">
          <div className="flex items-center gap-2 md:flex-col md:items-start">
            <p className="inline-flex items-center gap-1.5 font-serif text-base font-semibold text-camel-900">
              <CalendarDays size={14} className="text-camel-500" />{' '}
              {formatDate(booking.bookingDate)}
            </p>
            <p className="inline-flex items-center gap-1.5 text-sm text-camel-700">
              <Clock3 size={14} className="text-camel-500" /> {booking.bookingTime}
            </p>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-serif text-lg text-camel-900">{booking.customerName}</h3>
              {isMine && (
                <span className="rounded-full bg-camel-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-camel-50">
                  Của bạn
                </span>
              )}
              {booking.staff && !isMine && (
                <span className="rounded-full bg-camel-100 px-2 py-0.5 text-[10px] font-semibold text-camel-600">
                  {booking.staff.name} đã nhận
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-sm text-camel-700">
              {services[0]?.vi ?? '—'}
              {services.length > 1 && (
                <span className="text-camel-500"> +{services.length - 1} dịch vụ khác</span>
              )}
            </p>
            {booking.phone ? (
              <a
                href={`tel:${booking.phone}`}
                className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-camel-600 transition hover:text-camel-500"
              >
                <Phone size={11} /> {booking.phone}
              </a>
            ) : (
              <p className="mt-0.5 text-xs text-camel-400">Không có SĐT</p>
            )}
          </div>
          <div>
            <p className="text-sm font-semibold text-camel-800">
              {formatMoney(booking.totalPrice)}
            </p>
            <p className="mt-1">
              <span
                className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${STATUS_STYLE[booking.status]}`}
              >
                {STATUS_LABEL[booking.status]}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2 md:justify-end">
            {mode === 'available' && !booking.staff && (
              <button
                onClick={() => claim(booking)}
                disabled={busy}
                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-camel-800 px-3 py-1.5 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:flex-none"
              >
                <Check size={13} /> Nhận lịch
              </button>
            )}
            {isMine && booking.status === 'CONFIRMED' && (
              <button
                onClick={() => setCompleteTarget(booking)}
                disabled={busy}
                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-camel-800 px-3 py-1.5 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:flex-none"
              >
                <CheckCheck size={13} /> Hoàn thành
              </button>
            )}
            {isMine && booking.status === 'CONFIRMED' && (
              <button
                onClick={() => setEditTarget(booking)}
                disabled={busy}
                title="Đổi dịch vụ cho khách — tổng tiền tính lại theo giá mới"
                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-camel-200 bg-camel-100 px-3 py-1.5 text-xs font-medium text-camel-700 transition hover:bg-camel-200 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:flex-none"
              >
                <Pencil size={13} /> Sửa dịch vụ
              </button>
            )}
            {isMine && (booking.status === 'PENDING' || booking.status === 'CONFIRMED') && (
              <button
                onClick={() => release(booking)}
                disabled={busy}
                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:flex-none"
              >
                <Ban size={13} /> Trả lịch
              </button>
            )}
          </div>
        </div>
      </article>
    )
  }

  return (
    <div className="min-h-screen bg-camel-50 text-camel-900">
      <AdminHeader session={session} onCreated={reloadAll} />
      <Toaster />

      <main className="mx-auto max-w-7xl px-5 pb-20 pt-8 lg:px-10">
        <p className="hidden text-xs text-camel-500 md:block">Xin chào, {displayName}</p>

        <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-4">
          {cards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-camel-200 bg-camel-100/50 p-4"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-camel-600">
                {card.label}
              </p>
              <p className="mt-2 font-serif text-2xl text-camel-900">{card.value}</p>
            </div>
          ))}
        </div>

        {/* Hôm nay ai làm — roster từ lịch làm việc admin khai báo */}
        <section className="mt-4 rounded-2xl border border-camel-200 bg-camel-50 p-4">
          <h2 className="inline-flex items-center gap-2 font-serif text-lg text-camel-900">
            <CalendarDays size={16} className="text-camel-600" /> Hôm nay ai làm
          </h2>
          {todayRoster === null ? (
            <p className="mt-2 text-sm text-camel-500">Đang tải...</p>
          ) : todayRoster.closed ? (
            <p className="mt-2 text-sm text-camel-600">Salon đóng cửa hôm nay.</p>
          ) : todayRoster.shifts.length === 0 ? (
            <p className="mt-2 text-sm text-camel-600">
              Hôm nay không có nhân viên nào làm — không nhận đặt lịch.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {todayRoster.shifts.map((shift) => (
                <span
                  key={`${shift.staffId}-${shift.startTime}-${shift.endTime}`}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    shift.isMe
                      ? 'bg-camel-800 text-camel-50'
                      : 'border border-camel-200 bg-camel-100/60 text-camel-700'
                  }`}
                >
                  {shift.staffName}
                  <span
                    className={
                      shift.isMe ? 'font-normal text-camel-200' : 'font-normal text-camel-500'
                    }
                  >
                    {shift.startTime}–{shift.endTime}
                  </span>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Chart cá nhân: số đơn đã hoàn thành theo ngày */}
        <section className="mt-6 rounded-2xl border border-camel-200 bg-camel-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="inline-flex items-center gap-2 font-serif text-xl text-camel-900">
                <Wallet size={17} className="text-camel-600" /> Số đơn đã làm theo ngày
              </h2>
              <p className="mt-1 text-xs text-camel-600">
                Lịch bạn đã hoàn thành trong tháng · {myStats?.summary.totalCompleted ?? 0} đơn từ
                trước tới nay
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-full text-lg text-camel-700 transition hover:bg-camel-100"
                aria-label="Tháng trước"
              >
                ‹
              </button>
              <span className="min-w-32 text-center text-xs font-bold uppercase tracking-wide text-camel-700">
                {monthLabel(month)}
              </span>
              <button
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-full text-lg text-camel-700 transition hover:bg-camel-100"
                aria-label="Tháng sau"
              >
                ›
              </button>
            </div>
          </div>
          <div className="mt-5 flex h-40 items-end gap-[3px]">
            {(myStats?.daily ?? []).map((day) => {
              const height =
                day.count > 0 ? Math.max(8, Math.round((day.count / maxDayCount) * 100)) : 3
              const isToday = day.date === today
              return (
                <div
                  key={day.date}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                  title={`${formatDate(day.date)}: ${day.count} đơn`}
                >
                  {day.count > 0 && (
                    <span className="text-[10px] font-semibold text-camel-700">{day.count}</span>
                  )}
                  <div
                    className={`w-full rounded-t-md transition-all ${isToday ? 'bg-camel-500' : day.count > 0 ? 'bg-camel-800' : 'bg-camel-200'}`}
                    style={{ height: `${height}%` }}
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-1.5 flex gap-[3px]">
            {(myStats?.daily ?? []).map((day) => (
              <span
                key={day.date}
                className={`min-w-0 flex-1 text-center text-[8px] ${day.date === today ? 'font-bold text-camel-800' : 'text-camel-500'}`}
              >
                {Number(day.date.slice(-2))}
              </span>
            ))}
          </div>
        </section>

        {loadError && (
          <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {loadError}
          </p>
        )}

        {/* Nhận lịch */}
        <section className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-xl text-camel-900">Lịch chờ nhận</h2>
            {availableTotalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setAvailablePage((current) => Math.max(1, current - 1))}
                  disabled={availablePage <= 1}
                  className="min-h-9 rounded-full border border-camel-300 bg-camel-100 px-3 py-1.5 text-xs font-medium text-camel-800 transition hover:bg-camel-200 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px]"
                >
                  Trước
                </button>
                <span className="text-xs font-semibold text-camel-600">
                  {availablePage}/{availableTotalPages}
                </span>
                <button
                  onClick={() =>
                    setAvailablePage((current) => Math.min(availableTotalPages, current + 1))
                  }
                  disabled={availablePage >= availableTotalPages}
                  className="min-h-9 rounded-full border border-camel-300 bg-camel-100 px-3 py-1.5 text-xs font-medium text-camel-800 transition hover:bg-camel-200 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px]"
                >
                  Sau
                </button>
              </div>
            )}
          </div>
          <p className="mt-1 text-xs text-camel-600">
            Những lịch admin đã xác nhận sẽ hiện ở đây — lịch nào phù hợp thì bấm “Nhận lịch”.
          </p>
          <div className="mt-4 space-y-3">
            {loading ? (
              Array.from({ length: 2 }).map((_, index) => (
                <div
                  key={index}
                  className="h-20 animate-pulse rounded-2xl border border-camel-200 bg-camel-100/50"
                />
              ))
            ) : available.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-camel-300 bg-camel-100/30 p-10 text-center">
                <p className="font-serif text-xl text-camel-800">Chưa có lịch nào chờ nhận</p>
                <p className="mt-2 text-sm text-camel-600">
                  Lịch mới sẽ hiện ở đây khi khách đặt hoặc admin thêm.
                </p>
              </div>
            ) : (
              available.map((booking) => renderBookingRow(booking, 'available'))
            )}
          </div>
        </section>

        {/* Lịch của tôi */}
        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl text-camel-900">Lịch của tôi</h2>
              <p className="mt-1 text-xs text-camel-600">{mineTotal} lịch</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={mineStatus}
                onChange={(event) => {
                  setMineStatus(event.target.value)
                  setMinePage(1)
                }}
                className={`${selectClass} min-h-9 flex-1 sm:min-h-10 sm:flex-none`}
                aria-label="Lọc theo trạng thái"
              >
                {MY_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={mineDate}
                onChange={(event) => {
                  setMineDate(event.target.value)
                  setMinePage(1)
                }}
                className={`${selectClass} min-h-9 min-w-0 flex-1 sm:min-h-10 sm:flex-none`}
                aria-label="Lọc theo ngày"
              />
              {(mineStatus !== 'upcoming' || mineDate) && (
                <button
                  onClick={() => {
                    setMineStatus('upcoming')
                    setMineDate('')
                    setMinePage(1)
                  }}
                  className="min-h-9 rounded-full border border-camel-300 bg-camel-100 px-3 py-1.5 text-xs font-medium text-camel-800 transition hover:bg-camel-200 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px]"
                >
                  Xóa lọc
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {loading ? (
              Array.from({ length: 2 }).map((_, index) => (
                <div
                  key={index}
                  className="h-20 animate-pulse rounded-2xl border border-camel-200 bg-camel-100/50"
                />
              ))
            ) : mineList.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-camel-300 bg-camel-100/30 p-10 text-center">
                <p className="font-serif text-xl text-camel-800">
                  {mineStatus === 'upcoming' && !mineDate
                    ? 'Chưa nhận lịch nào'
                    : 'Không có lịch nào khớp bộ lọc'}
                </p>
                <p className="mt-2 text-sm text-camel-600">
                  {mineStatus === 'upcoming' && !mineDate
                    ? 'Bấm “Nhận lịch” ở danh sách phía trên để nhận lịch phù hợp.'
                    : 'Thử đổi trạng thái hoặc chọn ngày khác.'}
                </p>
              </div>
            ) : (
              mineList.map((booking) => renderBookingRow(booking, 'mine'))
            )}
          </div>

          {mineTotalPages > 1 && (
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-sm text-camel-600">
                Trang {minePage}/{mineTotalPages} · {mineTotal} lịch
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setMinePage((current) => Math.max(1, current - 1))}
                  disabled={minePage <= 1}
                  className="min-h-9 rounded-full border border-camel-300 bg-camel-100 px-3 py-1.5 text-xs font-medium text-camel-800 transition hover:bg-camel-200 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px]"
                >
                  Trước
                </button>
                <button
                  onClick={() => setMinePage((current) => Math.min(mineTotalPages, current + 1))}
                  disabled={minePage >= mineTotalPages}
                  className="min-h-9 rounded-full bg-camel-800 px-3 py-1.5 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px]"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {completeTarget && (
        <ConfirmDialog
          title={`Hoàn thành lịch của ${completeTarget.customerName}?`}
          description={`${formatDate(completeTarget.bookingDate)} · ${completeTarget.bookingTime} · ${formatMoney(completeTarget.totalPrice)}`}
          confirmLabel="Hoàn thành"
          busy={busyId === completeTarget.id}
          onCancel={() => setCompleteTarget(null)}
          onConfirm={async () => {
            await complete(completeTarget)
            setCompleteTarget(null)
          }}
        />
      )}

      {editTarget && (
        <EditServicesModal
          booking={editTarget}
          busy={busyId === editTarget.id}
          onClose={() => setEditTarget(null)}
          onSaved={() => {
            setEditTarget(null)
            loadMine()
          }}
        />
      )}
    </div>
  )
}
