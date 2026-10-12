"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Filter,
  Pencil,
  Phone,
  Search,
  Share2,
  UserPlus,
  Users,
} from "lucide-react";
import AdminHeader from "@/components/AdminHeader";
import Toaster from "@/components/Toaster";
import ConfirmDialog from "@/components/ConfirmDialog";
import CancelBookingModal from "@/components/CancelBookingModal";
import EditServicesModal from "@/components/EditServicesModal";
import { shareBooking } from "@/lib/share";
import { toast } from "@/lib/toast";
import { formatPriceVnd } from "@/lib/booking";
import {
  formatCreatedAt,
  formatDate,
  formatMoney,
  STATUS_LABEL,
  STATUS_OPTIONS,
  STATUS_STYLE,
  weekdayShort,
} from "@/lib/status";
import type { Session } from "@/lib/auth";
import type { Booking, StaffMember } from "@/lib/types";

type CatalogService = { id: number; name: string };

type Insights = {
  totalBookings: number;
  priceRange: { min: number; max: number } | null;
  topServices: { name: string; count: number; revenue: number }[];
};

const SORTS = [
  { value: "upcoming", label: "Theo ngày hẹn" },
  { value: "newest", label: "Mới nhất" },
  { value: "price_desc", label: "Số tiền cao nhất" },
  { value: "price_asc", label: "Số tiền thấp nhất" },
];

const selectClass =
  "rounded-lg sm:rounded-xl border border-camel-200 bg-camel-50 px-2.5 py-2 text-xs text-camel-800 outline-none ring-camel-400 focus:ring-2 sm:px-3 sm:py-2.5 sm:text-sm";

// Ẩn icon lịch mặc định của trình duyệt (WebKit/Safari/Chrome) để tránh vỡ layout và tràn chữ
const dateInputClass = `${selectClass} w-full min-w-0`;

