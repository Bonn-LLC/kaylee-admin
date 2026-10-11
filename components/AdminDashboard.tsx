"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Phone,
  Search,
  Share2,
  StickyNote,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import AdminHeader from "@/components/AdminHeader";
import Toaster from "@/components/Toaster";
import ConfirmDialog from "@/components/ConfirmDialog";
import CancelBookingModal from "@/components/CancelBookingModal";
import { shareBooking } from "@/lib/share";
import { toast } from "@/lib/toast";
import { formatPriceVnd } from "@/lib/booking";
import {
  formatCreatedAt,
  formatDate,
  formatMoney,
  monthLabel,
  shiftMonth,
  STATUS_LABEL,
  STATUS_OPTIONS,
  STATUS_STYLE,
  weekdayShort,
} from "@/lib/status";
import type { Session } from "@/lib/auth";
import type { Booking, StaffMember } from "@/lib/types";

type Stats = {
  today: number;
  pending: number;
  confirmed: number;
  total: number;
};
type RevenueStats = {
  month: string;
  totalRevenue: number;
  totalBookings: number;
  todayRevenue: number;
  todayBookings: number;
  monthRevenue: number;
  upcomingCount: number;
  perDay: { date: string; revenue: number; count: number }[];
  topServices: { name: string; count: number; revenue: number }[];
};

