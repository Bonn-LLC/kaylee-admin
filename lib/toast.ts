// Hệ thống thông báo toast thay cho window.alert — store module-level nên gọi được
// từ bất kỳ đâu (helper async, lib) mà không cần Context Provider.
// Cách dùng: import { toast } from '@/lib/toast'  →  toast.error('...') / toast.success('...') / toast.info('...')
// Hiển thị: render <Toaster /> một lần ở gốc mỗi trang (cạnh <AdminHeader />).

export type ToastKind = 'success' | 'error' | 'info'
export type ToastItem = { id: number; kind: ToastKind; message: string }

let items: ToastItem[] = []
let nextId = 1
const listeners = new Set<(current: ToastItem[]) => void>()

function notify() {
  for (const listener of listeners) listener(items)
}

function push(kind: ToastKind, message: string, durationMs: number) {
  const item: ToastItem = { id: nextId++, kind, message }
  items = [...items, item]
  notify()
  setTimeout(() => dismiss(item.id), durationMs)
}

export function dismiss(id: number) {
  if (!items.some((item) => item.id === id)) return
  items = items.filter((item) => item.id !== id)
  notify()
}

export function subscribeToasts(listener: (current: ToastItem[]) => void) {
  listeners.add(listener)
  listener(items)
  return () => {
    listeners.delete(listener)
  }
}

export const toast = {
  /** Thao tác thành công — tự tắt sau 4s */
  success: (message: string) => push('success', message, 4000),
  /** Lỗi từ server/kết nối — giữ 6s để kịp đọc */
  error: (message: string) => push('error', message, 6000),
  /** Thông tin trung lập (VD: link cần đọc) — giữ 8s */
  info: (message: string) => push('info', message, 8000),
}
