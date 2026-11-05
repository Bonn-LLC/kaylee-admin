'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, Plus, Search, X } from 'lucide-react'
import { formatPriceVnd, parsePriceVnd } from '@/lib/booking'
import { toast } from '@/lib/toast'
import { formatDate, formatMoney } from '@/lib/status'
import type { Booking, BookingService } from '@/lib/types'

type CatalogService = {
  id: number
  name: string
  nameEn: string
  price: string
  image: string | null
}
type CatalogCategory = { id: number; name: string; services: CatalogService[] }

// Mục dịch vụ dạng phẳng khớp với snapshot JSON lưu trong booking
type FlatService = { vi: string; en: string; price: string; category: string; isCustom?: boolean }

// Dịch vụ tự điền khi không có trong danh mục
type CustomItem = { key: string; vi: string; price: string }

let customKey = 0

/**
 * Sửa dịch vụ của đơn (khách thêm/bớt dịch vụ trong quá trình làm) — tổng tiền tính lại theo giá mới.
 * Đơn COMPLETED/CANCELLED không có nút mở modal này; server vẫn chặn lần chốt cuối.
 */
export default function EditServicesModal({
  booking,
  busy,
  onClose,
  onSaved,
}: {
  booking: Booking
  busy: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [current, setCurrent] = useState<BookingService[]>(() =>
    booking.services.map((service) => ({ ...service })),
  )
  const [customItems, setCustomItems] = useState<CustomItem[]>([])
  const [showCustom, setShowCustom] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customPrice, setCustomPrice] = useState('')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [catalog, setCatalog] = useState<CatalogCategory[]>([])
  const [catalogLoading, setCatalogLoading] = useState(true)
  // Lỗi từ máy chủ hiển thị ở đầu modal; lỗi "chưa chọn dịch vụ" hiển thị ngay trên danh sách
  const [serverError, setServerError] = useState('')
  const [servicesError, setServicesError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/catalog')
      .then((res) => (res.ok ? res.json() : { categories: [] }))
      .then((data) => {
        if (!alive) return
        const cats = (data?.categories ?? []) as CatalogCategory[]
        setCatalog(cats)
        setCategory(cats[0]?.name ?? '')
        setCatalogLoading(false)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const flat: FlatService[] = useMemo(
    () =>
      catalog.flatMap((cat) =>
        cat.services.map((service) => ({
          vi: service.name,
          en: service.nameEn || service.name,
          price: service.price,
          category: cat.name,
        })),
      ),
    [catalog],
  )

  // Dịch vụ hiện tại của đơn KHÔNG có trong danh mục (tự điền lần trước) — hiện như chip removable
  const legacyCustom: CustomItem[] = useMemo(
    () =>
      current
        .filter((service) => !flat.some((item) => item.vi === service.vi))
        .map((service) => ({
          key: `legacy-${service.vi}`,
          vi: service.vi,
          price: String(parsePriceVnd(service.price)),
        })),
    [current, flat],
  )

  const visibleServices = useMemo(
    () =>
      catalog
        .filter((cat) => cat.name === category)
        .flatMap((cat) => cat.services.map((service) => ({ service })))
        .filter(({ service }) =>
          `${service.name} ${service.nameEn}`.toLowerCase().includes(search.toLowerCase()),
        ),
    [catalog, category, search],
  )

  const total =
    current.reduce((sum, service) => sum + parsePriceVnd(service.price), 0) +
    customItems.reduce((sum, item) => sum + Number(item.price || 0), 0)
  const totalCount = current.length + customItems.length

  const hasService = (vi: string) => current.some((service) => service.vi === vi)

  const toggleService = (item: FlatService) => {
    setServicesError('')
    setCurrent((list) =>
      list.some((service) => service.vi === item.vi)
        ? list.filter((service) => service.vi !== item.vi)
        : [...list, { ...item }],
    )
  }

  const removeService = (vi: string) => {
    setServicesError('')
    setCurrent((list) => list.filter((service) => service.vi !== vi))
  }

  // Giá dịch vụ tự điền: chỉ gõ số, hiển thị dạng 450.000
  const priceDigits = customPrice.replace(/\D/g, '').slice(0, 9)
  const priceDisplay = priceDigits ? Number(priceDigits).toLocaleString('vi-VN') : ''

  const addCustomItem = () => {
    const trimmedName = customName.trim()
    if (trimmedName.length < 2 || !priceDigits || Number(priceDigits) <= 0) return
    setCustomItems((list) => [
      ...list,
      { key: `custom-${++customKey}`, vi: trimmedName, price: priceDigits },
    ])
    setCustomName('')
    setCustomPrice('')
  }

  const save = async () => {
    if (saving || busy) return
    if (totalCount === 0) {
      setServicesError('Vui lòng chọn ít nhất một dịch vụ.')
      return
    }
    setServerError('')
    setServicesError('')
    setSaving(true)
    try {
      const res = await fetch(`/api/bookings/${booking.id}/services`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          services: [
            ...current,
            ...customItems.map((item) => ({
              vi: item.vi,
              en: item.vi,
              price: Number(item.price).toLocaleString('vi-VN'),
              category: 'Khác',
              isCustom: true,
            })),
          ],
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setServerError(data.error || 'Không thể cập nhật dịch vụ. Vui lòng thử lại.')
        setSaving(false)
        return
      }
      toast.success('Đã cập nhật dịch vụ cho đơn.')
      onSaved()
    } catch {
      setServerError('Không thể kết nối máy chủ. Vui lòng thử lại.')
      setSaving(false)
    }
  }

  return (
    // Mobile: bottom sheet trượt từ dưới lên; từ sm: dialog căn giữa
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-camel-900/40 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[88vh] w-full flex-col rounded-t-[2rem] bg-camel-50 shadow-2xl sm:h-auto sm:max-h-[85vh] sm:max-w-2xl sm:rounded-[2rem]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-camel-200 px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <h2 className="font-serif text-xl text-camel-900 sm:text-2xl">Sửa dịch vụ đơn</h2>
            <p className="mt-0.5 text-xs text-camel-600">
              {booking.customerName} · {formatDate(booking.bookingDate)} · {booking.bookingTime} ·
              hiện tại {formatMoney(booking.totalPrice)}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full border border-camel-200 bg-camel-100 p-2.5 text-camel-700 transition hover:bg-camel-200"
          >
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {/* Lỗi từ máy chủ (VD: đơn vừa bị hoàn thành bởi người khác) — đặt ở đầu modal */}
          {serverError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {serverError}
            </p>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-camel-900">Dịch vụ trong đơn *</p>
              <span className="text-xs font-semibold text-camel-600">{totalCount} đã chọn</span>
            </div>
            {servicesError && (
              <p className="mt-1 text-xs font-medium text-red-600">{servicesError}</p>
            )}
            {catalogLoading ? (
              <p className="mt-3 text-sm text-camel-500">Đang tải dịch vụ...</p>
            ) : (
              <>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {catalog.map((cat) => (
                    <button
                      type="button"
                      key={cat.id}
                      onClick={() => setCategory(cat.name)}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                        cat.name === category
                          ? 'bg-camel-800 text-camel-50 shadow-sm'
                          : 'border border-camel-200 bg-camel-50 text-camel-700 hover:border-camel-500 hover:bg-camel-100'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
                <div className="relative mt-3">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-camel-500"
                  />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Tìm dịch vụ trong nhóm..."
                    className="w-full rounded-xl border border-camel-200 bg-camel-50 py-2.5 pl-10 pr-4 text-sm outline-none ring-camel-400 focus:ring-2"
                  />
                </div>
                <div className="mt-3 grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {visibleServices.map(({ service }) => {
                    const active = hasService(service.name)
                    return (
                      <button
                        type="button"
                        key={service.id}
                        onClick={() =>
                          toggleService({
                            vi: service.name,
                            en: service.nameEn || service.name,
                            price: service.price,
                            category,
                          })
                        }
                        className={`flex min-h-[52px] items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-camel-700 bg-camel-800 shadow-sm'
                            : 'border-camel-200 bg-camel-50 hover:border-camel-500 hover:bg-camel-100'
                        }`}
                      >
                        <span
                          className={`text-[13px] leading-snug ${active ? 'text-camel-50' : 'text-camel-900'}`}
                        >
                          {service.name}
                        </span>
                        <span
                          className={`flex shrink-0 items-center gap-1.5 text-[13px] font-semibold ${active ? 'text-camel-200' : 'text-camel-700'}`}
                        >
                          {formatPriceVnd(service.price)}
                          {active && <Check size={13} strokeWidth={2.5} />}
                        </span>
                      </button>
                    )
                  })}
                  {visibleServices.length === 0 && (
                    <p className="col-span-full py-4 text-center text-sm text-camel-500">
                      Không tìm thấy dịch vụ nào.
                    </p>
                  )}
                </div>

                {/* Dịch vụ tự điền: dùng khi dịch vụ khách yêu cầu không có trong danh mục */}
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setShowCustom((value) => !value)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-camel-400 bg-camel-50 px-3.5 py-2 text-[13px] font-medium text-camel-700 transition hover:bg-camel-100"
                  >
                    <Plus size={13} /> Dịch vụ khác (tự điền)
                  </button>
                  {showCustom && (
                    <div className="mt-2.5 grid gap-2 rounded-xl border border-camel-200 bg-camel-100/50 p-3 sm:grid-cols-[1.4fr_1fr_auto] sm:items-end">
                      <label className="block text-xs font-semibold text-camel-800">
                        Tên dịch vụ
                        <input
                          value={customName}
                          onChange={(event) => setCustomName(event.target.value)}
                          placeholder="VD: Combo chăm sóc đặc biệt"
                          className="mt-1.5 w-full rounded-lg border border-camel-200 bg-camel-50 px-3 py-2 text-sm font-normal outline-none ring-camel-400 focus:ring-2"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-camel-800">
                        Giá (₫)
                        <input
                          value={priceDisplay}
                          onChange={(event) => setCustomPrice(event.target.value)}
                          placeholder="450.000"
                          inputMode="numeric"
                          className="mt-1.5 w-full rounded-lg border border-camel-200 bg-camel-50 px-3 py-2 text-sm font-normal outline-none ring-camel-400 focus:ring-2"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={addCustomItem}
                        className="rounded-full bg-camel-800 px-4 py-2.5 text-[13px] font-medium text-camel-50 transition hover:bg-camel-700"
                      >
                        Thêm
                      </button>
                    </div>
                  )}
                </div>

                {totalCount > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-camel-200 pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {/* Dịch vụ có trong danh mục: chip đặc; dịch vụ tự điền (legacy + mới thêm): chip nét đứt kèm giá */}
                      {current
                        .filter((service) => !legacyCustom.some((item) => item.vi === service.vi))
                        .map((service) => (
                          <button
                            type="button"
                            key={service.vi}
                            onClick={() => removeService(service.vi)}
                            className="flex items-center gap-1.5 rounded-full bg-camel-800 py-1 pl-2.5 pr-2 text-[11px] font-semibold text-camel-50 transition hover:bg-camel-700"
                            title="Bấm để bỏ dịch vụ này"
                          >
                            <span className="max-w-[180px] truncate">{service.vi}</span>
                            <X size={11} className="text-camel-300" />
                          </button>
                        ))}
                      {[...legacyCustom, ...customItems].map((item) => (
                        <button
                          type="button"
                          key={item.key}
                          onClick={() => {
                            setCustomItems((list) => list.filter((entry) => entry.key !== item.key))
                            if (item.key.startsWith('legacy-')) removeService(item.vi)
                          }}
                          className="flex items-center gap-1.5 rounded-full border border-dashed border-camel-500 bg-camel-100 py-1 pl-2.5 pr-2 text-[11px] font-semibold text-camel-800 transition hover:bg-camel-200"
                          title="Dịch vụ tự điền — bấm để xóa"
                        >
                          <span className="max-w-[180px] truncate">{item.vi}</span>
                          <span className="font-normal text-camel-600">
                            {Number(item.price).toLocaleString('vi-VN')}₫
                          </span>
                          <X size={11} className="text-camel-500" />
                        </button>
                      ))}
                    </div>
                    <p className="text-sm text-camel-800">
                      Tạm tính:{' '}
                      <span className="font-serif text-lg font-semibold">
                        {total.toLocaleString('vi-VN')}₫
                      </span>
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-camel-200 px-5 py-4 sm:px-7">
          <button
            onClick={onClose}
            className="min-h-11 rounded-full border border-camel-300 bg-camel-100 px-6 py-3 text-sm font-medium text-camel-800 transition hover:bg-camel-200"
          >
            Đóng
          </button>
          <button
            onClick={save}
            disabled={saving || busy}
            className="min-h-11 flex-1 rounded-full bg-camel-800 px-7 py-3 text-sm font-semibold text-camel-50 transition hover:bg-camel-700 disabled:opacity-60 sm:flex-none"
          >
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </div>
  )
}
