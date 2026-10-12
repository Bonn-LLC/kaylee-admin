"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Loader2, Plus, RotateCcw, Trash2, X } from "lucide-react";
import AdminHeader from "@/components/AdminHeader";
import Toaster from "@/components/Toaster";
import ConfirmDialog from "@/components/ConfirmDialog";
import { isValidTimeString, todayDateString } from "@/lib/booking";
import { toast } from "@/lib/toast";
import type { Session } from "@/lib/auth";

type StaffMember = { id: number; name: string; isActive: boolean };
type TemplateShift = {
  staffId: number;
  weekday: number;
  startTime: string;
  endTime: string;
};
type RosterShift = {
  staffId: number;
  staffName: string;
  startTime: string;
  endTime: string;
};
type SlotInfo = {
  time: string;
  capacity: number;
  booked: number;
  remaining: number;
};
type BreakRow = { key: string; start: string; end: string };

type DayDetail = {
  date: string;
  weekday: number;
  hasOverride: boolean;
  daySchedule: {
    isClosed: boolean;
    slotMinutes: number | null;
    blockedTimes: string[];
  } | null;
  templateShifts: RosterShift[];
  overrideShifts: RosterShift[];
  effective: {
    closed: boolean;
    slotMinutes: number;
    slots: SlotInfo[];
    shifts: RosterShift[];
  };
};

type EditorShift = {
  key: string;
  staffId: number;
  startTime: string;
  endTime: string;
};
type DayDraft = {
  isClosed: boolean;
  slotMinutes: number | "";
  blockedTimes: string[];
  shifts: EditorShift[];
};

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAY_LONG: Record<number, string> = {
  0: "Chủ nhật",
  1: "Thứ hai",
  2: "Thứ ba",
  3: "Thứ tư",
  4: "Thứ năm",
  5: "Thứ sáu",
  6: "Thứ bảy",
};
const SLOT_MINUTE_OPTIONS = [30, 45, 60, 90, 120];

const inputClass =
  "w-full rounded-xl border border-camel-200 bg-camel-100/60 px-3 py-2.5 text-sm outline-none ring-camel-400 focus:ring-2";
// Ô giờ: padding nhỏ gọn trên mobile/tablet, ẩn icon đồng hồ trên mobile để text không bị cắt
const timeInputClass =
  "w-full min-w-0 rounded-lg sm:rounded-xl border border-camel-200 bg-camel-100/60 px-2 py-1.5 text-xs sm:px-1.5 sm:py-1 sm:text-sm outline-none ring-camel-400 focus:ring-2 [&::-webkit-calendar-picker-indicator]:hidden sm:[&::-webkit-calendar-picker-indicator]:block";
const selectClass =
  "min-h-9 sm:min-h-10 rounded-lg sm:rounded-xl border border-camel-200 bg-camel-50 px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm text-camel-800 outline-none ring-camel-400 focus:ring-2";

let shiftKey = 0;
const nextShiftKey = () => `shift-${++shiftKey}`;
let rowKey = 0;
const nextRowKey = () => `break-${++rowKey}`;

// 'YYYY-MM-DD' → 'dd/mm/yyyy' (tách chuỗi để tránh lệch múi giờ)
const formatDay = (date: string) => {
  const [, m, d] = date.split("-");
  return `${d}/${m}/${date.slice(0, 4)}`;
};

