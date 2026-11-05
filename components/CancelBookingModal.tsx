'use client'

import { useState } from 'react'
import { formatDate, formatMoney } from '@/lib/status'
import type { Booking } from '@/lib/types'

const CANCEL_REASONS = [
  'Khách yêu cầu hủy',
  'Khách không đến',
  'Đặt trùng lịch',
  'Tiệm bận đột xuất',
]

// Modal hủy lịch dùng chung cho dashboard và trang đơn hàng
export default function CancelBookingModal({
  booking,
  busy,
  onClose,
  onConfirm,
}: {
  booking: Booking
  busy: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')

  return (
    // Mobile: bottom sheet; từ sm: dialog căn giữa
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-camel-900/40 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full rounded-t-[2rem] bg-camel-50 p-5 shadow-2xl sm:max-w-md sm:rounded-[2rem] sm:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="font-serif text-xl text-camel-900 sm:text-2xl">
          Hủy lịch của {booking.customerName}?
        </h2>
        <p className="mt-1 text-sm text-camel-600">
          {formatDate(booking.bookingDate)} · {booking.bookingTime} ·{' '}
          {formatMoney(booking.totalPrice)}
        </p>
        <p className="mt-5 text-sm font-semibold text-camel-900">Lý do hủy *</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {CANCEL_REASONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setReason(option)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                reason === option
                  ? 'bg-camel-800 text-camel-50'
                  : 'border border-camel-200 bg-camel-100 text-camel-700 hover:bg-camel-200'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          placeholder="Nhập lý do hủy lịch..."
          className="mt-3 w-full rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-sm outline-none ring-camel-400 focus:ring-2"
        />
        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="min-h-11 flex-1 rounded-full border border-camel-300 bg-camel-100 px-5 py-2.5 text-sm font-medium text-camel-800 transition hover:bg-camel-200 sm:flex-none"
          >
            Đóng
          </button>
          <button
            onClick={() => onConfirm(reason.trim())}
            disabled={busy || reason.trim().length === 0}
            className="min-h-11 flex-1 rounded-full bg-red-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50 sm:flex-none"
          >
            {busy ? 'Đang hủy...' : 'Xác nhận hủy'}
          </button>
        </div>
      </div>
    </div>
  )
}
