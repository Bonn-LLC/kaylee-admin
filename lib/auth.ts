import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export type SessionRole = 'admin' | 'staff'
export type Session = {
  username: string
  role: SessionRole
  id?: number
  name?: string
  photoUrl?: string | null
}

// Dùng lại tên cũ cho chỗ nào chỉ cần username
export type AdminSession = Session

// Backend NestJS (kaylee-api). Trên Vercel set biến API_URL (VD: http://<vps>:3001).
const API_URL = (process.env.API_URL || 'http://localhost:3001').replace(/\/$/, '')

// Kiểm tra session (admin hoặc staff) bằng cách hỏi trực tiếp backend
// (không còn tự verify HMAC ở frontend — logic auth sống ở kaylee-api).
export async function getSession(): Promise<Session | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get('kaylee_admin_session')?.value
  if (!token) return null
  try {
    const res = await fetch(`${API_URL}/api/auth/me`, {
      headers: { cookie: `kaylee_admin_session=${token}` },
      cache: 'no-store',
    })
    if (!res.ok) return null
    return (await res.json()) as Session
  } catch {
    return null
  }
}

/** Bất kỳ ai đã đăng nhập (admin hoặc staff) */
export async function requireSession(): Promise<Session> {
  const session = await getSession()
  if (!session) redirect('/login')
  return session
}

/** Chỉ dành cho admin — staff bị đẩy về trang chủ (dashboard của staff) */
export async function requireAdmin(): Promise<Session> {
  const session = await requireSession()
  if (session.role !== 'admin') redirect('/')
  return session
}
