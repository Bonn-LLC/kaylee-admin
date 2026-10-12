"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ImagePlus,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import AdminHeader from "@/components/AdminHeader";
import Toaster from "@/components/Toaster";
import ConfirmDialog from "@/components/ConfirmDialog";
import { formatDate } from "@/lib/status";
import { isValidPhone, normalizePhone } from "@/lib/booking";
import { toast } from "@/lib/toast";
import type { Session } from "@/lib/auth";
import type { StaffMember } from "@/lib/types";

const inputClass =
  "mt-2 w-full rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-sm outline-none ring-camel-400 focus:ring-2";

const DEFAULT_PASSWORD_NOTE = "Kaylee@2026";

type Draft = { name: string; dob: string; phone: string; photoUrl: string };

const emptyDraft: Draft = { name: "", dob: "", phone: "", photoUrl: "" };

// Nén ảnh đại diện về ≤512px JPEG data URL để lưu thẳng vào DB
async function fileToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no-canvas");
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

function StaffAvatar({
  staff,
  size = "h-12 w-12 text-lg",
}: {
  staff: StaffMember;
  size?: string;
}) {
  if (staff.photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={staff.photoUrl}
        alt={staff.name}
        className={`${size} shrink-0 rounded-full border border-camel-200 object-cover`}
      />
    );
  }
  return (
    <span
      className={`${size} flex shrink-0 items-center justify-center rounded-full bg-camel-200 font-serif font-bold text-camel-800`}
    >
      {staff.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export default function StaffManager({ session }: { session: Session }) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editTarget, setEditTarget] = useState<StaffMember | null>(null);
  const [created, setCreated] = useState<StaffMember | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  // Lỗi SĐT hiển thị inline dưới input (quy ước lỗi form trong modal)
  const [phoneError, setPhoneError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/staff");
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setError(data?.error || "Không thể tải danh sách nhân viên.");
        setStaff([]);
      } else {
        setStaff(data.staff ?? []);
        setError("");
      }
    } catch {
      setError("Không thể kết nối máy chủ.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const call = async (url: string, method: string, body?: unknown) => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Không thể thực hiện. Vui lòng thử lại.");
        return null;
      }
      return data;
    } catch {
      toast.error("Không thể kết nối máy chủ.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const validateDraft = () => {
    if (draft.name.trim().length < 2)
      return "Vui lòng nhập họ và tên nhân viên.";
    if (!draft.dob) return "Vui lòng chọn ngày sinh.";
    return "";
  };

  const PHONE_INVALID_MESSAGE =
    "Số điện thoại không hợp lệ. Vui lòng nhập số di động Việt Nam (VD: 0912345678).";
  const draftPhoneNormalized = normalizePhone(draft.phone);
  const draftPhoneValid =
    !draftPhoneNormalized || isValidPhone(draftPhoneNormalized);

  const createStaff = async () => {
    const invalid = validateDraft();
    setPhoneError(draftPhoneValid ? "" : PHONE_INVALID_MESSAGE);
    if (invalid || !draftPhoneValid) {
      if (invalid) setError(invalid);
      return;
    }
    setError("");
    const data = await call("/api/staff", "POST", {
      name: draft.name.trim(),
      dob: draft.dob,
      phone: draftPhoneNormalized || undefined,
      photoUrl: draft.photoUrl || undefined,
    });
    if (!data) return;
    setShowAdd(false);
    setDraft(emptyDraft);
    setCreated(data.staff);
    await load();
  };

  const updateStaff = async () => {
    if (!editTarget) return;
    const invalid = validateDraft();
    setPhoneError(draftPhoneValid ? "" : PHONE_INVALID_MESSAGE);
    if (invalid || !draftPhoneValid) {
      if (invalid) setError(invalid);
      return;
    }
    setError("");
    const data = await call(`/api/staff/${editTarget.id}`, "PATCH", {
      name: draft.name.trim(),
      dob: draft.dob,
      phone: draftPhoneNormalized || null,
      photoUrl: draft.photoUrl || null,
    });
    if (!data) return;
    setEditTarget(null);
    await load();
  };

  const toggleActive = async (member: StaffMember) => {
    const data = await call(`/api/staff/${member.id}`, "PATCH", {
      isActive: !member.isActive,
    });
    if (data) await load();
  };

  const resetPassword = (member: StaffMember) => {
    setConfirmState({
      title: `Đặt lại mật khẩu của ${member.name}?`,
      description: `Mật khẩu sẽ được đặt về "${DEFAULT_PASSWORD_NOTE}". Hãy thông báo cho nhân viên.`,
      onConfirm: async () => {
        const data = await call(`/api/staff/${member.id}`, "PATCH", {
          resetPassword: true,
        });
        if (data) {
          toast.success(
            `Đã đặt lại mật khẩu của ${member.name} thành "${DEFAULT_PASSWORD_NOTE}".`,
          );
          setConfirmState(null);
        }
      },
    });
  };

  const removeStaff = (member: StaffMember) => {
    setConfirmState({
      title: `Xóa tài khoản ${member.name}?`,
      description: `Tài khoản @${member.username} sẽ bị xóa. Các lịch đã nhận sẽ không còn gắn với nhân viên này.`,
      onConfirm: async () => {
        const data = await call(`/api/staff/${member.id}`, "DELETE");
        if (data) {
          toast.success(`Đã xóa tài khoản ${member.name}.`);
          setConfirmState(null);
          await load();
        }
      },
    });
  };

  const pickPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      setDraft((current) => ({ ...current, photoUrl: dataUrl }));
    } catch {
      setError("Không đọc được ảnh. Vui lòng chọn ảnh khác.");
    }
  };

  const openEdit = (member: StaffMember) => {
    setEditTarget(member);
    setDraft({
      name: member.name,
      dob: member.dob,
      phone: member.phone ?? "",
      photoUrl: member.photoUrl ?? "",
    });
  };

  const closeForm = () => {
    setShowAdd(false);
    setEditTarget(null);
    setDraft(emptyDraft);
    setError("");
    setPhoneError("");
  };

  const formTitle = editTarget
    ? "Sửa thông tin nhân viên"
    : "Thêm nhân viên mới";

  return (
    <div className="min-h-screen bg-camel-50 text-camel-900">
      <AdminHeader session={session} />
      <Toaster />

      <main className="mx-auto max-w-7xl px-5 pb-20 pt-8 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-2xl text-camel-900">Nhân viên</h1>
            <p className="mt-1 text-sm text-camel-600">
              Tạo tài khoản để nhân viên đăng nhập, xem và nhận lịch. Mật khẩu
              mặc định là{" "}
              <span className="font-semibold">{DEFAULT_PASSWORD_NOTE}</span>.
            </p>
          </div>
          <button
            onClick={() => {
              setShowAdd(true);
              setDraft(emptyDraft);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-camel-800 px-5 py-2.5 text-sm font-medium text-camel-50 transition hover:bg-camel-700"
          >
            <Plus size={15} /> Thêm nhân viên
          </button>
        </div>

        {error && (
          <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-36 animate-pulse rounded-2xl border border-camel-200 bg-camel-100/50"
              />
            ))
          ) : staff.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-camel-300 bg-camel-100/30 p-14 text-center">
              <p className="font-serif text-2xl text-camel-800">
                Chưa có nhân viên nào
              </p>
              <p className="mt-2 text-sm text-camel-600">
                Bấm "Thêm nhân viên" để tạo tài khoản đầu tiên.
              </p>
            </div>
          ) : (
            staff.map((member) => (
              <article
                key={member.id}
                className={`rounded-2xl border p-4 transition hover:shadow-sm ${member.isActive ? "border-camel-200 bg-camel-50" : "border-camel-200 bg-camel-100/60 opacity-75"}`}
              >
                <div className="flex items-start gap-3">
                  <StaffAvatar staff={member} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate font-serif text-lg text-camel-900">
                        {member.name}
                      </h3>
                      {!member.isActive && (
                        <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700">
                          Đã khóa
                        </span>
                      )}
                    </div>
                    <p className="truncate text-sm text-camel-600">
                      @{member.username}
                    </p>
                    <p className="mt-1 text-xs text-camel-500">
                      Sinh {formatDate(member.dob)}
                      {member.phone ? ` · ${member.phone}` : ""}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex gap-2 text-[11px] font-semibold text-camel-600">
                  <span className="rounded-full bg-camel-100 px-2.5 py-1">
                    {member.claimedCount ?? 0} lịch đã nhận
                  </span>
                  <span className="rounded-full bg-camel-100 px-2.5 py-1">
                    {member.completedCount ?? 0} hoàn thành
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-camel-200 pt-3">
                  <button
                    onClick={() => openEdit(member)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-camel-300 bg-camel-100 px-3 py-1.5 text-[13px] font-medium text-camel-800 transition hover:bg-camel-200"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    onClick={() => resetPassword(member)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-camel-300 bg-camel-100 px-3 py-1.5 text-[13px] font-medium text-camel-800 transition hover:bg-camel-200"
                  >
                    <KeyRound size={12} /> Đặt lại mật khẩu
                  </button>
                  <button
                    onClick={() => toggleActive(member)}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-full border border-camel-300 bg-camel-100 px-3 py-1.5 text-[13px] font-medium text-camel-800 transition hover:bg-camel-200 disabled:opacity-50"
                  >
                    {member.isActive ? (
                      <Lock size={12} />
                    ) : (
                      <Unlock size={12} />
                    )}{" "}
                    {member.isActive ? "Khóa" : "Mở khóa"}
                  </button>
                  <button
                    onClick={() => removeStaff(member)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-[13px] font-medium text-red-700 transition hover:bg-red-100"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </main>

      {/* Modal thêm / sửa nhân viên */}
      {(showAdd || editTarget) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-camel-900/40 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={closeForm}
        >
          <div
            className="max-h-[92vh] w-full overflow-y-auto rounded-t-[2rem] bg-camel-50 p-5 shadow-2xl sm:max-w-lg sm:rounded-[2rem] sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-serif text-2xl text-camel-900">
                {formTitle}
              </h2>
              <button
                onClick={closeForm}
                aria-label="Đóng"
                className="rounded-full border border-camel-200 bg-camel-100 p-2.5 text-camel-700 transition hover:bg-camel-200"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-5 flex items-center gap-4">
              {draft.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={draft.photoUrl}
                  alt="Ảnh đại diện"
                  className="h-20 w-20 rounded-full border border-camel-200 object-cover"
                />
              ) : (
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-camel-100 text-camel-400">
                  <ImagePlus size={24} />
                </span>
              )}
              <label className="cursor-pointer rounded-full border border-camel-300 bg-camel-100 px-4 py-2.5 text-sm font-medium text-camel-800 transition hover:bg-camel-200">
                Chọn ảnh
                <input
                  type="file"
                  accept="image/*"
                  onChange={pickPhoto}
                  className="hidden"
                />
              </label>
              {draft.photoUrl && (
                <button
                  onClick={() =>
                    setDraft((current) => ({ ...current, photoUrl: "" }))
                  }
                  className="text-xs font-semibold text-camel-600 underline-offset-2 hover:underline"
                >
                  Xóa ảnh
                </button>
              )}
            </div>

            <label className="mt-4 block text-sm font-semibold text-camel-900">
              Họ và tên *
              <input
                value={draft.name}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="VD: Nguyễn Ngọc Hài Nhi"
                className={inputClass}
              />
            </label>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-camel-900">
                Ngày sinh *
                <input
                  type="date"
                  value={draft.dob}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      dob: event.target.value,
                    }))
                  }
                  className={inputClass}
                />
              </label>
              <label className="block text-sm font-semibold text-camel-900">
                Số điện thoại (không bắt buộc)
                <input
                  value={draft.phone}
                  onChange={(event) => {
                    setDraft((current) => ({
                      ...current,
                      phone: event.target.value,
                    }));
                    if (phoneError) setPhoneError("");
                  }}
                  placeholder="VD: 0912345678"
                  inputMode="tel"
                  className={inputClass}
                />
                {phoneError && (
                  <span className="mt-1 block text-xs font-medium text-red-600">
                    {phoneError}
                  </span>
                )}
              </label>
            </div>

            {!editTarget && (
              <p className="mt-4 rounded-xl border border-camel-200 bg-camel-100/60 px-4 py-3 text-xs text-camel-600">
                Tên đăng nhập sẽ tự sinh từ họ tên + năm sinh (VD: Nguyễn Ngọc
                Hài Nhi sinh 2002 →{" "}
                <span className="font-semibold">nhinnh2002</span>). Mật khẩu mặc
                định:{" "}
                <span className="font-semibold">{DEFAULT_PASSWORD_NOTE}</span>.
              </p>
            )}

            {error && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                {error}
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={closeForm}
                className="rounded-full border border-camel-300 bg-camel-100 px-6 py-2.5 text-sm font-medium text-camel-800 transition hover:bg-camel-200"
              >
                Đóng
              </button>
              <button
                onClick={editTarget ? updateStaff : createStaff}
                disabled={busy}
                className="rounded-full bg-camel-800 px-6 py-2.5 text-sm font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-60"
              >
                {busy
                  ? "Đang lưu..."
                  : editTarget
                    ? "Lưu thay đổi"
                    : "Tạo tài khoản"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal báo tạo thành công: hiện username đã sinh + mật khẩu mặc định */}
      {created && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-camel-900/40 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setCreated(null)}
        >
          <div
            className="w-full rounded-t-[2rem] bg-camel-50 p-5 shadow-2xl sm:max-w-md sm:rounded-[2rem] sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="font-serif text-2xl text-camel-900">
              Đã tạo tài khoản
            </h2>
            <div className="mt-4 flex items-center gap-4 rounded-2xl border border-camel-200 bg-camel-100/60 p-4">
              <StaffAvatar staff={created} size="h-14 w-14 text-xl" />
              <div>
                <p className="font-semibold text-camel-900">{created.name}</p>
                <p className="mt-0.5 text-sm text-camel-600">
                  Tên đăng nhập:{" "}
                  <span className="rounded-md bg-camel-800 px-2 py-0.5 font-mono text-camel-50">
                    {created.username}
                  </span>
                </p>
                <p className="mt-1 text-sm text-camel-600">
                  Mật khẩu mặc định:{" "}
                  <span className="rounded-md bg-camel-800 px-2 py-0.5 font-mono text-camel-50">
                    {DEFAULT_PASSWORD_NOTE}
                  </span>
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-camel-600">
              Hãy đưa thông tin này cho nhân viên — họ có thể đổi việc nhận lịch
              ngay sau khi đăng nhập.
            </p>
            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setCreated(null)}
                className="rounded-full bg-camel-800 px-6 py-2.5 text-sm font-medium text-camel-50 transition hover:bg-camel-700"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel="Xác nhận"
          busyLabel="Đang xử lý..."
          onCancel={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}
    </div>
  );
}
