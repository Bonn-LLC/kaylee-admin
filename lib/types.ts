// Kiểu dùng chung của app admin (khớp với JSON trả về từ API)
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
export type BookingSource = 'ONLINE' | 'WALKIN'

export type BookingService = {
  vi: string
  en: string
  price: string
  category: string
  isCustom?: boolean
}

export type BookingStaff = { id: number; name: string; photoUrl: string | null }

export type Booking = {
  id: number
  customerName: string
  phone: string
  source: BookingSource
  services: BookingService[]
  totalPrice: number
  bookingDate: string
  bookingTime: string
  status: BookingStatus
  note: string | null
  cancelReason: string | null
  staff: BookingStaff | null
  claimedAt: string | null
  completedAt: string | null
  createdAt: string
}

export type StaffMember = {
  id: number
  username: string
  name: string
  dob: string
  phone: string | null
  photoUrl: string | null
  isActive: boolean
  createdAt: string
  claimedCount?: number
  completedCount?: number
}