export default function ScheduleManager({ session }: { session: Session }) {
  // ----- Cài đặt chung -----
  const [slotMinutes, setSlotMinutes] = useState(60);
  const [breakRows, setBreakRows] = useState<BreakRow[]>([]);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState("");

  // ----- Lịch tuần mặc định -----
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(null);
  // templates[staffId][weekday] = các ca
  const [templates, setTemplates] = useState<
    Record<string, Record<string, EditorShift[]>>
  >({});
  const [dirtyStaffIds, setDirtyStaffIds] = useState<Set<number>>(new Set());
  const [openWeekday, setOpenWeekday] = useState<Record<string, number>>({});
  const [templatesReady, setTemplatesReady] = useState(false);
  const [templatesBusy, setTemplatesBusy] = useState(false);
  const [templatesMessage, setTemplatesMessage] = useState("");
  const [templatesError, setTemplatesError] = useState("");
  const [quickHours, setQuickHours] = useState({
    startTime: "09:00",
    endTime: "18:00",
    weekdays: WEEKDAY_ORDER,
  });
  const [quickHoursError, setQuickHoursError] = useState("");
  const [quickHoursMessage, setQuickHoursMessage] = useState("");

  // ----- Chỉnh theo ngày -----
  const [dayDate, setDayDate] = useState(todayDateString());
  const [dayDetail, setDayDetail] = useState<DayDetail | null>(null);
  const [dayDraft, setDayDraft] = useState<DayDraft | null>(null);
  const [dayDirty, setDayDirty] = useState(false);
  const [dayLoading, setDayLoading] = useState(true);
  const [dayBusy, setDayBusy] = useState(false);
  const [dayMessage, setDayMessage] = useState("");
  const [dayError, setDayError] = useState("");
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const templatesToState = (list: TemplateShift[]) => {
    const next: Record<string, Record<string, EditorShift[]>> = {};
    for (const item of list) {
      const staff = (next[String(item.staffId)] ??= {});
      const shifts = (staff[String(item.weekday)] ??= []);
      shifts.push({
        key: nextShiftKey(),
        staffId: item.staffId,
        startTime: item.startTime,
        endTime: item.endTime,
      });
    }
    return next;
  };

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/api/schedule/settings").then((res) =>
        res.ok ? res.json() : null,
      ),
      fetch("/api/staff").then((res) => (res.ok ? res.json() : { staff: [] })),
      fetch("/api/schedule/templates").then((res) =>
        res.ok ? res.json() : { templates: [] },
      ),
    ])
      .then(([settings, staffData, templateData]) => {
        if (!alive) return;
        if (settings?.slotMinutes) setSlotMinutes(settings.slotMinutes);
        setBreakRows(
          ((settings?.breakTimes ?? []) as string[]).map((range) => ({
            key: nextRowKey(),
            start: range.split("-")[0],
            end: range.split("-")[1],
          })),
        );
        setStaffList((staffData?.staff ?? []) as StaffMember[]);
        const next = templatesToState(
          (templateData?.templates ?? []) as TemplateShift[],
        );
        setTemplates(next);
        setTemplatesReady(true);
        const firstActive = ((staffData?.staff ?? []) as StaffMember[]).find(
          (member) => member.isActive,
        );
        setSelectedStaffId(firstActive ? firstActive.id : null);
      })
      .catch(() => {
        if (alive) setTemplatesError("Không tải được lịch tuần mặc định.");
      })
      .finally(() => {
        if (alive) setTemplatesReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const draftFromDetail = (detail: DayDetail): DayDraft => ({
    isClosed: detail.daySchedule?.isClosed ?? false,
    slotMinutes: detail.daySchedule?.slotMinutes ?? "",
    blockedTimes: detail.daySchedule?.blockedTimes ?? [],
    shifts: (detail.hasOverride
      ? detail.overrideShifts
      : detail.templateShifts
    ).map((shift) => ({
      key: nextShiftKey(),
      staffId: shift.staffId,
      startTime: shift.startTime,
      endTime: shift.endTime,
    })),
  });

  const loadDay = (date: string, rebuildDraft: boolean) => {
    setDayLoading(true);
    setDayMessage("");
    setDayError("");
    fetch(`/api/schedule/day?date=${date}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!data?.date) {
          setDayDetail(null);
          if (rebuildDraft) setDayDraft(null);
          setDayError(data?.error ?? "Không tải được lịch ngày này.");
          return;
        }
        setDayDetail(data as DayDetail);
        if (rebuildDraft) {
          setDayDraft(draftFromDetail(data as DayDetail));
          setDayDirty(false);
        }
      })
      .catch(() => setDayError("Không thể kết nối máy chủ."))
      .finally(() => setDayLoading(false));
  };

  useEffect(() => {
    loadDay(dayDate, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayDate]);

  const editDayDraft = (updater: (current: DayDraft) => DayDraft) => {
    setDayDraft((current) => (current ? updater(current) : current));
    setDayDirty(true);
    setDayMessage("");
  };

  const saveSettings = async () => {
    setSettingsError("");
    // Bỏ qua hàng bỏ trống hoàn toàn; hàng điền dở hoặc sai thứ tự thì chặn lưu ngay
    const filled = breakRows.filter((row) => row.start || row.end);
    for (const row of filled) {
      if (!row.start || !row.end) {
        setSettingsError(
          "Vui lòng điền đủ giờ bắt đầu và giờ kết thúc cho mỗi khoảng nghỉ.",
        );
        return;
      }
      if (row.start >= row.end) {
        setSettingsError("Giờ kết thúc nghỉ phải sau giờ bắt đầu.");
        return;
      }
    }
    const breakTimes = [
      ...new Set(filled.map((row) => `${row.start}-${row.end}`)),
    ].sort();

    setSettingsBusy(true);
    try {
      const res = await fetch("/api/schedule/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotMinutes, breakTimes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSettingsError(data.error ?? "Không lưu được cài đặt.");
        return;
      }
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2000);
    } finally {
      setSettingsBusy(false);
    }
  };

  const updateTemplateShifts = (
    staffId: number,
    weekday: number,
    updater: (current: EditorShift[]) => EditorShift[],
  ) => {
    setTemplates((current) => {
      const staff = { ...(current[String(staffId)] ?? {}) };
      staff[String(weekday)] = updater(staff[String(weekday)] ?? []);
      return { ...current, [String(staffId)]: staff };
    });
    setDirtyStaffIds((current) => new Set(current).add(staffId));
  };

  /** Các thứ sẽ thực sự đổi thành 1 ca duy nhất khi áp giờ nhanh (bỏ qua thứ đã đúng giờ đó) */
  const bulkChangedWeekdays = (
    staffId: number,
    weekdays: number[],
    startTime: string,
    endTime: string,
  ) => {
    const byWeekday = templates[String(staffId)] ?? {};
    return weekdays.filter((weekday) => {
      const shifts = byWeekday[String(weekday)] ?? [];
      return !(
        shifts.length === 1 &&
        shifts[0].startTime === startTime &&
        shifts[0].endTime === endTime
      );
    });
  };

  /** Áp một khung giờ cho các thứ đã chọn của nhân viên đang chọn — chỉ sửa bản nháp, chưa gọi API */
  const applyQuickHours = (
    staffId: number,
    changedWeekdays: number[],
    startTime: string,
    endTime: string,
    staffName: string,
  ) => {
    setTemplates((current) => {
      const staff = { ...(current[String(staffId)] ?? {}) };
      for (const weekday of changedWeekdays) {
        staff[String(weekday)] = [
          { key: nextShiftKey(), staffId, startTime, endTime },
        ];
      }
      return { ...current, [String(staffId)]: staff };
    });
    setDirtyStaffIds((current) => new Set(current).add(staffId));
    setTemplatesMessage("");
    setTemplatesError("");
    setQuickHoursError("");
    setQuickHoursMessage(
      `Đã áp ${startTime}–${endTime} cho ${changedWeekdays.length} ngày của ${staffName}. Bấm "Lưu lịch tuần" để lưu lại.`,
    );
    setOpenWeekday((current) => ({ ...current, [String(staffId)]: -1 }));
  };

  const formatWeekdayList = (weekdays: number[]) =>
    weekdays.map((weekday) => WEEKDAY_LONG[weekday]).join(", ");

  /** Điền giờ nhanh (mặc định cả tuần); ca khác giờ hiện có sẽ hỏi xác nhận trước khi thay */
  const quickFillWeek = () => {
    setQuickHoursError("");
    if (!selectedStaff) {
      setQuickHoursError("Vui lòng chọn nhân viên trước.");
      return;
    }
    if (quickHours.weekdays.length === 0) {
      setQuickHoursError("Chọn ít nhất một thứ để áp giờ.");
      return;
    }
    if (
      !isValidTimeString(quickHours.startTime) ||
      !isValidTimeString(quickHours.endTime)
    ) {
      setQuickHoursError("Giờ không hợp lệ. Vui lòng nhập lại.");
      return;
    }
    if (quickHours.startTime >= quickHours.endTime) {
      setQuickHoursError("Giờ kết thúc phải sau giờ bắt đầu.");
      return;
    }
    const staffId = selectedStaff.id;
    const staffName = selectedStaff.name;
    const startTime = quickHours.startTime;
    const endTime = quickHours.endTime;
    const weekdays = [...quickHours.weekdays].sort((a, b) => a - b);
    const changed = bulkChangedWeekdays(staffId, weekdays, startTime, endTime);
    if (changed.length === 0) {
      setQuickHoursMessage("Các thứ đã chọn đã đúng khung giờ này.");
      return;
    }
    const apply = () =>
      applyQuickHours(staffId, changed, startTime, endTime, staffName);
    if (
      changed.some(
        (weekday) =>
          (templates[String(staffId)]?.[String(weekday)] ?? []).length > 0,
      )
    ) {
      setConfirmState({
        title: "Thay lịch các ngày đã có ca?",
        description: `Mỗi ngày được chọn sẽ chỉ còn 1 ca ${startTime}–${endTime}. Ca cũ sẽ bị thay (kể cả ca đôi và khoảng nghỉ giữa ca). Thay đổi: ${formatWeekdayList(changed)} — nhân viên ${staffName}.`,
        onConfirm: async () => {
          setConfirmState(null);
          apply();
        },
      });
      return;
    }
    apply();
  };

  const toggleQuickWeekday = (weekday: number) => {
    setQuickHours((current) => ({
      ...current,
      weekdays: current.weekdays.includes(weekday)
        ? current.weekdays.filter((item) => item !== weekday)
        : [...current.weekdays, weekday].sort((a, b) => a - b),
    }));
    setQuickHoursError("");
    setQuickHoursMessage("");
  };

  /** Lưu lịch tuần của đúng 1 nhân viên (PUT ?staffId=) — không đụng chỉnh của nhân viên khác */
  const saveTemplatesFor = async (staffId: number) => {
    const member = staffList.find((item) => item.id === staffId);
    setTemplatesBusy(true);
    setTemplatesMessage("");
    setTemplatesError("");
    try {
      const flat: TemplateShift[] = [];
      for (const [weekday, shifts] of Object.entries(
        templates[String(staffId)] ?? {},
      )) {
        for (const shift of shifts) {
          flat.push({
            staffId,
            weekday: Number(weekday),
            startTime: shift.startTime,
            endTime: shift.endTime,
          });
        }
      }
      const res = await fetch(`/api/schedule/templates?staffId=${staffId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templates: flat }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTemplatesError(data.error ?? "Không lưu được lịch tuần.");
        return;
      }
      // Chỉ thay phần của nhân viên vừa lưu, giữ nguyên chỉnh dở của nhân viên khác
      const savedForStaff = templatesToState(
        ((data.templates ?? []) as TemplateShift[]).filter(
          (item) => item.staffId === staffId,
        ),
      );
      setTemplates((current) => ({
        ...current,
        [String(staffId)]: savedForStaff[String(staffId)] ?? {},
      }));
      setDirtyStaffIds((current) => {
        const next = new Set(current);
        next.delete(staffId);
        return next;
      });
      setTemplatesMessage(
        member ? `Đã lưu lịch tuần cho ${member.name}.` : "Đã lưu lịch tuần.",
      );

      // Lịch tuần đổi → preview ngày đang xem thay đổi theo; chỉ làm mới draft khi phần chỉnh ngày không có thay đổi dở
      const refreshed = await fetch(`/api/schedule/day?date=${dayDate}`)
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);
      if (refreshed?.date) {
        setDayDetail(refreshed as DayDetail);
        if (!dayDirty) {
          setDayDraft(draftFromDetail(refreshed as DayDetail));
          setDayDirty(false);
        }
      }
    } finally {
      setTemplatesBusy(false);
    }
  };

  const saveDay = async () => {
    if (!dayDraft) return;
    setDayBusy(true);
    setDayMessage("");
    setDayError("");
    try {
      const res = await fetch(`/api/schedule/day?date=${dayDate}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isClosed: dayDraft.isClosed,
          slotMinutes:
            dayDraft.slotMinutes === "" ? null : dayDraft.slotMinutes,
          blockedTimes: dayDraft.blockedTimes,
          shifts: dayDraft.shifts.map(({ staffId, startTime, endTime }) => ({
            staffId,
            startTime,
            endTime,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDayError(data.error ?? "Không lưu được lịch ngày này.");
        return;
      }
      setDayDetail(data as DayDetail);
      setDayDraft(draftFromDetail(data as DayDetail));
      setDayDirty(false);
      setDayMessage("Đã lưu lịch ngày này.");
    } catch {
      setDayError("Không thể kết nối máy chủ.");
    } finally {
      setDayBusy(false);
    }
  };

  const resetDay = () => {
    setConfirmState({
      title: "Về lịch tuần mặc định?",
      description:
        "Bỏ mọi chỉnh riêng của ngày này và quay về lịch tuần mặc định.",
      onConfirm: async () => {
        setDayBusy(true);
        setDayMessage("");
        setDayError("");
        try {
          const res = await fetch(`/api/schedule/day?date=${dayDate}`, {
            method: "DELETE",
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setDayError(data.error ?? "Không bỏ được chỉnh riêng.");
            return;
          }
          setConfirmState(null);
          loadDay(dayDate, true);
          toast.success("Đã quay về lịch tuần mặc định.");
        } finally {
          setDayBusy(false);
        }
      },
    });
  };

  /** Bật/tắt làm việc của 1 nhân viên trong ngày: tắt = bỏ hết ca (server tự ghi nghỉ riêng) */
  const setStaffWorking = (staffId: number, working: boolean) => {
    editDayDraft((current) => ({
      ...current,
      shifts: working
        ? [
            ...current.shifts.filter((shift) => shift.staffId !== staffId),
            {
              key: nextShiftKey(),
              staffId,
              startTime: "09:00",
              endTime: "18:00",
            },
          ]
        : current.shifts.filter((shift) => shift.staffId !== staffId),
    }));
  };

  const addShiftToStaff = (staffId: number) => {
    editDayDraft((current) => ({
      ...current,
      shifts: [
        ...current.shifts,
        { key: nextShiftKey(), staffId, startTime: "09:00", endTime: "18:00" },
      ],
    }));
  };

  const activeStaff = staffList.filter((member) => member.isActive);
  const selectedStaff =
    activeStaff.find((member) => member.id === selectedStaffId) ?? null;

  // Đổi nhân viên thì bỏ xác nhận đang dở của lịch tuần (tránh áp nhầm sang người khác)
  useEffect(() => {
    setConfirmState(null);
    setQuickHoursMessage("");
    setQuickHoursError("");
  }, [selectedStaffId]);

  /** Hàng giờ làm (dùng cho cả lịch tuần và ca theo ngày): [từ] → [đến] [xóa] + Thêm ca */
  const renderShiftRows = (
    shifts: EditorShift[],
    onChange: (updater: (current: EditorShift[]) => EditorShift[]) => void,
    onAdd: () => void,
  ) => (
    <div className="space-y-2">
      {shifts.length === 0 && (
        <p className="text-sm text-camel-500">Nghỉ — không có ca nào.</p>
      )}
      {shifts.map((shift) => (
        <div
          key={shift.key}
          className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_34px] items-center gap-1.5 rounded-lg border border-camel-200 bg-camel-50 p-1.5 sm:grid-cols-[120px_16px_120px_36px] sm:gap-2 sm:p-2"
        >
          <input
            type="time"
            value={shift.startTime}
            onChange={(event) =>
              onChange((current) =>
                current.map((item) =>
                  item.key === shift.key
                    ? { ...item, startTime: event.target.value }
                    : item,
                ),
              )
            }
            className={timeInputClass}
            aria-label="Giờ bắt đầu"
          />
          <span className="text-center text-[10px] text-camel-400">→</span>
          <input
            type="time"
            value={shift.endTime}
            onChange={(event) =>
              onChange((current) =>
                current.map((item) =>
                  item.key === shift.key
                    ? { ...item, endTime: event.target.value }
                    : item,
                ),
              )
            }
            className={timeInputClass}
            aria-label="Giờ kết thúc"
          />
          <button
            type="button"
            onClick={() =>
              onChange((current) =>
                current.filter((item) => item.key !== shift.key),
              )
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-500 transition hover:bg-red-100 sm:h-9 sm:w-9"
            aria-label="Xóa ca"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-camel-400 bg-camel-50 px-3 py-1 text-xs font-medium text-camel-700 transition hover:bg-camel-100 sm:h-9 sm:px-4 sm:text-[13px]"
      >
        <Plus size={12} /> Thêm ca
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-camel-50 text-camel-900">
      <AdminHeader session={session} />
      <Toaster />
      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 lg:px-10">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-camel-600">
            Quản lý salon
          </p>
          <h1 className="mt-1 font-serif text-2xl text-camel-900 sm:text-3xl">
            Lịch làm việc &amp; slot đặt lịch
          </h1>
          <p className="mt-1 text-sm text-camel-600">
            Slot cho khách đặt online sinh từ lịch làm việc — số chỗ của mỗi
            slot bằng số nhân viên đang làm trong khung giờ đó.
          </p>
        </div>

        {/* Cài đặt chung */}
        <section className="rounded-2xl border border-camel-200 bg-camel-50 p-4 sm:p-5">
          <h2 className="font-serif text-lg text-camel-900">Cài đặt chung</h2>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="block text-sm font-semibold text-camel-900">
              Thời lượng 1 slot (mặc định)
              <select
                value={slotMinutes}
                onChange={(event) => setSlotMinutes(Number(event.target.value))}
                className={`${selectClass} mt-2 block w-44`}
              >
                {SLOT_MINUTE_OPTIONS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} phút
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-4 border-t border-camel-200 pt-4">
            <p className="text-sm font-semibold text-camel-900">
              Giờ nghỉ cố định
            </p>
            <p className="mt-0.5 text-xs text-camel-600">
              Áp dụng cho mọi ngày trong tuần (VD: nghỉ trưa 12:00–14:00). Mọi
              slot giao với khoảng nghỉ này sẽ không nhận đặt. Cần nghỉ riêng
              một ngày cụ thể? Dùng phần &quot;Chỉnh theo ngày&quot; bên dưới.
            </p>
            <div className="mt-3 space-y-2">
              {breakRows.length === 0 && (
                <p className="text-sm text-camel-500">
                  Không có khoảng nghỉ nào.
                </p>
              )}
              {breakRows.map((row) => (
                <div
                  key={row.key}
                  className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_34px] items-center gap-1.5 rounded-lg border border-camel-200 bg-camel-50 p-1.5 sm:grid-cols-[120px_16px_120px_36px] sm:gap-2 sm:p-2"
                >
                  <input
                    type="time"
                    value={row.start}
                    onChange={(event) =>
                      setBreakRows((current) =>
                        current.map((item) =>
                          item.key === row.key
                            ? { ...item, start: event.target.value }
                            : item,
                        ),
                      )
                    }
                    className={timeInputClass}
                    aria-label="Giờ bắt đầu nghỉ"
                  />
                  <span className="text-center text-[10px] text-camel-400">
                    →
                  </span>
                  <input
                    type="time"
                    value={row.end}
                    onChange={(event) =>
                      setBreakRows((current) =>
                        current.map((item) =>
                          item.key === row.key
                            ? { ...item, end: event.target.value }
                            : item,
                        ),
                      )
                    }
                    className={timeInputClass}
                    aria-label="Giờ kết thúc nghỉ"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setBreakRows((current) =>
                        current.filter((item) => item.key !== row.key),
                      )
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-500 transition hover:bg-red-100 sm:h-9 sm:w-9"
                    aria-label="Xóa khoảng nghỉ"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setBreakRows((current) => [
                    ...current,
                    { key: nextRowKey(), start: "12:00", end: "14:00" },
                  ])
                }
                className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-camel-400 bg-camel-50 px-3 py-1 text-xs font-medium text-camel-700 transition hover:bg-camel-100 sm:h-9 sm:px-4 sm:text-[13px]"
              >
                <Plus size={12} /> Thêm khoảng nghỉ
              </button>
            </div>
          </div>

          {settingsError && (
            <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {settingsError}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={saveSettings}
              disabled={settingsBusy}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-camel-800 px-4 py-2 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-60 sm:h-10 sm:px-5 sm:text-sm"
            >
              {settingsBusy && <Loader2 size={13} className="animate-spin" />}
              Lưu cài đặt
            </button>
            {settingsSaved && (
              <span className="text-sm font-medium text-emerald-700">
                Đã lưu.
              </span>
            )}
          </div>
        </section>

        {/* Lịch tuần mặc định */}
        <section className="rounded-2xl border border-camel-200 bg-camel-50 p-4 sm:p-5">
          <h2 className="font-serif text-lg text-camel-900">
            Lịch tuần mặc định
          </h2>
          <p className="mt-0.5 text-xs text-camel-600">
            Chọn nhân viên rồi khai giờ làm từng ngày trong tuần. Lịch này lặp
            lại hằng tuần, áp dụng cho mọi ngày không được chỉnh riêng ở phần
            dưới.
          </p>

          {activeStaff.length === 0 ? (
            <p className="mt-4 text-sm text-camel-500">
              Chưa có nhân viên nào đang làm.
            </p>
          ) : (
            <>
              {/* Mobile: dropdown chọn nhân viên để tiết kiệm không gian */}
              <div className="mt-3 sm:hidden">
                <select
                  value={selectedStaffId ?? ""}
                  onChange={(e) => setSelectedStaffId(Number(e.target.value))}
                  className={selectClass + " w-full"}
                >
                  {activeStaff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                      {dirtyStaffIds.has(member.id) ? " •" : ""}
                    </option>
                  ))}
                </select>
              </div>
              {/* Desktop: tabs nhân viên */}
              <div className="mt-4 hidden flex-wrap gap-2 sm:flex">
                {activeStaff.map((member) => {
                  const selected = member.id === selectedStaffId;
                  const dirty = dirtyStaffIds.has(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedStaffId(member.id)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                        selected
                          ? "bg-camel-800 text-camel-50"
                          : "border border-camel-300 bg-camel-50 text-camel-700 hover:bg-camel-100"
                      }`}
                    >
                      {member.name}
                      {dirty && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${selected ? "bg-camel-200" : "bg-amber-500"}`}
                          title="Có thay đổi chưa lưu"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Điền giờ nhanh cho cả tuần — không tự lưu, chỉ điền vào lịch bên dưới */}
              <div className="mt-4 rounded-2xl border border-camel-200 bg-camel-100/40 p-3 sm:p-4">
                <p className="text-sm font-semibold text-camel-900">
                  Điền giờ nhanh cho cả tuần
                </p>
                <p className="mt-0.5 text-xs text-camel-600">
                  Nhập giờ một lần rồi áp cho các thứ được chọn bên dưới. Chỉ
                  điền vào lịch nháp — bấm &quot;Lưu lịch tuần&quot; để lưu thật.
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="text-xs font-semibold text-camel-900">
                    Giờ bắt đầu
                    <input
                      type="time"
                      value={quickHours.startTime}
                      onChange={(event) => {
                        setQuickHours((current) => ({
                          ...current,
                          startTime: event.target.value,
                        }));
                        setQuickHoursError("");
                        setQuickHoursMessage("");
                      }}
                      className={`${timeInputClass} mt-1 block w-28 sm:w-32`}
                    />
                  </label>
                  <label className="text-xs font-semibold text-camel-900">
                    Giờ kết thúc
                    <input
                      type="time"
                      value={quickHours.endTime}
                      onChange={(event) => {
                        setQuickHours((current) => ({
                          ...current,
                          endTime: event.target.value,
                        }));
                        setQuickHoursError("");
                        setQuickHoursMessage("");
                      }}
                      className={`${timeInputClass} mt-1 block w-28 sm:w-32`}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={quickFillWeek}
                    disabled={!templatesReady || templatesBusy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-camel-800 px-4 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-60 sm:h-10 sm:px-5 sm:text-sm"
                  >
                    <Plus size={13} />
                    Áp cho các thứ đã chọn
                  </button>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickHours((current) => ({ ...current, weekdays: WEEKDAY_ORDER }))}
                      className="inline-flex h-9 items-center rounded-full border border-camel-300 bg-camel-50 px-3 text-xs font-medium text-camel-700 transition hover:bg-camel-100 sm:h-10 sm:px-4"
                    >
                      Chọn cả tuần
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickHours((current) => ({ ...current, weekdays: [] }))}
                      className="inline-flex h-9 items-center rounded-full border border-camel-300 bg-camel-50 px-3 text-xs font-medium text-camel-700 transition hover:bg-camel-100 sm:h-10 sm:px-4"
                    >
                      Bỏ chọn hết
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
                  {WEEKDAY_ORDER.map((day) => {
                    const checked = quickHours.weekdays.includes(day);
                    return (
                      <label
                        key={day}
                        className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition sm:min-h-9 sm:px-3 ${
                          checked
                            ? "border-camel-800 bg-camel-800 text-camel-50"
                            : "border-camel-300 bg-camel-50 text-camel-700 hover:bg-camel-100"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleQuickWeekday(day)}
                          className="h-3.5 w-3.5 accent-camel-800"
                        />
                        {WEEKDAY_LONG[day]}
                      </label>
                    );
                  })}
                </div>
                {quickHoursError && (
                  <p className="mt-2 text-xs font-semibold text-red-700">
                    {quickHoursError}
                  </p>
                )}
                {quickHoursMessage && (
                  <p className="mt-2 text-xs font-semibold text-emerald-700">
                    {quickHoursMessage}
                  </p>
                )}
              </div>

              {selectedStaff && (
                <div className="mt-4 space-y-2">
                  {WEEKDAY_ORDER.map((day) => {
                    const byWeekday = templates[String(selectedStaff.id)] ?? {};
                    const shifts = byWeekday[String(day)] ?? [];
                    const open =
                      (openWeekday[String(selectedStaff.id)] ?? -1) === day;
                    return (
                      <div
                        key={day}
                        className="rounded-2xl border border-camel-200 bg-camel-100/40"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenWeekday((current) => ({
                              ...current,
                              [String(selectedStaff.id)]: open ? -1 : day,
                            }))
                          }
                          aria-expanded={open}
                          className="flex min-h-12 w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left sm:px-4"
                        >
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-camel-900">
                              {WEEKDAY_LONG[day]}
                            </span>
                            {shifts.length === 0 ? (
                              <span className="rounded-full border border-dashed border-camel-300 px-2 py-0.5 text-[11px] font-medium text-camel-400">
                                Nghỉ
                              </span>
                            ) : (
                              shifts.map((shift) => (
                                <span
                                  key={shift.key}
                                  className="rounded-full border border-camel-300 bg-camel-50 px-2 py-0.5 text-[11px] font-medium text-camel-700"
                                >
                                  {shift.startTime}–{shift.endTime}
                                </span>
                              ))
                            )}
                            {dirtyStaffIds.has(selectedStaff.id) && (
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-amber-500"
                                title="Có thay đổi chưa lưu"
                              />
                            )}
                          </span>
                          <ChevronDown
                            size={16}
                            className={`shrink-0 text-camel-500 transition ${open ? "rotate-180" : ""}`}
                          />
                        </button>
                        {open && (
                          <div className="border-t border-camel-200 px-3 py-3 sm:px-4">
                            {renderShiftRows(
                              shifts,
                              (updater) =>
                                updateTemplateShifts(
                                  selectedStaff.id,
                                  day,
                                  updater,
                                ),
                              () =>
                                updateTemplateShifts(
                                  selectedStaff.id,
                                  day,
                                  (current) => [
                                    ...current,
                                    {
                                      key: nextShiftKey(),
                                      staffId: selectedStaff.id,
                                      startTime: "09:00",
                                      endTime: "18:00",
                                    },
                                  ],
                                ),
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {templatesError && (
                <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  {templatesError}
                </p>
              )}
              {templatesMessage && (
                <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                  {templatesMessage}
                </p>
              )}
              {selectedStaff &&
                dirtyStaffIds.has(selectedStaff.id) &&
                !templatesMessage && (
                  <p className="mt-3 text-xs font-medium text-amber-700">
                    Lịch của {selectedStaff.name} có thay đổi chưa lưu.
                  </p>
                )}
              {selectedStaff && (
                <button
                  onClick={() => saveTemplatesFor(selectedStaff.id)}
                  disabled={templatesBusy}
                  className="mt-3 inline-flex h-9 items-center gap-2 rounded-full bg-camel-800 px-4 py-2 text-xs font-medium text-camel-50 transition hover:bg-camel-700 disabled:opacity-60 sm:h-10 sm:px-5 sm:text-sm"
                >
                  {templatesBusy && (
                    <Loader2 size={13} className="animate-spin" />
                  )}
                  <span className="sm:hidden">Lưu lịch tuần</span>
                  <span className="hidden sm:inline">
                    Lưu lịch tuần của {selectedStaff.name}
                  </span>
                </button>
              )}
            </>
          )}
        </section>

        {/* Chỉnh theo ngày */}
        <section className="rounded-2xl border border-camel-200 bg-camel-50 p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg text-camel-900">
                Chỉnh theo ngày
              </h2>
              <p className="mt-0.5 text-xs text-camel-600">
                Nghỉ lễ, thêm ca, chặn giờ... — chỉ áp dụng cho đúng ngày đang
                chọn, không ảnh hưởng ngày khác.
              </p>
            </div>
            <label className="block text-sm font-semibold text-camel-900">
              Ngày
              <input
                type="date"
                value={dayDate}
                onChange={(event) =>
                  setDayDate(event.target.value || todayDateString())
                }
                className={`${selectClass} mt-2 block`}
              />
            </label>
          </div>

          {dayLoading ? (
            <div className="mt-4 space-y-3">
              <div className="h-10 animate-pulse rounded-xl bg-camel-100/70" />
              <div className="h-24 animate-pulse rounded-xl bg-camel-100/70" />
            </div>
          ) : !dayDetail || !dayDraft ? (
            <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {dayError || "Không tải được lịch ngày này."}
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-camel-900">
                  Đang chỉnh: {WEEKDAY_LONG[dayDetail.weekday]}, ngày{" "}
                  {formatDay(dayDate)}
                </p>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${dayDetail.hasOverride ? "bg-camel-800 text-camel-50" : "border border-camel-300 bg-camel-100 text-camel-600"}`}
                >
                  {dayDetail.hasOverride
                    ? "Đã chỉnh riêng"
                    : "Đang dùng lịch tuần"}
                </span>
                {dayDetail.effective.closed && (
                  <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
                    Đóng cửa
                  </span>
                )}
                <span className="text-xs text-camel-600">
                  {dayDetail.effective.closed
                    ? "Không nhận lịch"
                    : `${dayDetail.effective.slots.reduce((sum, slot) => sum + slot.remaining, 0)} chỗ trống (${dayDetail.effective.slotMinutes} phút/slot)`}
                </span>
              </div>

              {dayError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  {dayError}
                </p>
              )}
              {dayMessage && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                  {dayMessage}
                </p>
              )}

              <div className="flex flex-wrap items-end gap-3">
                <button
                  type="button"
                  onClick={() =>
                    editDayDraft((current) => ({
                      ...current,
                      isClosed: !current.isClosed,
                    }))
                  }
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition sm:h-10 sm:px-4 sm:text-sm ${
                    dayDraft.isClosed
                      ? "bg-red-600 text-white"
                      : "border border-camel-300 bg-camel-100 text-camel-700 hover:bg-camel-200"
                  }`}
                >
                  Đóng cửa ngày này
                </button>
                <label className="block text-xs font-semibold text-camel-900 sm:text-sm">
                  Bước slot ngày này
                  <select
                    value={String(dayDraft.slotMinutes)}
                    onChange={(event) =>
                      editDayDraft((current) => ({
                        ...current,
                        slotMinutes:
                          event.target.value === ""
                            ? ""
                            : Number(event.target.value),
                      }))
                    }
                    className={`${selectClass} mt-1 block w-full sm:w-52`}
                  >
                    <option value="">
                      Mặc định ({dayDetail.effective.slotMinutes} phút)
                    </option>
                    {SLOT_MINUTE_OPTIONS.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {minutes} phút
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {!dayDraft.isClosed && (
                <div>
                  <p className="text-sm font-semibold text-camel-900">
                    Ca làm việc ngày {formatDay(dayDate)}
                  </p>
                  <p className="mt-0.5 text-xs text-camel-600">
                    Bật &quot;Nghỉ&quot; với nhân viên không làm ngày này — họ
                    sẽ thành nghỉ riêng, không ảnh hưởng lịch tuần.
                  </p>
                  <div className="mt-2 space-y-2.5">
                    {activeStaff.length === 0 && (
                      <p className="text-sm text-camel-500">
                        Chưa có nhân viên nào đang làm.
                      </p>
                    )}
                    {activeStaff.map((member) => {
                      const staffShifts = dayDraft.shifts.filter(
                        (shift) => shift.staffId === member.id,
                      );
                      const working = staffShifts.length > 0;
                      return (
                        <div
                          key={member.id}
                          className="rounded-xl border border-camel-200 bg-camel-50 p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-camel-900">
                              {member.name}
                            </p>
                            <div
                              className="inline-flex items-center gap-1 rounded-full border border-camel-200 bg-camel-100 p-1"
                              role="group"
                              aria-label={`Lịch của ${member.name}`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (!working)
                                    setStaffWorking(member.id, true);
                                }}
                                aria-pressed={working}
                                className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition ${working ? "bg-camel-800 text-camel-50" : "text-camel-600 hover:text-camel-800"}`}
                              >
                                Làm
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (working)
                                    setStaffWorking(member.id, false);
                                }}
                                aria-pressed={!working}
                                className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition ${!working ? "bg-camel-800 text-camel-50" : "text-camel-600 hover:text-camel-800"}`}
                              >
                                Nghỉ
                              </button>
                            </div>
                          </div>
                          {working && (
                            <div className="mt-2">
                              {renderShiftRows(
                                staffShifts,
                                (updater) =>
                                  editDayDraft((current) => ({
                                    ...current,
                                    shifts: updater(current.shifts),
                                  })),
                                () => addShiftToStaff(member.id),
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {!dayDraft.isClosed && (
                <div>
                  <p className="text-sm font-semibold text-camel-900">
                    Chặn / mở từng slot
                  </p>
                  <p className="mt-0.5 text-xs text-camel-600">
                    Bấm vào slot để chặn riêng ngày này (VD: giờ nghỉ trưa).
                    Slot đã chặn luôn hiển thị ở đây — bấm lại để mở lại.
                  </p>
                  {(() => {
                    const chipTimes = [
                      ...new Set([
                        ...dayDetail.effective.slots.map((slot) => slot.time),
                        ...(dayDetail.daySchedule?.blockedTimes ?? []),
                        ...dayDraft.blockedTimes,
                      ]),
                    ].sort();
                    if (chipTimes.length === 0)
                      return (
                        <p className="mt-2 text-sm text-camel-500">
                          Ngày này chưa có ca làm nào.
                        </p>
                      );
                    return (
                      <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
                        {chipTimes.map((time) => {
                          const blocked = dayDraft.blockedTimes.includes(time);
                          const slot = dayDetail.effective.slots.find(
                            (item) => item.time === time,
                          );
                          return (
                            <button
                              key={time}
                              type="button"
                              onClick={() =>
                                editDayDraft((current) => ({
                                  ...current,
                                  blockedTimes: blocked
                                    ? current.blockedTimes.filter(
                                        (item) => item !== time,
                                      )
                                    : [...current.blockedTimes, time].sort(),
                                }))
                              }
                              className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition sm:min-h-9 sm:gap-1.5 sm:px-2.5 sm:text-sm ${
                                blocked
                                  ? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
                                  : slot && slot.remaining <= 0
                                    ? "border-camel-200 bg-camel-100 text-camel-400 line-through"
                                    : "border-camel-300 bg-camel-50 text-camel-800 hover:bg-camel-100"
                              }`}
                            >
                              {blocked && <X size={12} />}
                              <span>{time}</span>
                              <span className="text-[10px] font-normal opacity-80">
                                {blocked
                                  ? "chặn"
                                  : slot && slot.remaining <= 0
                                    ? "hết"
                                    : slot
                                      ? `còn ${slot.remaining}`
                                      : ""}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-camel-200 pt-3 sm:gap-3">
                <button
                  onClick={saveDay}
                  disabled={dayBusy}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-camel-800 px-4 text-xs font-semibold text-camel-50 transition hover:bg-camel-700 disabled:opacity-60 sm:h-10 sm:px-6 sm:text-sm"
                >
                  {dayBusy && <Loader2 size={13} className="animate-spin" />}
                  <span className="sm:hidden">Lưu ngày</span>
                  <span className="hidden sm:inline">
                    Lưu ngày {formatDay(dayDate)}
                  </span>
                </button>
                {dayDetail.hasOverride && (
                  <button
                    onClick={resetDay}
                    disabled={dayBusy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-camel-300 bg-camel-100 px-3.5 text-xs font-medium text-camel-800 transition hover:bg-camel-200 disabled:opacity-60 sm:h-10 sm:px-5 sm:text-sm"
                  >
                    <RotateCcw size={13} />
                    <span className="sm:hidden">Về mặc định</span>
                    <span className="hidden sm:inline">Về lịch tuần</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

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