// Rút gọn mốc tiền cho trục Y (VD: 1.5M, 500k, 0)
function formatCompactMoney(value: number) {
  if (value === 0) return "0";
  if (value >= 1_000_000) {
    const formatted = (value / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `${formatted}M`;
  }
  if (value >= 1_000) {
    const formatted = (value / 1_000).toFixed(0);
    return `${formatted}k`;
  }
  return String(value);
}

export default function AdminDashboard({ session }: { session: Session }) {
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stats, setStats] = useState<Stats>({
    today: 0,
    pending: 0,
    confirmed: 0,
    total: 0,
  });
  const [revenue, setRevenue] = useState<RevenueStats | null>(null);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState<"" | Booking["status"]>("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [completeTarget, setCompleteTarget] = useState<Booking | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  useEffect(() => {
    let alive = true;
    fetch("/api/staff")
      .then((res) => (res.ok ? res.json() : { staff: [] }))
      .then((data) => {
        if (alive) setStaff((data?.staff ?? []) as StaffMember[]);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (status) params.set("status", status);
    if (debouncedQuery) params.set("q", debouncedQuery);
    params.set("sort", "newest"); // dashboard giữ thứ tự ngày hẹn muộn nhất trước, trang Đơn hàng mới mặc định sớm nhất
    try {
      const [bookingsRes, statsRes] = await Promise.all([
        fetch(`/api/bookings?${params.toString()}`),
        fetch(`/api/stats?month=${month}`),
      ]);
      if (bookingsRes.status === 401 || statsRes.status === 401) {
        router.replace("/login");
        return;
      }
      const data = await bookingsRes.json().catch(() => null);
      const rev = await statsRes.json().catch(() => null);
      if (!bookingsRes.ok || !data) {
        setLoadError(data?.error || "Không thể tải danh sách lịch.");
        setBookings([]);
      } else {
        setBookings(data.bookings ?? []);
        setStats(
          data.stats ?? { today: 0, pending: 0, confirmed: 0, total: 0 },
        );
        setLoadError("");
      }
      if (statsRes.ok && rev && !rev.error) {
        // Tương thích cả định dạng cũ và định dạng backend NestJS StatsService (daily, services, summary)
        const dailyList =
          rev.perDay ??
          (rev.daily ?? []).map((d: any) => ({
            date: d.date,
            revenue: d.revenue ?? 0,
            count: d.bookings ?? d.count ?? 0,
          }));
        const servicesList =
          rev.topServices ??
          (rev.services ?? []).map((s: any) => ({
            name: s.name,
            count: s.count ?? 0,
            revenue: s.revenue ?? 0,
          }));
        const todayStr = (() => {
          const now = new Date();
          return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        })();
        const todayItem = dailyList.find((d: any) => d.date === todayStr);

        setRevenue({
          month: rev.month ?? month,
          totalRevenue: rev.totalRevenue ?? rev.summary?.revenue ?? 0,
          totalBookings: rev.totalBookings ?? rev.summary?.bookings ?? 0,
          todayRevenue: rev.todayRevenue ?? todayItem?.revenue ?? 0,
          todayBookings: rev.todayBookings ?? todayItem?.count ?? 0,
          monthRevenue: rev.monthRevenue ?? rev.summary?.revenue ?? 0,
          upcomingCount: rev.upcomingCount ?? 0,
          perDay: dailyList,
          topServices: servicesList,
        });
      }
    } catch {
      setLoadError("Không thể kết nối máy chủ.");
    }
    setLoading(false);
  }, [date, status, debouncedQuery, month, router]);

  useEffect(() => {
    load();
  }, [load]);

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

  const toggleExpand = (booking: Booking) => {
    setExpandedId((current) => {
      const next = current === booking.id ? null : booking.id;
      if (next !== null)
        setNoteDrafts((drafts) => ({
          ...drafts,
          [booking.id]: booking.note ?? "",
        }));
      return next;
    });
  };

  const today = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  })();
  const maxDayRevenue = Math.max(
    1,
    ...(revenue?.perDay ?? []).map((day) => day.revenue),
  );
  const topMax = Math.max(
    1,
    ...(revenue?.topServices ?? []).map((service) => service.count),
  );

  const overviewCards = [
    { label: "Lịch hôm nay", value: String(stats.today) },
    { label: "Chờ xác nhận", value: String(stats.pending) },
    { label: "Đã xác nhận", value: String(stats.confirmed) },
    { label: "Lịch chưa tới", value: String(revenue?.upcomingCount ?? 0) },
    {
      label: "Doanh thu hôm nay",
      value: formatMoney(revenue?.todayRevenue ?? 0),
    },
    { label: "Doanh thu tổng", value: formatMoney(revenue?.totalRevenue ?? 0) },
  ];

  const currentStatus =
    STATUS_OPTIONS.find((option) => option.value === status) ??
    STATUS_OPTIONS[0];

  return (
    <div className="min-h-screen bg-camel-50 text-camel-900">
      <AdminHeader session={session} onCreated={load} />
      <Toaster />

      <main className="mx-auto max-w-7xl px-5 pb-20 pt-8 lg:px-10">
        <p className="hidden text-xs text-camel-500 md:block">
          Xin chào, {session.username}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {overviewCards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-camel-200 bg-camel-100/50 p-4"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-camel-600">
                {card.label}
              </p>
              <p className="mt-2 font-serif text-2xl text-camel-900">
                {card.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1.65fr_1fr]">
          <section className="overflow-hidden rounded-2xl border border-camel-200 bg-camel-50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 font-serif text-xl text-camel-900">
                  <Wallet size={17} className="text-camel-600" /> Doanh thu theo
                  ngày
                </h2>
                <p className="mt-1 text-xs text-camel-600">
                  Tổng tiền lịch đã hoàn thành trong tháng ·{" "}
                  {formatMoney(revenue?.monthRevenue ?? 0)}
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
            {/* Biểu đồ + Trục Y bên phải */}
            <div className="mt-5 flex gap-3">
              {/* Vùng các cột biểu đồ */}
              <div className="relative min-w-0 flex-1">
                {/* Đường kẻ mờ ngang tương ứng các mốc Y */}
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                  <div className="border-b border-dashed border-camel-200" />
                  <div className="border-b border-dashed border-camel-200" />
                  <div className="border-b border-dashed border-camel-200" />
                  <div className="border-b border-dashed border-camel-200" />
                  <div className="border-b border-camel-200" />
                </div>

                <div className="relative flex h-44 items-end gap-[3px]">
                  {(revenue?.perDay ?? []).map((day) => {
                    const height =
                      day.revenue > 0
                        ? Math.max(
                            6,
                            Math.round((day.revenue / maxDayRevenue) * 100),
                          )
                        : 3;
                    const isToday = day.date === today;
                    return (
                      <div
                        key={day.date}
                        className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end hover:z-50"
                      >
                        {/* Cột dữ liệu (chứa tooltip neo ở đỉnh cột) */}
                        <div
                          className={`relative w-full rounded-t-sm transition-all duration-150 group-hover:opacity-100 ${
                            isToday
                              ? "bg-camel-500"
                              : day.revenue > 0
                                ? "bg-camel-800"
                                : "bg-camel-200"
                          }`}
                          style={{ height: `${height}%` }}
                        >
                          {/* Tooltip hiển thị neo ngay trên đỉnh của cột */}
                          <div className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-50 hidden -translate-x-1/2 flex-col items-center whitespace-nowrap rounded-lg bg-camel-950 px-2.5 py-1.5 text-center text-xs text-camel-50 shadow-2xl group-hover:flex">
                            <span className="font-semibold text-amber-300">
                              {formatMoney(day.revenue)}
                            </span>
                            <span className="text-[10px] text-camel-300">
                              {formatDate(day.date)} · {day.count} lịch
                            </span>
                            <div className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-camel-950" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Hàng ngày (trục X) */}
                <div className="mt-2 flex gap-[3px]">
                  {(revenue?.perDay ?? []).map((day) => (
                    <span
                      key={day.date}
                      className={`min-w-0 flex-1 text-center text-[8px] ${
                        day.date === today
                          ? "font-bold text-camel-800"
                          : "text-camel-500"
                      }`}
                    >
                      {Number(day.date.slice(-2))}
                    </span>
                  ))}
                </div>
              </div>

              {/* Trục Y bên phải hiển thị các mốc tiền */}
              <div className="flex w-11 shrink-0 flex-col justify-between pb-6 text-right font-mono text-[10px] text-camel-500">
                <span>{formatCompactMoney(maxDayRevenue)}</span>
                <span>
                  {formatCompactMoney(Math.round(maxDayRevenue * 0.75))}
                </span>
                <span>
                  {formatCompactMoney(Math.round(maxDayRevenue * 0.5))}
                </span>
                <span>
                  {formatCompactMoney(Math.round(maxDayRevenue * 0.25))}
                </span>
                <span>0</span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-camel-200 bg-camel-50 p-5">
            <h2 className="font-serif text-xl text-camel-900">
              Dịch vụ được dùng nhiều nhất
            </h2>
            <p className="mt-1 text-xs text-camel-600">Toàn bộ lịch chưa hủy</p>
            <div className="mt-5 space-y-3.5">
              {(revenue?.topServices ?? []).length === 0 && (
                <p className="text-sm text-camel-500">Chưa có dữ liệu.</p>
              )}
              {(revenue?.topServices ?? []).map((service, index) => (
                <div key={service.name}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-camel-800">
                      <span className="mr-1.5 font-serif font-bold text-camel-500">
                        {index + 1}.
                      </span>
                      {service.name}
                    </span>
                    <span className="shrink-0 font-semibold text-camel-700">
                      {service.count} lần
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-camel-100">
                    <div
                      className="h-full rounded-full bg-camel-700"
                      style={{
                        width: `${Math.max(6, Math.round((service.count / topMax) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative sm:w-72">
            <Search
              size={16}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-camel-500"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm theo tên hoặc SĐT..."
              className="w-full rounded-xl border border-camel-200 bg-camel-50 py-3 pl-11 pr-4 text-sm outline-none ring-camel-400 focus:ring-2"
            />
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setStatusOpen((v) => !v)}
              className="inline-flex items-center gap-2.5 rounded-xl border border-camel-200 bg-camel-50 px-4 py-3 text-sm text-camel-800 outline-none transition hover:bg-camel-100"
            >
              <span className={`h-2 w-2 rounded-full ${currentStatus.dot}`} />
              {currentStatus.label}
              <ChevronDown
                size={14}
                className={`text-camel-500 transition-transform ${statusOpen ? "rotate-180" : ""}`}
              />
            </button>
            {statusOpen && (
              <>
                <div
                  className="fixed inset-0 z-10 cursor-default"
                  onClick={() => setStatusOpen(false)}
                />
                <div className="absolute left-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-xl border border-camel-200 bg-camel-50 py-1 shadow-lg shadow-camel-900/10">
                  {STATUS_OPTIONS.map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      onClick={() => {
                        setStatus(option.value);
                        setStatusOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-camel-800 transition hover:bg-camel-100"
                    >
                      <span className={`h-2 w-2 rounded-full ${option.dot}`} />
                      <span
                        className={
                          option.value === status ? "font-semibold" : ""
                        }
                      >
                        {option.label}
                      </span>
                      {option.value === status && (
                        <Check size={14} className="ml-auto text-camel-700" />
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="rounded-xl border border-camel-200 bg-camel-50 px-4 py-3 text-sm outline-none ring-camel-400 focus:ring-2"
            />
            {date && (
              <button
                onClick={() => setDate("")}
                className="rounded-xl border border-camel-200 bg-camel-100 px-3 py-3 text-xs font-semibold text-camel-700 transition hover:bg-camel-200"
              >
                Xóa lọc ngày
              </button>
            )}
          </div>
        </div>

        {loadError && (
          <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {loadError}
          </p>
        )}

        <div className="mt-6 space-y-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-28 animate-pulse rounded-2xl border border-camel-200 bg-camel-100/50"
              />
            ))
          ) : bookings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-camel-300 bg-camel-100/30 p-14 text-center">
              <p className="font-serif text-2xl text-camel-800">
                Chưa có lịch đặt nào
              </p>
              <p className="mt-2 text-sm text-camel-600">
                Lịch khách đặt từ website hoặc lịch bạn thêm tại đây sẽ hiện ở
                danh sách này.
              </p>
            </div>
          ) : (
            bookings.map((booking) => {
              const expanded = expandedId === booking.id;
              const busy = busyId === booking.id;
              const services = (booking.services ?? []) as {
                vi: string;
                en: string;
                price: string;
                category: string;
              }[];
              const [year, month, day] = booking.bookingDate.split("-");
              const showYear = year !== String(new Date().getFullYear());
              const hasStatusActions =
                booking.status === "PENDING" ||
                booking.status === "CONFIRMED" ||
                booking.status === "COMPLETED";
              return (
                <article
                  key={booking.id}
                  className="rounded-2xl border border-camel-200 bg-camel-50 p-4 transition hover:shadow-sm sm:p-5"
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

                    {/* Hành động: nút chính luôn nổi nhất, ghi chú cùng hàng để không lệch bố cục */}
                    <div className="grid w-full grid-cols-2 gap-2 md:w-auto md:shrink-0 md:flex-row md:flex-wrap md:justify-end">
                      {booking.status === "PENDING" && (
                        <button
                          onClick={() =>
                            patch(booking.id, { status: "CONFIRMED" })
                          }
                          disabled={busy}
                          className="inline-flex w-full min-h-11 items-center justify-center gap-1.5 rounded-full bg-camel-800 px-4 py-2 text-[13px] font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50 md:w-auto"
                        >
                          <Check size={13} /> Xác nhận
                        </button>
                      )}
                      {booking.status === "CONFIRMED" && (
                        <button
                          onClick={() => setCompleteTarget(booking)}
                          disabled={busy || !booking.staff}
                          title={booking.staff ? undefined : "Cần giao nhân viên phụ trách trước khi hoàn thành"}
                          className="inline-flex w-full min-h-11 items-center justify-center gap-1.5 rounded-full bg-camel-800 px-4 py-2 text-[13px] font-medium text-camel-50 transition hover:bg-camel-700 disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
                        >
                          <CheckCheck size={13} /> Hoàn thành
                        </button>
                      )}
                      {(booking.status === "PENDING" ||
                        booking.status === "CONFIRMED") && (
                        <button
                          onClick={() => setCancelTarget(booking)}
                          disabled={busy}
                          className="inline-flex w-full min-h-11 items-center justify-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-4 py-2 text-[13px] font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50 md:w-auto"
                        >
                          <Ban size={13} /> Hủy
                        </button>
                      )}
                      {booking.status === "COMPLETED" && (
                        <button
                          onClick={() => share(booking)}
                          disabled={busy}
                          className="inline-flex w-full min-h-11 items-center justify-center gap-1.5 rounded-full bg-camel-800 px-4 py-2 text-[13px] font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50 md:w-auto"
                        >
                          <Share2 size={13} />{" "}
                          {copiedId === booking.id ? "Đã copy ✓" : "Chia sẻ"}
                        </button>
                      )}
                      <button
                        onClick={() => toggleExpand(booking)}
                        title="Ghi chú & chi tiết"
                        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-camel-200 bg-camel-100 px-4 py-2 text-[13px] font-medium text-camel-700 transition hover:bg-camel-200 ${
                          hasStatusActions ? "md:col-span-1" : "col-span-2 md:col-span-1"
                        }`}
                      >
                        <StickyNote size={13} /> Ghi chú{" "}
                        {expanded ? (
                          <ChevronUp size={12} />
                        ) : (
                          <ChevronDown size={12} />
                        )}
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-4 grid gap-x-8 gap-y-4 border-t border-camel-200 pt-4 lg:grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)]">
                      {booking.status === "CANCELLED" &&
                        booking.cancelReason && (
                          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 lg:col-span-3">
                            <span className="font-bold">Lý do hủy:</span>{" "}
                            {booking.cancelReason}
                          </p>
                        )}
                      <label className="block">
                        <span className="text-xs font-bold uppercase tracking-[0.18em] text-camel-600">
                          <span className="inline-flex items-center gap-1"><Users size={11} /> Nhân viên phụ trách</span>
                        </span>
                        <select
                          value={booking.staff?.id ?? ""}
                          onChange={(event) => {
                            const value = event.target.value;
                            patch(booking.id, {
                              staffId: value === "" ? null : Number(value),
                            });
                          }}
                          disabled={busy}
                          className="mt-2 w-full rounded-xl border border-camel-200 bg-camel-50 px-4 py-3 text-sm outline-none ring-camel-400 focus:ring-2"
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
                        <span className="mt-1.5 block text-[11px] text-camel-500">
                          Cần giao nhân viên trước khi bấm hoàn thành.
                        </span>
                      </label>
                      <div>
                          <p className="text-xs font-bold uppercase tracking-[0.18em] text-camel-600">
                            Dịch vụ đã chọn
                          </p>
                          <div className="mt-2 space-y-1.5">
                            {services.map((service, index) => (
                              <div
                                key={index}
                                className="flex items-center justify-between gap-3 text-sm"
                              >
                                <span className="text-camel-800">
                                  {service.vi}
                                </span>
                                <span className="font-medium text-camel-700">
                                  {formatPriceVnd(service.price)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div>
                          <p className="text-xs font-bold uppercase tracking-[0.18em] text-camel-600">
                            Ghi chú nội bộ
                          </p>
                          <textarea
                            value={noteDrafts[booking.id] ?? ""}
                            onChange={(event) =>
                              setNoteDrafts((drafts) => ({
                                ...drafts,
                                [booking.id]: event.target.value,
                              }))
                            }
                            rows={3}
                            placeholder="VD: Khách muốn thử mẫu mới, đến sớm 10 phút..."
                            className="mt-2 w-full rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-sm outline-none ring-camel-400 focus:ring-2"
                          />
                          <button
                            onClick={() =>
                              patch(booking.id, {
                                note: noteDrafts[booking.id] ?? "",
                              })
                            }
                            disabled={busy}
                            className="mt-2 rounded-full bg-camel-800 px-4 py-2 text-[13px] font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-50"
                          >
                            Lưu ghi chú
                          </button>
                        </div>
                      </div>
                  )}
                </article>
              );
            })
          )}
        </div>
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
    </div>
  );
}
