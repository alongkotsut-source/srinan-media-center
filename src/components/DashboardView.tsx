import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BellRing,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FilePlus2,
  Lock,
  Package,
  Printer,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import type {
  EquipmentItem,
  HeadUnit,
  NavTab,
  ServiceRequest,
  StudioRequest,
  TimeSlot,
  UserRole,
} from '../types';
import {
  buildImportantAlerts,
  computeDashboardMetrics,
  formatThaiDate,
  formatTimeRange,
  getEquipmentLoansByDate,
  getRecentRequestsForRole,
  getStatusLabel,
  getStudioSlots,
  isEquipmentOverdue,
  isRequestCompletedOrPast,
  isWeekendOrHoliday,
  normalizeEmailKey,
  parseThaiDateToIso,
  THAI_MONTHS_FULL,
  toDateKey,
} from '../utils/workflow';

interface DashboardViewProps {
  requests: ServiceRequest[];
  inventory: EquipmentItem[];
  role: UserRole;
  headUnit: HeadUnit;
  currentUserEmail: string;
  isAuthenticated: boolean;
  selectedAcademicYear: string;
  onNavigate: (tab: NavTab, prefillDate?: string) => void;
  onPrintRequest: (request: ServiceRequest) => void;
}

type CalendarMode = 'studio' | 'equipment';

const WEEKDAYS_TH = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const DISMISSED_ALERTS_KEY = 'srinan_dismissed_alerts_v1';

function loadDismissedMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(DISMISSED_ALERTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, string[]>;
  } catch {
    return {};
  }
}

