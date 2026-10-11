'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { dismiss, subscribeToasts, type ToastItem, type ToastKind } from '@/lib/toast'

// Nền ĐẶC theo quy ước badge của app — màu nói lên loại thông báo ngay lập tức
const TOAST_STYLE: Record<ToastKind, { className: string; Icon: typeof Info }> = {
  success: { className: 'bg-emerald-600 text-white', Icon: CheckCircle2 },
  error: { className: 'bg-red-600 text-white', Icon: AlertCircle },
  info: { className: 'bg-camel-800 text-camel-50', Icon: Info },
}

/**
 * Đặt một lần ở gốc mỗi trang (sau <AdminHeader />, KHÔNG đặt trong header —
 * backdrop-blur của header phá vỡ position:fixed như rule modal).
 * Mobile: nằm trên bottom nav; từ md: góc phải dưới.
 */
export default function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([])

  useEffect(() => subscribeToasts(setItems), [])

  if (items.length === 0) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end"
      role="status"
      aria-live="polite"
    >
      {items.map((item) => {
        const { className, Icon } = TOAST_STYLE[item.kind]
        return (
          <div
            key={item.id}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-2xl px-4 py-3 shadow-lg shadow-camel-900/25 animate-in fade-in slide-in-from-bottom-2 ${className}`}
          >
            <Icon size={17} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1 text-sm font-medium leading-snug">{item.message}</p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Đóng thông báo"
              className="shrink-0 rounded-full p-0.5 opacity-70 transition hover:opacity-100"
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