export default function AllBookings({ session }: { session: Session }) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [serviceNames, setServiceNames] = useState<string[]>([]);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [staffId, setStaffId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [service, setService] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("upcoming");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [completeTarget, setCompleteTarget] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [editTarget, setEditTarget] = useState<Booking | null>(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (staffId) count++;
    if (service) count++;
    if (status) count++;
    if (dateFrom) count++;
    if (dateTo) count++;
    if (sort !== "upcoming") count++;
    return count;
  }, [staffId, service, status, dateFrom, dateTo, sort]);

  const resetFilters = () => {
    setStaffId("");
    setDateFrom("");
    setDateTo("");
    setService("");
    setStatus("");
    setSort("upcoming");
  };

  const filters = useMemo(
    () => ({ staffId, dateFrom, dateTo, service, status }),
    [staffId, dateFrom, dateTo, service, status],
  );

  const loadStaffAndServices = useCallback(async () => {
    try {
      const [staffRes, catalogRes] = await Promise.all([
        fetch("/api/staff"),
        fetch("/api/catalog"),
      ]);
      if (staffRes.ok) {
        const data = await staffRes.json().catch(() => null);
        setStaff(data?.staff ?? []);
      }
      if (catalogRes.ok) {
        const data = await catalogRes.json().catch(() => null);
        const names = (
          (data?.categories ?? []) as { services: CatalogService[] }[]
        ).flatMap((cat) => cat.services.map((service) => service.name));
        setServiceNames(names);
      }
    } catch {}
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filters.staffId) params.set("staffId", filters.staffId);
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    if (filters.service) params.set("service", filters.service);
    if (filters.status) params.set("status", filters.status);
    if (sort !== "upcoming") params.set("sort", sort);
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    try {
      const [listRes, insightRes] = await Promise.all([
        fetch(`/api/bookings?${params.toString()}`),
        fetch(
          `/api/bookings/insights?${new URLSearchParams(
            Object.entries({
              staffId: filters.staffId,
              dateFrom: filters.dateFrom,
              dateTo: filters.dateTo,
              service: filters.service,
            }).filter(([, value]) => value) as [string, string][],
          ).toString()}`,
        ),
      ]);
      if (listRes.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await listRes.json().catch(() => null);
      if (!listRes.ok || !data) {
        setLoadError(data?.error || "Không thể tải danh sách đơn.");
        setBookings([]);
      } else {
        setBookings(data.bookings ?? []);
        setTotal(data.total ?? 0);
        setTotalPages(data.totalPages ?? 1);
        setLoadError("");
      }
      if (insightRes.ok) {
        const ins = await insightRes.json().catch(() => null);
        if (ins && !ins.error) setInsights(ins);
      }
    } catch {
      setLoadError("Không thể kết nối máy chủ.");
    }
    setLoading(false);
  }, [filters, sort, page, pageSize]);

  useEffect(() => {
    loadStaffAndServices();
  }, [loadStaffAndServices]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [filters, sort]);

  // Cập nhật trạng thái ngay tại trang đơn hàng (khớp hành vi dashboard)
  const patch = async (id: number, body: Record<string, unknown>) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Không thể cập nhật lịch.");
        return false;
      }
      await load();
      return true;
    } catch {
      toast.error("Không thể kết nối máy chủ.");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const share = async (booking: Booking) => {
    setBusyId(booking.id);
    const result = await shareBooking(booking);
    setBusyId(null);
    if (result === "copied") {
      setCopiedId(booking.id);
      setTimeout(
        () =>
          setCopiedId((current) => (current === booking.id ? null : current)),
        2500,
      );
    }
  };

  const topMax = Math.max(
    1,
    ...(insights?.topServices ?? []).map((service) => service.count),
  );

  return (
    <div className="min-h-screen bg-camel-50 text-camel-900">
      <AdminHeader session={session} />
      <Toaster />

      <main className="mx-auto max-w-7xl px-5 pb-20 pt-8 lg:px-10">
        <h1 className="font-serif text-2xl text-camel-900">Đơn hàng</h1>
        <p className="mt-1 text-sm text-camel-600">
          Toàn bộ lịch hẹn của tiệm — lọc theo nhân viên, ngày, dịch vụ và số
          tiền.
        </p>

        {/* Dải tổng quan theo bộ lọc hiện tại */}
        <section className="mt-5 grid gap-3 lg:grid-cols-[auto_1fr]">
          <div className="rounded-2xl border border-camel-200 bg-camel-100/50 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-camel-600">
              Số đơn (chưa hủy)
            </p>
            <p className="mt-1.5 font-serif text-2xl text-camel-900">
              {insights?.totalBookings ?? 0}
            </p>
            {insights?.priceRange && (
              <p className="mt-1 text-xs text-camel-600">
                {formatMoney(insights.priceRange.min)} –{" "}
                {formatMoney(insights.priceRange.max)}
              </p>
            )}
          </div>
          <div className="rounded-2xl border border-camel-200 bg-camel-50 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-camel-600">
              Dịch vụ được dùng nhiều nhất
            </p>
            <div className="mt-2.5 space-y-2">
              {(insights?.topServices ?? []).length === 0 && (
                <p className="text-sm text-camel-500">
                  Chưa có dữ liệu cho bộ lọc này.
                </p>
              )}
              {(insights?.topServices ?? [])
                .slice(0, 5)
                .map((service, index) => (
                  <div key={service.name} className="flex items-center gap-3">
                    <span
                      className="w-40 min-w-0 truncate text-sm text-camel-800"
                      title={service.name}
                    >
                      {index + 1}. {service.name}
                    </span>
                    <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-camel-100">
                      <div
                        className="h-full rounded-full bg-camel-700"
                        style={{
                          width: `${Math.max(6, Math.round((service.count / topMax) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-camel-700">
                      {service.count} lần
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* Bộ lọc */}
        <div className="mt-5 sm:mt-6">
          {/* Header bộ lọc trên mobile: nút bấm gọn, hiển thị badge số lượng đang lọc */}
          <div className="flex items-center justify-between gap-2 sm:hidden">
            <button
              type="button"
              onClick={() => setMobileFilterOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-xl border border-camel-300 bg-camel-100/80 px-3.5 py-2 text-xs font-semibold text-camel-800 transition hover:bg-camel-200"
            >
              <Filter size={13} className="text-camel-700" />
              <span>Bộ lọc & Sắp xếp</span>
              {activeFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-camel-800 px-1 text-[10px] font-bold text-camel-50">
                  {activeFilterCount}
                </span>
              )}
              {mobileFilterOpen ? (
                <ChevronUp size={13} />
              ) : (
                <ChevronDown size={13} />
              )}
            </button>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-camel-600 underline hover:text-camel-800"
              >
                Xóa tất cả ({activeFilterCount})
              </button>
            )}
          </div>

          {/* Lưới các ô lọc: mobile 2 cột gọn gàng, desktop 6 cột */}
          <div
            className={`mt-2.5 grid-cols-2 gap-2 sm:mt-0 sm:grid sm:gap-2.5 lg:grid-cols-3 xl:grid-cols-6 ${
              mobileFilterOpen ? "grid" : "hidden sm:grid"
            }`}
          >
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-camel-600">
                <Users size={11} /> Nhân viên
              </span>
              <select
                value={staffId}
                onChange={(event) => setStaffId(event.target.value)}
                className={`${selectClass} w-full`}
              >
                <option value="">Tất cả nhân viên</option>
                {staff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-camel-600">
                <Filter size={11} /> Dịch vụ
              </span>
              <select
                value={service}
                onChange={(event) => setService(event.target.value)}
                className={`${selectClass} w-full`}
              >
                <option value="">Tất cả dịch vụ</option>
                {serviceNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-camel-600">
                Trạng thái
              </span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className={`${selectClass} w-full`}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.label} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-camel-600">
                <Search size={11} /> Số tiền
              </span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className={`${selectClass} w-full`}
              >
                {SORTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-camel-600">
                <CalendarDays size={11} /> Từ ngày
              </span>
              <input
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
                className={dateInputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-camel-600">
                Đến ngày
              </span>
              <input
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
                className={dateInputClass}
              />
            </label>
          </div>

          {activeFilterCount > 0 && (
            <div className="mt-2.5 hidden sm:block">
              <button
                onClick={resetFilters}
                className="rounded-full border border-camel-300 bg-camel-100 px-3.5 py-1.5 text-xs font-semibold text-camel-700 transition hover:bg-camel-200"
              >
                Xóa tất cả bộ lọc ({activeFilterCount})
              </button>
            </div>
          )}
        </div>

        {loadError && (
          <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {loadError}
          </p>
        )}

        {/* Danh sách đơn */}
        <div className="mt-6 space-y-3">
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-20 animate-pulse rounded-2xl border border-camel-200 bg-camel-100/50"
              />
            ))
          ) : bookings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-camel-300 bg-camel-100/30 p-14 text-center">
              <p className="font-serif text-2xl text-camel-800">
                Không có đơn nào khớp bộ lọc
              </p>
              <p className="mt-2 text-sm text-camel-600">
                Thử xóa bớt bộ lọc hoặc chọn khoảng ngày rộng hơn.
              </p>
            </div>
          ) : (
            bookings.map((booking) => {
              const expanded = expandedId === booking.id;
              const services = booking.services ?? [];
              const [year, month, day] = booking.bookingDate.split("-");
              const showYear = year !== String(new Date().getFullYear());
              return (
                <article
                  key={booking.id}
                  className="rounded-2xl border border-camel-200 bg-camel-50 p-4 transition hover:shadow-sm"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-center">
                    {/* Ngày & giờ hẹn — mỏ neo nhận diện nhanh khi quét danh sách */}
                    <div className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-2.5 md:w-[108px] md:flex-col md:justify-center md:gap-0 md:px-2 md:py-3 md:text-center">
                      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-camel-600">
                        {weekdayShort(booking.bookingDate)}
                      </span>
                      <span className="font-serif text-xl leading-none text-camel-900 md:mt-1.5">
                        {day}/{month}
                        {showYear && (
                          <span className="text-sm font-normal text-camel-500">
                            /{year}
                          </span>
                        )}
                      </span>
                      <span className="text-sm font-bold text-camel-800 md:mt-1.5">
                        {booking.bookingTime}
                      </span>
                    </div>

                    {/* Khách, trạng thái, nội dung đơn */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-serif text-lg text-camel-900">
                          {booking.customerName}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${booking.source === "WALKIN" ? "bg-camel-800 text-camel-50" : "border border-camel-300 bg-camel-100 text-camel-700"}`}
                        >
                          {booking.source === "WALKIN" ? "Tại quầy" : "Online"}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${STATUS_STYLE[booking.status]}`}
                        >
                          {STATUS_LABEL[booking.status]}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                        {booking.phone ? (
                          <a
                            href={`tel:${booking.phone}`}
                            className="inline-flex items-center gap-1.5 font-medium text-camel-700 transition hover:text-camel-500"
                          >
                            <Phone size={13} /> {booking.phone}
                          </a>
                        ) : (
                          <span className="text-camel-400">Không có SĐT</span>
                        )}
                        {booking.staff ? (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full bg-camel-100 px-2.5 py-1 text-[11px] font-semibold text-camel-700"
                            title="Nhân viên phụ trách"
                          >
                            <Users size={11} /> {booking.staff.name}
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"
                            title="Đơn chưa được gán nhân viên"
                          >
                            <UserPlus size={11} /> Chưa có nhân viên nhận
                          </span>
                        )}
                        <span className="text-xs text-camel-400">
                          Tạo {formatCreatedAt(booking.createdAt)}
                        </span>
                      </div>
                      <p
                        className="mt-1.5 truncate text-sm text-camel-700"
                        title={services.map((service) => service.vi).join(", ")}
                      >
                        <span className="font-semibold text-camel-900">
                          {formatMoney(booking.totalPrice)}
                        </span>
                        <span className="mx-1.5 text-camel-300">·</span>
                        {services[0]?.vi ?? "—"}
                        {services.length > 1 && (
                          <span className="text-camel-600">
                            {" "}
                            +{services.length - 1} dịch vụ khác
                          </span>
                        )}
                      </p>
                    </div>

                    {/* Hành động: nút chính luôn nổi nhất, "Chi tiết" cùng hàng để không lệch bố cục */}
                    <div className="grid w-full grid-cols-2 gap-1.5 sm:gap-2 md:w-auto md:shrink-0 md:flex-row md:flex-wrap md:justify-end">
                      {booking.status === "PENDING" && (
                        <button
                          onClick={() =>
                            patch(booking.id, { status: "CONFIRMED" })
                          }
                          disabled={busyId === booking.id}
                          className="inline-flex w-full min-h-9 items-center justify-center gap-1.5 rounded-full bg-camel-800 px-3 py-1.5 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:w-auto"
                        >
                          <Check size={13} /> Xác nhận
                        </button>
                      )}
                      {booking.status === "CONFIRMED" && (
                        <button
                          onClick={() => setCompleteTarget(booking)}
                          disabled={busyId === booking.id || !booking.staff}
                          title={
                            booking.staff
                              ? undefined
                              : "Cần giao nhân viên phụ trách trước khi hoàn thành"
                          }
                          className="inline-flex w-full min-h-9 items-center justify-center gap-1.5 rounded-full bg-camel-800 px-3 py-1.5 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:w-auto"
                        >
                          <CheckCheck size={13} /> Hoàn thành
                        </button>
                      )}
                      {(booking.status === "PENDING" ||
                        booking.status === "CONFIRMED") && (
                        <button
                          onClick={() => setEditTarget(booking)}
                          disabled={busyId === booking.id}
                          title="Đổi dịch vụ cho khách — tổng tiền tính lại theo giá mới"
                          className="inline-flex w-full min-h-9 items-center justify-center gap-1.5 rounded-full border border-camel-200 bg-camel-100 px-3 py-1.5 text-xs font-medium text-camel-700 transition hover:bg-camel-200 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:w-auto"
                        >
                          <Pencil size={13} /> Sửa dịch vụ
                        </button>
                      )}
                      {(booking.status === "PENDING" ||
                        booking.status === "CONFIRMED") && (
                        <button
                          onClick={() => setCancelTarget(booking)}
                          disabled={busyId === booking.id}
                          className="inline-flex w-full min-h-9 items-center justify-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:w-auto"
                        >
                          <Ban size={13} /> Hủy
                        </button>
                      )}
                      {booking.status === "COMPLETED" && (
                        <button
                          onClick={() => share(booking)}
                          disabled={busyId === booking.id}
                          className="inline-flex w-full min-h-9 items-center justify-center gap-1.5 rounded-full bg-camel-800 px-3 py-1.5 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] md:w-auto"
                        >
                          <Share2 size={13} />{" "}
                          {copiedId === booking.id ? "Đã copy ✓" : "Chia sẻ"}
                        </button>
                      )}
                      <button
                        onClick={() =>
                          setExpandedId((current) =>
                            current === booking.id ? null : booking.id,
                          )
                        }
                        className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border border-camel-200 bg-camel-100 px-3 py-1.5 text-xs font-medium text-camel-700 transition hover:bg-camel-200 sm:min-h-10 sm:px-4 sm:py-2 sm:text-[13px] ${
                          booking.status === "PENDING" ||
                          booking.status === "CONFIRMED" ||
                          booking.status === "COMPLETED"
                            ? "md:col-span-1"
                            : "col-span-2 md:col-span-1"
                        }`}
                      >
                        Chi tiết{" "}
                        {expanded ? (
                          <ChevronUp size={12} />
                        ) : (
                          <ChevronDown size={12} />
                        )}
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-4 grid gap-x-8 gap-y-4 border-t border-camel-200 pt-4 lg:grid-cols-[280px_1fr]">
                      <label className="block">
                        <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-camel-600">
                          <Users size={11} /> Nhân viên phụ trách
                        </span>
                        <select
                          value={booking.staff?.id ?? ""}
                          onChange={(event) => {
                            const value = event.target.value;
                            patch(booking.id, {
                              staffId: value === "" ? null : Number(value),
                            });
                          }}
                          disabled={busyId === booking.id}
                          className={`${selectClass} w-full`}
                        >
                          <option value="">Chưa có nhân viên</option>
                          {staff
                            .filter(
                              (member) =>
                                member.isActive ||
                                member.id === booking.staff?.id,
                            )
                            .map((member) => (
                              <option key={member.id} value={member.id}>
                                {member.name}
                                {member.isActive ? "" : " (đã khóa)"}
                              </option>
                            ))}
                        </select>
                      </label>

                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-camel-600">
                          Dịch vụ trong đơn
                        </p>
                        <div className="mt-2 space-y-1.5">
                          {services.map((service, index) => (
                            <div
                              key={index}
                              className="flex items-center justify-between gap-3 text-sm"
                            >
                              <span className="text-camel-800">
                                {service.vi}
                                {service.isCustom && (
                                  <span className="ml-1.5 rounded bg-camel-100 px-1.5 py-0.5 text-[10px] font-semibold text-camel-600">
                                    tự điền
                                  </span>
                                )}
                              </span>
                              <span className="font-medium text-camel-700">
                                {formatPriceVnd(service.price)}
                              </span>
                            </div>
                          ))}
                        </div>
                        {booking.status === "CANCELLED" &&
                          booking.cancelReason && (
                            <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                              <span className="font-bold">Lý do hủy:</span>{" "}
                              {booking.cancelReason}
                            </p>
                          )}
                        {booking.note && (
                          <p className="mt-3 rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-sm text-camel-700">
                            <span className="font-bold">Ghi chú:</span>{" "}
                            {booking.note}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* Phân trang */}
        {totalPages > 1 && (
          <div className="mt-6 flex items-center justify-between gap-3">
            <p className="text-sm text-camel-600">
              Trang {page}/{totalPages} · {total} đơn
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
                className="inline-flex min-h-9 items-center rounded-full border border-camel-300 bg-camel-100 px-3.5 py-1.5 text-xs font-medium text-camel-800 transition hover:bg-camel-200 disabled:opacity-50 sm:min-h-10 sm:px-5 sm:py-2 sm:text-sm"
              >
                Trước
              </button>
              <button
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
                disabled={page >= totalPages || loading}
                className="inline-flex min-h-9 items-center rounded-full bg-camel-800 px-3.5 py-1.5 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50 sm:min-h-10 sm:px-5 sm:py-2 sm:text-sm"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </main>

      {completeTarget && (
        <ConfirmDialog
          title={`Hoàn thành lịch của ${completeTarget.customerName}?`}
          description={`${formatDate(completeTarget.bookingDate)} · ${completeTarget.bookingTime} · ${formatMoney(completeTarget.totalPrice)}`}
          confirmLabel="Hoàn thành"
          busy={busyId === completeTarget.id}
          onCancel={() => setCompleteTarget(null)}
          onConfirm={async () => {
            const ok = await patch(completeTarget.id, { status: "COMPLETED" });
            if (ok) setCompleteTarget(null);
          }}
        />
      )}

      {cancelTarget && (
        <CancelBookingModal
          booking={cancelTarget}
          busy={busyId === cancelTarget.id}
          onClose={() => setCancelTarget(null)}
          onConfirm={async (reason) => {
            const ok = await patch(cancelTarget.id, {
              status: "CANCELLED",
              cancelReason: reason,
            });
            if (ok) setCancelTarget(null);
          }}
        />
      )}

      {editTarget && (
        <EditServicesModal
          booking={editTarget}
          busy={busyId === editTarget.id}
          onClose={() => setEditTarget(null)}
          onSaved={() => {
            setEditTarget(null);
            load();
          }}
        />
      )}
    </div>
  );
}