export function DashboardView({
  requests,
  inventory,
  role,
  headUnit,
  currentUserEmail,
  isAuthenticated,
  selectedAcademicYear,
  onNavigate,
  onPrintRequest,
}: DashboardViewProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [jumpDateInput, setJumpDateInput] = useState(() => formatThaiDate(todayKey));
  const [jumpDateError, setJumpDateError] = useState(false);
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('studio');
  const [dismissedByAccount, setDismissedByAccount] = useState<Record<string, string[]>>(() =>
    loadDismissedMap()
  );

  useEffect(() => {
    setJumpDateInput(formatThaiDate(selectedDateKey));
    setJumpDateError(false);
  }, [selectedDateKey]);

  useEffect(() => {
    try {
      localStorage.setItem(DISMISSED_ALERTS_KEY, JSON.stringify(dismissedByAccount));
    } catch {
      // ignore storage quota errors
    }
  }, [dismissedByAccount]);

  const accountKey = useMemo(() => {
    const email = isAuthenticated ? currentUserEmail.trim().toLowerCase() : '';
    return email || `guest-${role}`;
  }, [isAuthenticated, currentUserEmail, role]);

  const metrics = useMemo(() => computeDashboardMetrics(requests, today), [requests, today]);

  const visibleInventory = useMemo(
    () => inventory.filter((item) => !item.isHidden),
    [inventory]
  );

  const inventoryStats = useMemo(() => {
    const totalUnits = visibleInventory.reduce((sum, item) => sum + item.totalQty, 0);
    const availableUnits = visibleInventory.reduce((sum, item) => sum + item.availableQty, 0);
    const utilizationPct =
      totalUnits > 0 ? Math.min(100, Math.round((metrics.borrowedItemUnits / totalUnits) * 100)) : 0;
    return { totalUnits, availableUnits, utilizationPct };
  }, [visibleInventory, metrics.borrowedItemUnits]);

  const allAccountAlerts = useMemo(
    () =>
      buildImportantAlerts(
        requests,
        role,
        today,
        isAuthenticated ? currentUserEmail : '',
        headUnit
      ),
    [requests, role, today, isAuthenticated, currentUserEmail, headUnit]
  );

  const dismissedIds = useMemo(
    () => new Set(dismissedByAccount[accountKey] ?? []),
    [dismissedByAccount, accountKey]
  );

  // Overdue alerts (dismissible === false) can NEVER be hidden
  const visibleAlerts = useMemo(
    () => allAccountAlerts.filter((a) => !a.dismissible || !dismissedIds.has(a.id)),
    [allAccountAlerts, dismissedIds]
  );

  const hiddenAlertCount = allAccountAlerts.length - visibleAlerts.length;

  const handleDismissAlert = (alertId: string) => {
    setDismissedByAccount((prev) => {
      const current = prev[accountKey] ?? [];
      if (current.includes(alertId)) return prev;
      return { ...prev, [accountKey]: [...current, alertId] };
    });
  };

  const handleDismissAllDismissible = () => {
    const dismissibleIds = visibleAlerts.filter((a) => a.dismissible).map((a) => a.id);
    if (dismissibleIds.length === 0) return;
    setDismissedByAccount((prev) => {
      const merged = Array.from(new Set([...(prev[accountKey] ?? []), ...dismissibleIds]));
      return { ...prev, [accountKey]: merged };
    });
  };

  const handleRestoreHiddenAlerts = () => {
    setDismissedByAccount((prev) => {
      const next = { ...prev };
      delete next[accountKey];
      return next;
    });
  };

  // Approved + pending studio bookings grouped by YYYY-MM-DD (supports multi-slot requests)
  const studioBookingsByDate = useMemo(() => {
    const map = new Map<string, Array<{ request: StudioRequest; slot: TimeSlot }>>();
    for (const req of requests) {
      if (req.type !== 'studio') continue;
      if (req.status === 'rejected') continue;
      for (const slot of getStudioSlots(req)) {
        const key = slot.startDateTime.slice(0, 10);
        const list = map.get(key) ?? [];
        list.push({ request: req, slot });
        map.set(key, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.slot.startDateTime.localeCompare(b.slot.startDateTime));
    }
    return map;
  }, [requests]);

  // Non-rejected equipment loans grouped across each YYYY-MM-DD from borrow to return
  const equipmentLoansByDate = useMemo(() => getEquipmentLoansByDate(requests), [requests]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{ dateKey: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push({ dateKey: null, dayNum: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(viewYear, viewMonth, day);
      cells.push({ dateKey: toDateKey(d), dayNum: day });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedDayStudioBookings = studioBookingsByDate.get(selectedDateKey) ?? [];
  const selectedDayEquipmentLoans = equipmentLoansByDate.get(selectedDateKey) ?? [];

  const ownRequestsCount = useMemo(() => {
    const cleanEmail = isAuthenticated ? normalizeEmailKey(currentUserEmail) : '';
    if (!cleanEmail) return 0;
    return requests.filter((req) => normalizeEmailKey(req.createdByEmail) === cleanEmail).length;
  }, [requests, isAuthenticated, currentUserEmail]);

  const recentRequests = useMemo(
    () =>
      getRecentRequestsForRole({
        requests,
        role,
        currentUserEmail: isAuthenticated ? currentUserEmail : '',
        limit: 5,
      }),
    [requests, role, isAuthenticated, currentUserEmail]
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDateKey(todayKey);
    setJumpDateError(false);
  };

  const handleJumpDateInputChange = (raw: string) => {
    setJumpDateInput(raw);
    const iso = parseThaiDateToIso(raw);
    if (iso) {
      const [yStr, mStr] = iso.split('-');
      setViewYear(Number.parseInt(yStr, 10));
      setViewMonth(Number.parseInt(mStr, 10) - 1);
      setSelectedDateKey(iso);
      setJumpDateError(false);
    } else {
      setJumpDateError(raw.trim().length > 0);
    }
  };

  const yearLabel =
    selectedAcademicYear === 'all' ? 'ทุกปีการศึกษา' : `ปีการศึกษา ${selectedAcademicYear}`;
  const selectedDayInfo = isWeekendOrHoliday(selectedDateKey);
  const hasDismissibleVisible = visibleAlerts.some((a) => a.dismissible);

  return (
    <div className="space-y-6">
      {/* Account-Scoped Persistent Critical Status Alert Bar */}
      {visibleAlerts.length > 0 ? (
        <section
          aria-label="แถบแจ้งเตือนสถานะสำคัญ"
          data-testid="dashboard-alert-banner"
          className="bg-white border border-slate-200/70 rounded-2xl overflow-hidden shadow-sm animate-view-enter"
        >
          <div className="px-5 py-3 bg-[#1E1E2D] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
              <BellRing className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                แจ้งเตือนสถานะสำคัญที่เกี่ยวข้องกับบัญชีของคุณ ({visibleAlerts.length} รายการ)
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              {hiddenAlertCount > 0 && (
                <button
                  type="button"
                  onClick={handleRestoreHiddenAlerts}
                  className="text-sky-200 hover:text-white inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>แสดงที่ซ่อน ({hiddenAlertCount})</span>
                </button>
              )}
              {hasDismissibleVisible && (
                <button
                  type="button"
                  onClick={handleDismissAllDismissible}
                  className="text-blue-200 hover:text-white inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>ซ่อนแจ้งเตือนทั่วไป</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className="font-medium text-sky-200 hover:text-white underline-offset-2 hover:underline whitespace-nowrap cursor-pointer"
              >
                ตรวจสอบทั้งหมด
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {visibleAlerts.map((alert) => {
              const styleMap = {
                danger: {
                  bg: 'bg-red-50/75',
                  icon: <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />,
                  title: 'text-red-800',
                },
                warning: {
                  bg: 'bg-amber-50/70',
                  icon: <XCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />,
                  title: 'text-amber-900',
                },
                success: {
                  bg: 'bg-emerald-50/60',
                  icon: <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />,
                  title: 'text-emerald-900',
                },
                info: {
                  bg: 'bg-sky-50/60',
                  icon: <Clock className="w-4 h-4 text-[#1D63B8] shrink-0 mt-0.5" />,
                  title: 'text-[#0F294A]',
                },
              }[alert.severity];

              return (
                <div
                  key={alert.id}
                  data-testid={`alert-item-${alert.id}`}
                  className={`px-4 sm:px-5 py-2.5 flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm ${styleMap.bg}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {styleMap.icon}
                    <div className="min-w-0">
                      <span className={`font-semibold ${styleMap.title}`}>{alert.title}</span>
                      <span className="text-slate-600 ml-2 break-words">{alert.detail}</span>
                    </div>
                  </div>

                  {alert.dismissible ? (
                    <button
                      type="button"
                      onClick={() => handleDismissAlert(alert.id)}
                      aria-label={`ซ่อนการแจ้งเตือน ${alert.title}`}
                      className="px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-white/80 rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>ซ่อน</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-red-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                      <Lock className="w-3 h-3" />
                      <span>เร่งด่วน (ไม่สามารถซ่อนได้)</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : hiddenAlertCount > 0 ? (
        <div className="flex items-center justify-between px-4 py-2 bg-slate-100/80 border border-slate-200 rounded-lg text-xs text-slate-600">
          <span>ซ่อนการแจ้งเตือนของบัญชีคุณไว้ {hiddenAlertCount} รายการ</span>
          <button
            type="button"
            onClick={handleRestoreHiddenAlerts}
            className="font-semibold text-[#1D63B8] hover:text-[#0F294A] inline-flex items-center gap-1 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>แสดงการแจ้งเตือนอีกครั้ง</span>
          </button>
        </div>
      ) : null}

      {/* Page Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#009EF7] tabular-nums">
            ภาพรวมระบบ · {yearLabel} · ข้อมูล ณ วันที่ {formatThaiDate(todayKey)}
          </div>
          <h1 className="font-display text-2xl font-bold text-[#131540] tracking-tight mt-0.5">
            แดชบอร์ดและปฏิทินคิวห้องสตูดิโอ / อุปกรณ์
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            ภาพรวมสถานะคำร้อง อุปกรณ์ที่กำลังถูกยืม และตารางเวลาใช้งานแบบเรียลไทม์
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('form-01')}
            className="px-4 py-2.5 bg-[#009EF7] hover:bg-[#0089D6] text-white text-sm font-semibold rounded-xl flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-sky-500/20 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
          >
            <FilePlus2 className="w-4 h-4 text-white" />
            <span>ขอยืมอุปกรณ์ (ศน.ศส.01)</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('form-02', selectedDateKey)}
            className="px-4 py-2.5 bg-[#1D63B8] hover:bg-[#15519B] text-white text-sm font-semibold rounded-xl flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-blue-900/15 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
          >
            <Video className="w-4 h-4 text-sky-200" />
            <span>ขอใช้ห้องสตูดิโอ (ศน.ศส.02)</span>
          </button>
        </div>
      </div>

      {/* Bento Grid KPI Row — Featuring #131540 Hero KPI Card + Crisp White Bento Cards */}
      <section
        aria-label="สรุปสถานะภาพรวม"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
      >
        {/* Featured Hero KPI Card (#131540 Dark Navy + Pink/Sky Progress Bar) */}
        <motion.div
          data-testid="hero-kpi-card"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0, ease: 'easeOut' }}
          className="relative overflow-hidden bg-[#131540] text-white rounded-2xl shadow-sm p-6 flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-[#009EF7]/20 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 -left-10 w-32 h-32 rounded-full bg-[#F1416C]/20 blur-2xl"
          />

          <div className="relative flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-white/80">อุปกรณ์ที่กำลังถูกยืม</div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="font-display text-3xl font-bold text-white tabular-nums tracking-tight">
                  {metrics.borrowedItemUnits}
                </span>
                <span className="text-xs font-medium text-slate-300 tabular-nums">
                  / {inventoryStats.totalUnits} ชิ้น
                </span>
              </div>
              <div className="text-xs text-slate-300/90 mt-1 tabular-nums">
                จาก {metrics.borrowedRequestCount} ใบยืมที่ใช้งานอยู่
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-white/10 text-[#36B5FF] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
          </div>

          <div className="relative space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">อัตราใช้งานคลังอุปกรณ์</span>
              <span className="font-semibold text-white tabular-nums">
                {inventoryStats.utilizationPct}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                data-testid="hero-kpi-progress"
                className="h-full rounded-full bg-gradient-to-r from-[#F1416C] to-[#009EF7] transition-all duration-500"
                style={{
                  width: `${Math.max(
                    inventoryStats.utilizationPct,
                    metrics.borrowedItemUnits > 0 ? 18 : 0
                  )}%`,
                }}
              />
            </div>
          </div>
        </motion.div>

        {/* White Bento KPI Card 2: Pending Requests */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.05, ease: 'easeOut' }}
          className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-500">คำร้องรอดำเนินการ</div>
              <div className="font-display text-3xl font-bold text-[#131540] tabular-nums mt-2">
                {metrics.pendingCount}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span>รอตรวจสอบ / รออนุมัติ / รอรับคืน</span>
            <span className="font-semibold text-amber-600 shrink-0">รอดำเนินการ</span>
          </div>
        </motion.div>

        {/* White Bento KPI Card 3: Overdue Equipment */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.1, ease: 'easeOut' }}
          className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-500">รายการเกินกำหนดคืน</div>
              <div
                className={`font-display text-3xl font-bold tabular-nums mt-2 ${
                  metrics.overdueCount > 0 ? 'text-[#F1416C]' : 'text-emerald-600'
                }`}
              >
                {metrics.overdueCount}
              </div>
            </div>
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                metrics.overdueCount > 0
                  ? 'bg-rose-50 text-[#F1416C]'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 text-xs flex items-center justify-between gap-2">
            <span className="text-slate-500">
              {metrics.overdueCount > 0 ? 'ควรติดตามแจ้งส่งคืนโดยด่วน' : 'ไม่มีรายการเกินกำหนดคืน'}
            </span>
            <span
              className={`font-semibold shrink-0 ${
                metrics.overdueCount > 0 ? 'text-[#F1416C]' : 'text-emerald-600'
              }`}
            >
              {metrics.overdueCount > 0 ? 'เร่งด่วน' : 'ปกติ'}
            </span>
          </div>
        </motion.div>

        {/* White Bento KPI Card 4: Today Studio Queue */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.15, ease: 'easeOut' }}
          className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-500">คิวห้องสตูดิโอวันนี้</div>
              <div className="font-display text-3xl font-bold text-[#131540] tabular-nums mt-2">
                {metrics.todayStudioCount}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#F1FAFF] text-[#009EF7] flex items-center justify-center shrink-0">
              <CalendarIcon className="w-5 h-5" />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between gap-2 tabular-nums">
            <span>รายการที่อนุมัติแล้ว</span>
            <span className="font-semibold text-[#009EF7] shrink-0">{formatThaiDate(todayKey)}</span>
          </div>
        </motion.div>
      </section>

      {/* Bento Row 2: Interactive Calendar (Studio / Equipment Mode Switch) & Selected Day Schedule */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        <div className="lg:col-span-8 bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-5 bg-white border-b border-slate-100 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#131540]">
                  {calendarMode === 'studio'
                    ? 'ปฏิทินตารางการจองห้องสตูดิโอ'
                    : 'ปฏิทินตารางการยืม-คืนอุปกรณ์สื่อฯ'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {calendarMode === 'studio'
                    ? 'คลิกเลือกวันที่เพื่อตรวจสอบช่วงเวลาว่างก่อนส่งคำร้องขอใช้ห้อง (ศน.ศส.02)'
                    : 'คลิกเลือกวันที่เพื่อตรวจสอบรายการยืมอุปกรณ์ที่ใช้งานหรือกำหนดคืนในวันนั้น (ศน.ศส.01)'}
                </p>
              </div>

              {/* Studio / Equipment Mode Switcher */}
              <div
                role="tablist"
                aria-label="สลับโหมดปฏิทินห้องสตูดิโอและอุปกรณ์"
                className="inline-flex p-1 bg-[#F5F8FA] border border-slate-200/70 rounded-xl self-start sm:self-auto shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={calendarMode === 'studio'}
                  onClick={() => setCalendarMode('studio')}
                  className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                    calendarMode === 'studio'
                      ? 'text-white'
                      : 'text-slate-600 hover:text-[#131540]'
                  }`}
                >
                  {calendarMode === 'studio' && (
                    <motion.span
                      layoutId="dashboardCalendarMode"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-[#131540] shadow-xs"
                    />
                  )}
                  <Video className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">ห้องสตูดิโอ</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={calendarMode === 'equipment'}
                  onClick={() => setCalendarMode('equipment')}
                  className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                    calendarMode === 'equipment'
                      ? 'text-white'
                      : 'text-slate-600 hover:text-[#131540]'
                  }`}
                >
                  {calendarMode === 'equipment' && (
                    <motion.span
                      layoutId="dashboardCalendarMode"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-[#009EF7] shadow-xs"
                    />
                  )}
                  <Package className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">อุปกรณ์สื่อฯ</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="dashboard-jump-date" className="text-xs text-slate-500 shrink-0">
                  ไปที่วันที่:
                </label>
                <input
                  id="dashboard-jump-date"
                  type="text"
                  inputMode="numeric"
                  value={jumpDateInput}
                  onChange={(e) => handleJumpDateInputChange(e.target.value)}
                  onBlur={() => {
                    if (jumpDateError) {
                      setJumpDateInput(formatThaiDate(selectedDateKey));
                      setJumpDateError(false);
                    }
                  }}
                  placeholder="วว/ดด/ปปปป"
                  aria-label="พิมพ์วันเดือนปีเพื่อไปยังวันที่ในปฏิทิน (วว/ดด/ปปปป)"
                  className={`w-[116px] px-2.5 py-1.5 text-xs border rounded-lg tabular-nums focus:outline-none focus:ring-2 ${
                    jumpDateError
                      ? 'border-red-400 focus:ring-red-400 bg-red-50/40'
                      : 'border-slate-200 focus:ring-[#1D63B8] bg-white'
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F294A] bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                >
                  วันนี้
                </button>
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="เดือนก่อนหน้า"
                  className="p-1.5 text-slate-700 hover:text-[#0F294A] hover:bg-white rounded-md cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-display text-sm font-semibold text-[#0F294A] min-w-[138px] text-center tabular-nums">
                  {THAI_MONTHS_FULL[viewMonth]} {viewYear + 543}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="เดือนถัดไป"
                  className="p-1.5 text-slate-700 hover:text-[#0F294A] hover:bg-white rounded-md cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={calendarMode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="p-5 sm:p-6"
            >
            <div className="grid grid-cols-7 border-t border-l border-slate-200 rounded-lg overflow-hidden">
              {WEEKDAYS_TH.map((dayName, idx) => {
                const isWeekendCol = idx === 0 || idx === 6;
                return (
                  <div
                    key={dayName}
                    className={`border-r border-b border-slate-200 py-2 text-center text-xs font-semibold ${
                      isWeekendCol ? 'bg-rose-50/70 text-rose-700' : 'bg-slate-50 text-slate-600'
                    }`}
                  >
                    {dayName}
                  </div>
                );
              })}

              {calendarCells.map((cell, idx) => {
                if (!cell.dateKey || !cell.dayNum) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[78px] sm:min-h-[88px] bg-slate-50/40 border-r border-b border-slate-200"
                    />
                  );
                }

                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedDateKey;
                const dayMeta = isWeekendOrHoliday(cell.dateKey);

                const cellBg = isSelected
                  ? 'bg-sky-50 ring-2 ring-inset ring-[#1D63B8]'
                  : dayMeta.holidayName
                  ? 'bg-amber-50/70 hover:bg-amber-50'
                  : dayMeta.isWeekend
                  ? 'bg-rose-50/45 hover:bg-rose-50/80'
                  : 'bg-white hover:bg-slate-50';

                if (calendarMode === 'studio') {
                  const dayBookings = studioBookingsByDate.get(cell.dateKey) ?? [];
                  const approvedBookings = dayBookings.filter(
                    (b) => b.request.status === 'approved'
                  );
                  const pendingBookings = dayBookings.filter(
                    (b) => b.request.status !== 'approved'
                  );

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedDateKey(cell.dateKey!)}
                      aria-label={`วันที่ ${cell.dayNum} ${THAI_MONTHS_FULL[viewMonth]} ${viewYear + 543}${
                        dayMeta.holidayName ? ` ${dayMeta.holidayName}` : ''
                      } มีการจองห้องสตูดิโอ ${dayBookings.length} รายการ`}
                      className={`min-h-[78px] sm:min-h-[88px] p-1.5 sm:p-2 border-r border-b border-slate-200 text-left flex flex-col justify-between cursor-pointer ${cellBg}`}
                    >
                      <div className="flex items-center justify-between w-full gap-1">
                        <span
                          className={`text-xs font-semibold tabular-nums w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                            isToday
                              ? 'bg-[#0F294A] text-white'
                              : isSelected
                              ? 'text-[#1D63B8]'
                              : dayMeta.holidayName
                              ? 'text-amber-900'
                              : dayMeta.isWeekend
                              ? 'text-rose-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {approvedBookings.length > 0 && (
                          <span className="hidden sm:inline text-[11px] font-medium text-[#1D63B8] tabular-nums">
                            {approvedBookings.length} คิว
                          </span>
                        )}
                      </div>

                      {dayMeta.holidayName && (
                        <div
                          title={dayMeta.holidayName}
                          className="text-[10px] leading-tight font-medium text-amber-800 truncate w-full mt-0.5"
                        >
                          {dayMeta.holidayName}
                        </div>
                      )}

                      <div className="space-y-1 mt-1 w-full">
                        {approvedBookings.length > 0 && (
                          <div className="sm:hidden text-[10px] font-semibold px-1 py-0.5 rounded bg-[#0F294A] text-white text-center tabular-nums">
                            {approvedBookings.length} คิว
                          </div>
                        )}
                        {approvedBookings.length === 0 && pendingBookings.length > 0 && (
                          <div className="sm:hidden text-[10px] font-medium px-1 py-0.5 rounded bg-amber-100 text-amber-900 text-center tabular-nums">
                            รอ {pendingBookings.length}
                          </div>
                        )}
                        <div className="hidden sm:block space-y-1">
                          {approvedBookings.slice(0, 2).map((b, i) => {
                            const past = isRequestCompletedOrPast(b.request, today);
                            return (
                              <div
                                key={`${b.request.id}-${i}`}
                                className={`text-[11px] leading-tight px-1.5 py-0.5 rounded truncate tabular-nums ${
                                  past
                                    ? 'bg-slate-200/80 text-slate-500'
                                    : 'bg-[#0F294A] text-white'
                                }`}
                              >
                                {b.slot.startDateTime.slice(11, 16)} {b.request.activityName}
                              </div>
                            );
                          })}
                          {approvedBookings.length === 0 &&
                            pendingBookings.slice(0, 1).map((b, i) => (
                              <div
                                key={`${b.request.id}-${i}`}
                                className="text-[11px] leading-tight px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 truncate tabular-nums"
                              >
                                รออนุมัติ {b.slot.startDateTime.slice(11, 16)}
                              </div>
                            ))}
                          {approvedBookings.length > 2 && (
                            <div className="text-[10px] text-slate-500 pl-1">
                              +{approvedBookings.length - 2} รายการ
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                }

                // Equipment mode cell
                const dayLoans = equipmentLoansByDate.get(cell.dateKey) ?? [];
                const activeLoans = dayLoans.filter(
                  (r) =>
                    r.status === 'borrowed' ||
                    r.status === 'return_pending_staff' ||
                    r.status === 'return_pending_head'
                );
                const pendingLoans = dayLoans.filter(
                  (r) => r.status === 'pending_staff' || r.status === 'pending_head'
                );
                const returnedLoans = dayLoans.filter((r) => r.status === 'returned');

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey!)}
                    aria-label={`วันที่ ${cell.dayNum} ${THAI_MONTHS_FULL[viewMonth]} ${viewYear + 543}${
                      dayMeta.holidayName ? ` ${dayMeta.holidayName}` : ''
                    } มีรายการยืมอุปกรณ์ ${dayLoans.length} รายการ`}
                    className={`min-h-[78px] sm:min-h-[88px] p-1.5 sm:p-2 border-r border-b border-slate-200 text-left flex flex-col justify-between cursor-pointer ${cellBg}`}
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span
                        className={`text-xs font-semibold tabular-nums w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                          isToday
                            ? 'bg-[#1D63B8] text-white'
                            : isSelected
                            ? 'text-[#1D63B8]'
                            : dayMeta.holidayName
                            ? 'text-amber-900'
                            : dayMeta.isWeekend
                            ? 'text-rose-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {dayLoans.length > 0 && (
                        <span className="hidden sm:inline text-[11px] font-medium text-[#1D63B8] tabular-nums">
                          {dayLoans.length} ใบยืม
                        </span>
                      )}
                    </div>

                    {dayMeta.holidayName && (
                      <div
                        title={dayMeta.holidayName}
                        className="text-[10px] leading-tight font-medium text-amber-800 truncate w-full mt-0.5"
                      >
                        {dayMeta.holidayName}
                      </div>
                    )}

                    <div className="space-y-1 mt-1 w-full">
                      {dayLoans.length > 0 && (
                        <div className="sm:hidden text-[10px] font-semibold px-1 py-0.5 rounded bg-[#1D63B8] text-white text-center tabular-nums">
                          {dayLoans.length} ใบ
                        </div>
                      )}
                      <div className="hidden sm:block space-y-1">
                        {activeLoans.slice(0, 2).map((loan) => {
                          const overdue = isEquipmentOverdue(loan, today);
                          return (
                            <div
                              key={loan.id}
                              className={`text-[11px] leading-tight px-1.5 py-0.5 rounded truncate ${
                                overdue ? 'bg-red-600 text-white' : 'bg-[#1D63B8] text-white'
                              }`}
                            >
                              {loan.requester.fullName}
                            </div>
                          );
                        })}
                        {activeLoans.length === 0 &&
                          pendingLoans.slice(0, 1).map((loan) => (
                            <div
                              key={loan.id}
                              className="text-[11px] leading-tight px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 truncate"
                            >
                              รออนุมัติ: {loan.requester.fullName}
                            </div>
                          ))}
                        {activeLoans.length === 0 &&
                          pendingLoans.length === 0 &&
                          returnedLoans.slice(0, 1).map((loan) => (
                            <div
                              key={loan.id}
                              className="text-[11px] leading-tight px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-500 truncate"
                            >
                              คืนแล้ว: {loan.requester.fullName}
                            </div>
                          ))}
                        {activeLoans.length > 2 && (
                          <div className="text-[10px] text-slate-500 pl-1">
                            +{activeLoans.length - 2} รายการ
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 text-xs text-slate-600">
              {calendarMode === 'studio' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-[#0F294A] inline-block" />
                    อนุมัติแล้ว
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-amber-200 inline-block" />
                    รอตรวจสอบ/อนุมัติ
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-slate-200 inline-block" />
                    ผ่านไปแล้ว
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-[#1D63B8] inline-block" />
                    กำลังยืมใช้งาน
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-red-600 inline-block" />
                    เกินกำหนดคืน
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-amber-200 inline-block" />
                    รออนุมัติ
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-slate-200 inline-block" />
                    คืนแล้ว
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-rose-100 border border-rose-200 inline-block" />
                วันเสาร์-อาทิตย์
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-amber-100 border border-amber-300 inline-block" />
                วันหยุดนักขัตฤกษ์ (ไทย)
              </span>
            </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Selected Date Schedule Panel (Studio or Equipment) */}
        <aside className="lg:col-span-4 bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-5 bg-white border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-slate-500">
                {calendarMode === 'studio'
                  ? 'ตารางห้องสตูดิโอประจำวันที่'
                  : 'รายการยืมอุปกรณ์ประจำวันที่'}
              </div>
              <h3 className="font-display text-base font-semibold text-[#131540] mt-0.5 tabular-nums">
                {formatThaiDate(selectedDateKey)}
              </h3>
              {(selectedDayInfo.holidayName || selectedDayInfo.isWeekend) && (
                <div className="text-xs font-medium text-amber-700 mt-0.5">
                  {selectedDayInfo.holidayName
                    ? `วันหยุดนักขัตฤกษ์: ${selectedDayInfo.holidayName}`
                    : 'วันหยุดสุดสัปดาห์ (เสาร์-อาทิตย์)'}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                calendarMode === 'studio'
                  ? onNavigate('form-02', selectedDateKey)
                  : onNavigate('form-01')
              }
              className={`px-3.5 py-1.5 text-xs font-semibold text-white rounded-xl whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] ${
                calendarMode === 'studio'
                  ? 'bg-[#1D63B8] hover:bg-[#15519B]'
                  : 'bg-[#009EF7] hover:bg-[#0089D6]'
              }`}
            >
              {calendarMode === 'studio' ? 'จองวันนี้' : 'ขอยืมอุปกรณ์'}
            </button>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${calendarMode}-${selectedDateKey}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="p-5 space-y-3"
            >
            {calendarMode === 'studio' ? (
              selectedDayStudioBookings.length === 0 ? (
                <div className="py-8 text-center">
                  <Video className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-700">ห้องสตูดิโอว่างตลอดทั้งวัน</p>
                  <p className="text-xs text-slate-500 mt-1">
                    ยังไม่มีรายการจองที่อนุมัติหรือรอดำเนินการในวันที่เลือก
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('form-02', selectedDateKey)}
                    className="mt-4 px-3.5 py-2 text-xs font-medium text-[#0F294A] border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    ส่งคำร้องขอใช้ห้องสตูดิโอ
                  </button>
                </div>
              ) : (
                selectedDayStudioBookings.map(({ request: booking, slot }, idx) => {
                  const past = isRequestCompletedOrPast(booking, today);
                  return (
                    <div
                      key={`${booking.id}-${idx}`}
                      className={`p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2 transition-opacity ${
                        past ? 'opacity-60 hover:opacity-95' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#0F294A] tabular-nums">
                          {formatTimeRange(slot.startDateTime, slot.endDateTime)}
                        </span>
                        <span
                          className={`font-medium ${
                            past
                              ? 'text-slate-500'
                              : booking.status === 'approved'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {past ? 'เสร็จสิ้นแล้ว' : getStatusLabel(booking.status)}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 leading-snug">
                        {booking.activityName}
                      </div>
                      {booking.studioName && (
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded bg-sky-50 text-[#1D63B8] border border-sky-200 text-[11px] font-medium">
                            {booking.studioName}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-200/80">
                        <span className="truncate">{booking.requester.fullName}</span>
                        <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {booking.attendeeCount} คน
                        </span>
                      </div>
                    </div>
                  );
                })
              )
            ) : selectedDayEquipmentLoans.length === 0 ? (
              <div className="py-8 text-center">
                <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700">
                  ไม่มีรายการยืมอุปกรณ์ในช่วงวันนี้
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  อุปกรณ์สื่อเทคโนโลยีพร้อมให้บริการยืมตามปกติ
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('form-01')}
                  className="mt-4 px-3.5 py-2 text-xs font-medium text-[#0F294A] border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  ส่งคำร้องขอยืมอุปกรณ์
                </button>
              </div>
            ) : (
              selectedDayEquipmentLoans.map((loan) => {
                const overdue = isEquipmentOverdue(loan, today);
                const past = isRequestCompletedOrPast(loan, today);
                const totalUnits = loan.items.reduce((sum, item) => sum + item.quantity, 0);
                return (
                  <div
                    key={loan.id}
                    className={`p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2 transition-opacity ${
                      past ? 'opacity-60 hover:opacity-95' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0F294A] tabular-nums">
                        {loan.docNumber}
                      </span>
                      <span
                        className={`font-semibold ${
                          overdue
                            ? 'text-red-600'
                            : past
                            ? 'text-slate-500'
                            : loan.status === 'borrowed'
                            ? 'text-[#1D63B8]'
                            : 'text-amber-700'
                        }`}
                      >
                        {overdue ? 'เกินกำหนดคืน' : getStatusLabel(loan.status)}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 leading-snug">
                      {loan.purpose}
                    </div>
                    <div className="text-xs text-slate-600 tabular-nums">
                      ยืม {formatThaiDate(loan.borrowDateTime)} – คืน{' '}
                      {formatThaiDate(loan.returnDateTime)}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-200/80">
                      <span className="truncate">{loan.requester.fullName}</span>
                      <span className="shrink-0 tabular-nums font-medium text-[#0F294A]">
                        {loan.items.length} รายการ ({totalUnits} ชิ้น)
                      </span>
                    </div>
                  </div>
                );
              })
            )}
            </motion.div>
          </AnimatePresence>
        </aside>
      </motion.section>

      {/* Bento Row 3: Recent 5 Requests Activity Table */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden"
      >
        <div className="px-6 py-5 bg-white border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#131540]">
              รายการคำร้องล่าสุด 5 ลำดับ
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {role === 'user'
                ? selectedAcademicYear === 'all'
                  ? 'แสดงความเคลื่อนไหวคำร้องของคุณล่าสุด 5 รายการจากทุกปีการศึกษา (รายการที่เสร็จสิ้นหรือผ่านไปแล้วจะแสดงสีจางลง)'
                  : `แสดงความเคลื่อนไหวคำร้องของคุณล่าสุด 5 รายการ ประจำปีการศึกษา ${selectedAcademicYear} (รายการที่เสร็จสิ้นหรือผ่านไปแล้วจะแสดงสีจางลง)`
                : selectedAcademicYear === 'all'
                ? 'แสดงความเคลื่อนไหวล่าสุด 5 รายการจากทุกปีการศึกษา (รายการที่เสร็จสิ้นหรือผ่านไปแล้วจะแสดงสีจางลง)'
                : `แสดงความเคลื่อนไหวล่าสุด 5 รายการ ประจำปีการศึกษา ${selectedAcademicYear} (รายการที่เสร็จสิ้นหรือผ่านไปแล้วจะแสดงสีจางลง)`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="text-xs font-semibold text-[#009EF7] hover:text-[#131540] whitespace-nowrap cursor-pointer"
          >
            {role === 'user'
              ? `ดูคำร้องของฉันทั้งหมด (${ownRequestsCount})`
              : `ดูคำร้องทั้งหมด (${requests.length})`}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F9FAFB] text-slate-500 text-xs border-b border-slate-100">
              <tr>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">เลขที่เอกสาร</th>
                <th className="py-3 px-4 font-semibold">ประเภทและรายละเอียด</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">ผู้ขอใช้</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">วัน-เวลาใช้งาน</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">สถานะ</th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">เอกสาร</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {recentRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-sm text-slate-500">
                    {role === 'user'
                      ? 'คุณยังไม่มีรายการคำร้องในปีการศึกษาที่เลือก'
                      : 'ยังไม่มีรายการคำร้องในปีการศึกษาที่เลือก'}
                  </td>
                </tr>
              ) : (
                recentRequests.map((req) => {
                  const overdue = req.type === 'equipment' && isEquipmentOverdue(req, today);
                  const completedOrPast = isRequestCompletedOrPast(req, today);
                  return (
                    <tr
                      key={req.id}
                      data-completed-past={completedOrPast ? 'true' : 'false'}
                      className={`transition-all ${
                        completedOrPast
                          ? 'bg-slate-50/75 opacity-60 hover:opacity-95'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div
                          className={`font-semibold tabular-nums ${
                            completedOrPast ? 'text-slate-500' : 'text-[#0F294A]'
                          }`}
                        >
                          {req.docNumber}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          ปีการศึกษา {req.academicYear}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div
                          className={`font-medium truncate ${
                            completedOrPast ? 'text-slate-600' : 'text-slate-900'
                          }`}
                        >
                          {req.type === 'equipment' ? req.purpose : req.activityName}
                        </div>
                        <div
                          className={`text-xs font-medium ${
                            completedOrPast
                              ? 'text-slate-400'
                              : req.type === 'equipment'
                              ? 'text-[#0F294A]/80'
                              : 'text-[#1D63B8]'
                          }`}
                        >
                          {req.type === 'equipment'
                            ? `ยืมอุปกรณ์ ศน.ศส.01 · ${req.items.length} รายการ`
                            : `จอง${req.studioName || 'ห้องสตูดิโอ'} ศน.ศส.02 · ${req.attendeeCount} คน`}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className={completedOrPast ? 'text-slate-600' : 'text-slate-900'}>
                          {req.requester.fullName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {req.requester.type === 'teacher'
                            ? req.requester.department || 'ครู/บุคลากร'
                            : `นักเรียนชั้น ${req.requester.grade || '-'}`}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {req.type === 'equipment'
                          ? `${formatThaiDate(req.borrowDateTime)} – ${formatThaiDate(req.returnDateTime)}`
                          : `${formatThaiDate(req.startDateTime)} (${formatTimeRange(
                              req.startDateTime,
                              req.endDateTime
                            )})`}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            completedOrPast
                              ? 'text-slate-500'
                              : overdue
                              ? 'text-red-600'
                              : req.status === 'approved'
                              ? 'text-emerald-700'
                              : req.status === 'borrowed'
                              ? 'text-[#1D63B8]'
                              : 'text-amber-700'
                          }`}
                        >
                          {overdue
                            ? 'เกินกำหนดคืน'
                            : completedOrPast && req.status === 'approved'
                            ? 'เสร็จสิ้นแล้ว'
                            : getStatusLabel(req.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onPrintRequest(req)}
                          aria-label={`พิมพ์เอกสาร ${req.docNumber}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-[#0F294A] border border-slate-200 hover:border-slate-300 rounded-md bg-white cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97]"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </motion.section>
    </div>
  );
}
