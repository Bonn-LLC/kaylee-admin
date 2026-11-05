'use client'

// Popup xác nhận dùng chung (VD: trước khi bấm Hoàn thành)
export default function ConfirmDialog({
  title,
  description,
  confirmLabel = 'Xác nhận',
  busyLabel = 'Đang xử lý...',
  busy = false,
  onCancel,
  onConfirm,
}: {
  title: string
  description?: string
  confirmLabel?: string
  busyLabel?: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    // Mobile: bottom sheet; từ sm: dialog căn giữa
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-camel-900/40 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onCancel}
    >
      <div
        className="w-full rounded-t-[2rem] bg-camel-50 p-5 shadow-2xl sm:max-w-md sm:rounded-[2rem] sm:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="font-serif text-xl text-camel-900 sm:text-2xl">{title}</h2>
        {description && <p className="mt-2 text-sm text-camel-600">{description}</p>}
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            onClick={onCancel}
            className="min-h-11 flex-1 rounded-full border border-camel-300 bg-camel-100 px-5 py-2.5 text-sm font-medium text-camel-800 transition hover:bg-camel-200 sm:flex-none"
          >
            Đóng
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="min-h-11 flex-1 rounded-full bg-camel-800 px-5 py-2.5 text-sm font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-60 sm:flex-none"
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
