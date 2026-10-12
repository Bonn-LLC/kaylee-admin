"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Clock3, Plus, Search, X } from "lucide-react";
import {
  formatPriceVnd,
  isValidPhone,
  normalizePhone,
  parsePriceVnd,
  todayDateString,
} from "@/lib/booking";

type CatalogService = {
  id: number;
  name: string;
  nameEn: string;
  price: string;
  image: string | null;
};
type CatalogCategory = { id: number; name: string; services: CatalogService[] };

// Mục dịch vụ dạng phẳng khớp với snapshot JSON lưu trong booking
type FlatService = {
  vi: string;
  en: string;
  price: string;
  category: string;
  isCustom?: boolean;
};

// Dịch vụ tự điền khi không có trong danh mục
type CustomItem = { key: string; vi: string; price: string };

// Slot khả dụng của một ngày theo lịch làm việc (capacity = số staff làm trong slot)
type DaySlot = { time: string; capacity: number; remaining: number };

type FieldErrors = {
  name?: string;
  phone?: string;
  time?: string;
  services?: string;
  customName?: string;
  customPrice?: string;
};

let customKey = 0;

export default function AddBookingModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const today = todayDateString();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [customItems, setCustomItems] = useState<CustomItem[]>([]);
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [slots, setSlots] = useState<DaySlot[] | null>(null);
  const [dayClosed, setDayClosed] = useState(false);
  const [catalog, setCatalog] = useState<CatalogCategory[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  // Lỗi từng ô nhập hiển thị ngay dưới input; lỗi từ máy chủ hiển thị ở đầu modal
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);

  const clearFieldError = (field: keyof FieldErrors) => {
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  useEffect(() => {
    let alive = true;
    fetch("/api/catalog")
      .then((res) => (res.ok ? res.json() : { categories: [] }))
      .then((data) => {
        if (!alive) return;
        const cats = (data?.categories ?? []) as CatalogCategory[];
        setCatalog(cats);
        setCategory(cats[0]?.name ?? "");
        setCatalogLoading(false);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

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
  );

  useEffect(() => {
    let alive = true;
    setSlots(null);
    // Slot sinh từ lịch làm việc ngày đó (capacity = số staff làm, remaining = còn trống);
    // slot quá khứ của hôm nay đã bị server lọc sẵn
    fetch(`/api/availability?date=${date}`)
      .then((res) => (res.ok ? res.json() : { closed: true, slots: [] }))
      .then((data) => {
        if (!alive) return;
        setDayClosed(data?.closed === true);
        setSlots((data?.slots ?? []) as DaySlot[]);
      })
      .catch(() => {
        if (!alive) return;
        setDayClosed(false);
        setSlots([]);
      });
    return () => {
      alive = false;
    };
  }, [date]);

  const slotInfo = (slot: string) =>
    slots?.find((item) => item.time === slot) ?? null;

  useEffect(() => {
    if (!time || !slots) return;
    const info = slotInfo(time);
    if (!info || info.remaining <= 0) setTime("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, slots]);

  const visibleServices = useMemo(
    () =>
      catalog
        .filter((cat) => cat.name === category)
        .flatMap((cat) =>
          cat.services.map((service) => ({
            service,
            flatIndex: flat.findIndex(
              (f) => f.vi === service.name && f.category === cat.name,
            ),
          })),
        )
        .filter(({ service }) =>
          `${service.name} ${service.nameEn}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        ),
    [catalog, category, flat, search],
  );

  const total =
    selected.reduce(
      (sum, index) => sum + parsePriceVnd(flat[index]?.price ?? ""),
      0,
    ) + customItems.reduce((sum, item) => sum + parsePriceVnd(item.price), 0);

  const totalCount = selected.length + customItems.length;

  const toggleService = (index: number) => {
    clearFieldError("services");
    setSelected((current) =>
      current.includes(index)
        ? current.filter((item) => item !== index)
        : [...current, index],
    );
  };

  // Giá dịch vụ tự điền: chỉ gõ số, hiển thị dạng 450.000
  const priceDigits = customPrice.replace(/\D/g, "").slice(0, 9);
  const priceDisplay = priceDigits
    ? Number(priceDigits).toLocaleString("vi-VN")
    : "";

  const addCustomItem = () => {
    const trimmedName = customName.trim();
    const errors: FieldErrors = {};
    if (trimmedName.length < 2)
      errors.customName = "Vui lòng nhập tên dịch vụ.";
    if (!priceDigits || Number(priceDigits) <= 0)
      errors.customPrice = "Vui lòng nhập giá dịch vụ.";
    setFieldErrors((current) => ({
      ...current,
      customName: errors.customName,
      customPrice: errors.customPrice,
    }));
    if (errors.customName || errors.customPrice) return;
    setCustomItems((current) => [
      ...current,
      { key: `custom-${++customKey}`, vi: trimmedName, price: priceDigits },
    ]);
    setCustomName("");
    setCustomPrice("");
  };

  const removeCustomItem = (key: string) => {
    setCustomItems((current) => current.filter((item) => item.key !== key));
  };

  const submit = async () => {
    if (busy) return;
    // Kiểm tra từng ô nhập — lỗi hiển thị ngay dưới input tương ứng
    const errors: FieldErrors = {};
    if (name.trim().length < 2) errors.name = "Vui lòng nhập tên khách.";
    const phoneNormalized = normalizePhone(phone);
    if (!phoneNormalized) errors.phone = "Vui lòng nhập số điện thoại.";
    else if (!isValidPhone(phoneNormalized))
      errors.phone =
        "Số điện thoại không hợp lệ. Vui lòng nhập số di động Việt Nam (VD: 0912345678).";
    if (!time) errors.time = "Vui lòng chọn khung giờ.";
    else {
      // Chốt lại lúc submit: slots có thể đã refresh làm thời gian đã chọn bị chặn/hết chỗ
      const chosen = slots?.find((item) => item.time === time);
      if (slots && !chosen)
        errors.time =
          "Khung giờ này không còn nhận đặt. Vui lòng chọn khung giờ khác.";
      else if (chosen && chosen.remaining <= 0)
        errors.time = "Khung giờ này đã hết chỗ. Vui lòng chọn khung giờ khác.";
    }
    if (totalCount === 0)
      errors.services = "Vui lòng chọn ít nhất một dịch vụ.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setServerError("");
      return;
    }
    setServerError("");
    setBusy(true);
    try {
      // Lịch tại quầy đi qua endpoint nội bộ riêng — luôn yêu cầu đăng nhập,
      // không dùng endpoint public (tránh lẫn với lịch khách đặt online)
      const res = await fetch("/api/bookings/walkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phoneNormalized,
          date,
          time,
          status: "CONFIRMED",
          services: [
            ...selected.map((index) => flat[index]),
            ...customItems.map((item) => ({
              vi: item.vi,
              en: item.vi,
              price: Number(item.price).toLocaleString("vi-VN"),
              category: "Khác",
              isCustom: true,
            })),
          ],
          note,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServerError(data.error || "Không thể tạo lịch. Vui lòng thử lại.");
        setBusy(false);
        return;
      }
      onCreated();
    } catch {
      setServerError("Không thể kết nối máy chủ. Vui lòng thử lại.");
      setBusy(false);
    }
  };

  return (
    // Mobile: bottom sheet trượt từ dưới lên; từ sm: dialog căn giữa như cũ
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-camel-900/40 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[92vh] w-full flex-col rounded-t-[2rem] bg-camel-50 shadow-2xl sm:h-[80vh] sm:max-w-3xl sm:rounded-[2rem]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-camel-200 px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <h2 className="font-serif text-xl text-camel-900 sm:text-2xl">
              Thêm lịch tại quầy
            </h2>
            <p className="mt-0.5 text-xs text-camel-600">
              Dành cho khách đến trực tiếp — lịch sẽ ở trạng thái “Đã xác nhận”.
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

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {/* Lỗi từ máy chủ (VD: khung giờ vừa bị người khác đặt) — đặt ở đầu modal để không phải cuộn xuống */}
          {serverError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {serverError}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-camel-900">
              Tên khách *
              <input
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  clearFieldError("name");
                }}
                placeholder="VD: Nguyễn Thị A"
                className="mt-2 w-full rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 font-normal outline-none ring-camel-400 focus:ring-2"
              />
              {fieldErrors.name && (
                <span className="mt-1.5 block text-xs font-medium text-red-600">
                  {fieldErrors.name}
                </span>
              )}
            </label>
            <label className="block text-sm font-semibold text-camel-900">
              Số điện thoại *
              <input
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  clearFieldError("phone");
                }}
                placeholder="VD: 0912345678"
                inputMode="tel"
                className="mt-2 w-full rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 font-normal outline-none ring-camel-400 focus:ring-2"
              />
              {fieldErrors.phone && (
                <span className="mt-1.5 block text-xs font-medium text-red-600">
                  {fieldErrors.phone}
                </span>
              )}
            </label>
          </div>

          <div>
            <p className="text-sm font-semibold text-camel-900">Ngày *</p>
            <input
              type="date"
              value={date}
              min={today}
              onChange={(event) => setDate(event.target.value || today)}
              className="mt-2 rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-sm outline-none ring-camel-400 focus:ring-2"
            />
          </div>

          <div>
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-camel-900">
              <Clock3 size={15} className="text-camel-500" /> Giờ *
            </p>
            {slots === null ? (
              <p className="mt-2 text-sm text-camel-500">
                Đang tải khung giờ...
              </p>
            ) : dayClosed ? (
              <p className="mt-2 rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-sm text-camel-600">
                Salon đóng cửa ngày này — không nhận đặt lịch.
              </p>
            ) : slots.length === 0 ? (
              <p className="mt-2 rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-sm text-camel-600">
                Ngày này chưa có nhân viên làm việc — không nhận đặt lịch.
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {slots.map((slot) => {
                  const free = slot.remaining > 0;
                  const active = time === slot.time;
                  return (
                    <button
                      type="button"
                      key={slot.time}
                      disabled={!free}
                      onClick={() => {
                        setTime(slot.time);
                        clearFieldError("time");
                      }}
                      className={`rounded-xl border px-2 py-3 text-sm font-medium transition ${
                        active
                          ? "border-camel-700 bg-camel-800 text-camel-50 shadow-sm"
                          : free
                            ? "border-camel-200 text-camel-700 hover:border-camel-500 hover:bg-camel-100"
                            : "cursor-not-allowed border-camel-100 bg-camel-100 text-camel-300 line-through"
                      }`}
                    >
                      {slot.time}
                      <span className="mt-0.5 block text-[10px] font-normal leading-none">
                        {!free
                          ? "Hết chỗ"
                          : slot.capacity > 1
                            ? `Còn ${slot.remaining}`
                            : "Trống"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {fieldErrors.time && (
              <p className="mt-2 text-xs font-medium text-red-600">
                {fieldErrors.time}
              </p>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-camel-900">Dịch vụ *</p>
              <span className="text-xs font-semibold text-camel-600">
                {totalCount} đã chọn
              </span>
            </div>
            {fieldErrors.services && (
              <p className="text-xs font-medium text-red-600">
                {fieldErrors.services}
              </p>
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
                          ? "bg-camel-800 text-camel-50 shadow-sm"
                          : "border border-camel-200 bg-camel-50 text-camel-700 hover:border-camel-500 hover:bg-camel-100"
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
                <div className="mt-3 grid h-52 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 content-start">
                  {visibleServices.map(({ service, flatIndex }) => {
                    const active = selected.includes(flatIndex);
                    return (
                      <button
                        type="button"
                        key={service.id}
                        onClick={() => toggleService(flatIndex)}
                        className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-camel-700 bg-camel-800 shadow-sm"
                            : "border-camel-200 bg-camel-50 hover:border-camel-500 hover:bg-camel-100"
                        }`}
                      >
                        <span
                          className={`text-[13px] leading-snug ${active ? "text-camel-50" : "text-camel-900"}`}
                        >
                          {service.name}
                        </span>
                        <span
                          className={`flex shrink-0 items-center gap-1.5 text-[13px] font-semibold ${active ? "text-camel-200" : "text-camel-700"}`}
                        >
                          {formatPriceVnd(service.price)}
                          {active && <Check size={13} strokeWidth={2.5} />}
                        </span>
                      </button>
                    );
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
                    onClick={() => setShowCustom((v) => !v)}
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
                          onChange={(event) => {
                            setCustomName(event.target.value);
                            clearFieldError("customName");
                          }}
                          placeholder="VD: Combo chăm sóc đặc biệt"
                          className="mt-1.5 w-full rounded-lg border border-camel-200 bg-camel-50 px-3 py-2 text-sm font-normal outline-none ring-camel-400 focus:ring-2"
                        />
                        {fieldErrors.customName && (
                          <span className="mt-1 block text-xs font-medium text-red-600">
                            {fieldErrors.customName}
                          </span>
                        )}
                      </label>
                      <label className="block text-xs font-semibold text-camel-800">
                        Giá (₫)
                        <input
                          value={priceDisplay}
                          onChange={(event) => {
                            setCustomPrice(event.target.value);
                            clearFieldError("customPrice");
                          }}
                          placeholder="450.000"
                          inputMode="numeric"
                          className="mt-1.5 w-full rounded-lg border border-camel-200 bg-camel-50 px-3 py-2 text-sm font-normal outline-none ring-camel-400 focus:ring-2"
                        />
                        {fieldErrors.customPrice && (
                          <span className="mt-1 block text-xs font-medium text-red-600">
                            {fieldErrors.customPrice}
                          </span>
                        )}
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
                      {selected.map((index) => (
                        <button
                          type="button"
                          key={index}
                          onClick={() => toggleService(index)}
                          className="flex items-center gap-1.5 rounded-full bg-camel-800 py-1 pl-2.5 pr-2 text-[11px] font-semibold text-camel-50 transition hover:bg-camel-700"
                        >
                          <span className="max-w-[180px] truncate">
                            {flat[index]?.vi}
                          </span>
                          <X size={11} className="text-camel-300" />
                        </button>
                      ))}
                      {customItems.map((item) => (
                        <button
                          type="button"
                          key={item.key}
                          onClick={() => removeCustomItem(item.key)}
                          className="flex items-center gap-1.5 rounded-full border border-dashed border-camel-500 bg-camel-100 py-1 pl-2.5 pr-2 text-[11px] font-semibold text-camel-800 transition hover:bg-camel-200"
                          title="Dịch vụ tự điền — bấm để xóa"
                        >
                          <span className="max-w-[180px] truncate">
                            {item.vi}
                          </span>
                          <span className="font-normal text-camel-600">
                            {Number(item.price).toLocaleString("vi-VN")}₫
                          </span>
                          <X size={11} className="text-camel-500" />
                        </button>
                      ))}
                    </div>
                    <p className="text-sm text-camel-800">
                      Tạm tính:{" "}
                      <span className="font-serif text-lg font-semibold">
                        {total.toLocaleString("vi-VN")}₫
                      </span>
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          <label className="block text-sm font-semibold text-camel-900">
            Ghi chú
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              placeholder="VD: Khách muốn thử mẫu mới..."
              className="mt-2 w-full rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-sm font-normal outline-none ring-camel-400 focus:ring-2"
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-camel-200 px-5 py-4 sm:px-7">
          <button
            onClick={onClose}
            className="min-h-11 rounded-full border border-camel-300 bg-camel-100 px-6 py-3 text-sm font-medium text-camel-800 transition hover:bg-camel-200"
          >
            Đóng
          </button>
          <button
            onClick={submit}
            disabled={busy}
            className="min-h-11 flex-1 rounded-full bg-camel-800 px-7 py-3 text-sm font-semibold text-camel-50 transition hover:bg-camel-700 disabled:opacity-60 sm:flex-none"
          >
            {busy ? "Đang tạo..." : "Tạo lịch"}
          </button>
        </div>
      </div>
    </div>
  );
}
