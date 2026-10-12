"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarCheck,
  CalendarRange,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import AddBookingModal from "@/components/AddBookingModal";
import type { Session } from "@/lib/auth";

// Staff chỉ thấy trang của mình; admin thấy đầy đủ các mục quản trị
const ADMIN_NAV_LINKS = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/bookings", label: "Đơn hàng", icon: ClipboardList },
  { href: "/schedule", label: "Lịch làm việc", icon: CalendarRange },
  { href: "/staff", label: "Nhân viên", icon: Users },
  { href: "/services", label: "Dịch vụ", icon: Sparkles },
];
const STAFF_NAV_LINKS = [
  { href: "/", label: "Lịch của tôi", icon: CalendarCheck },
];

function navLinkClass(active: boolean) {
  return `rounded-full px-4 py-2 text-sm font-semibold transition ${
    active
      ? "bg-camel-800 text-camel-50 shadow-sm"
      : "text-camel-700 hover:bg-camel-100"
  }`;
}

function Avatar({ session }: { session: Session }) {
  const initial = (session.name ?? session.username)
    .trim()
    .charAt(0)
    .toUpperCase();
  return session.photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={session.photoUrl}
      alt={session.name ?? session.username}
      className="h-9 w-9 rounded-full border border-camel-200 object-cover"
    />
  ) : (
    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-camel-200 font-serif text-sm font-bold text-camel-800">
      {initial}
    </span>
  );
}

export default function AdminHeader({
  session,
  onCreated,
}: {
  session: Session;
  onCreated?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [showAdd, setShowAdd] = useState(false);

  const links = session.role === "staff" ? STAFF_NAV_LINKS : ADMIN_NAV_LINKS;
  const displayName = session.name ?? session.username;

  const logout = async () => {
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch {}
    router.replace("/login");
    router.refresh();
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-camel-200/70 bg-camel-50/95 backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-3 px-5 lg:px-10">
          <div className="flex min-w-0 items-center gap-5">
            <Link href="/" aria-label="Về tổng quan">
              <img
                src="/images/logo/kaylee-logo-nau.png"
                alt="Kaylee Beauty Studio"
                className="h-10 w-auto"
              />
            </Link>
            <nav className="hidden items-center gap-2 lg:flex">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={navLinkClass(pathname === link.href)}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-2 rounded-full bg-camel-800 px-5 py-2.5 text-sm font-medium text-camel-50 transition hover:bg-camel-700"
            >
              <Plus size={15} /> Thêm lịch
            </button>
            <div
              className="hidden items-center gap-2 sm:flex"
              title={displayName}
            >
              <Avatar session={session} />
              <span className="max-w-36 truncate text-sm font-medium text-camel-800">
                {displayName}
              </span>
            </div>
            <button
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-full border border-camel-300 bg-camel-100 px-4 py-2.5 text-sm font-medium text-camel-800 transition hover:bg-camel-200"
            >
              <LogOut size={15} />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>
      {/* Bottom tab bar cho mobile — staff dùng điện thoại là chính.
          Phải nằm ngoài <header> cùng lý do modal: backdrop-blur tạo containing block làm vỡ position:fixed */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid border-t border-camel-200 bg-camel-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        style={{
          gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))`,
        }}
      >
        {links.map((link) => {
          const Icon = link.icon;
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition ${
                active ? "text-camel-900" : "text-camel-500"
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full ${active ? "bg-camel-800 text-camel-50" : ""}`}
              >
                <Icon size={17} strokeWidth={active ? 2.4 : 2} />
              </span>
              {link.label}
            </Link>
          );
        })}
      </nav>
      {/* Modal phải nằm ngoài <header>: backdrop-blur của header tạo containing block làm vỡ position:fixed */}
      {showAdd && (
        <AddBookingModal
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            setShowAdd(false);
            onCreated?.();
          }}
        />
      )}
    </>
  );
}
