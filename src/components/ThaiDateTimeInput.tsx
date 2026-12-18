import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import {
  formatThaiDate,
  isWeekendOrHoliday,
  parseThaiDateToIso,
  parseTypedTime24h,
  toDateKey,
} from '../utils/workflow';

interface ThaiDateTimeInputProps {
  id: string;
  label: string;
  value: string; // YYYY-MM-DDTHH:mm
  onChange: (nextIsoDateTime: string) => void;
  required?: boolean;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const BASE_MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
const QUICK_TIMES = ['08:30', '10:00', '13:00', '15:00', '16:30'];

const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const WEEKDAYS_TH = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

function parseIsoDateYMD(isoDate: string): { year: number; month: number; day: number } | null {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return {
    year: Number.parseInt(m[1], 10),
    month: Number.parseInt(m[2], 10) - 1, // 0-indexed
    day: Number.parseInt(m[3], 10),
  };
}

export function ThaiDateTimeInput({
  id,
  label,
  value,
  onChange,
  required = false,
}: ThaiDateTimeInputProps) {
  const datePart = value.slice(0, 10);
  const timePart = value.slice(11, 16) || '08:30';
  const [rawHour = '08', rawMinute = '00'] = timePart.split(':');
  const hourVal = HOURS.includes(rawHour) ? rawHour : '08';
  const minuteVal = /^\d{2}$/.test(rawMinute) ? rawMinute : '00';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerWrapRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  const [thaiDateText, setThaiDateText] = useState(() =>
    datePart ? formatThaiDate(datePart) : ''
  );
  const [dateInvalid, setDateInvalid] = useState(false);

  const [typedTimeText, setTypedTimeText] = useState(`${hourVal}:${minuteVal}`);
  const [timeInvalid, setTimeInvalid] = useState(false);

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const initialParts = parseIsoDateYMD(datePart);
  const [viewYear, setViewYear] = useState(() => initialParts?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => initialParts?.month ?? today.getMonth());

  // Sync external value changes into inputs & calendar month
  useEffect(() => {
    if (datePart) {
      setThaiDateText(formatThaiDate(datePart));
      setDateInvalid(false);
      const parsed = parseIsoDateYMD(datePart);
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      }
    }
  }, [datePart]);

  useEffect(() => {
    setTypedTimeText(`${hourVal}:${minuteVal}`);
    setTimeInvalid(false);
  }, [hourVal, minuteVal]);

  // Compute viewport-safe fixed coordinates for the portaled calendar popup
  const updatePopoverPosition = useCallback(() => {
    const anchor = triggerWrapRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 6;

    const measuredWidth = popoverRef.current?.offsetWidth || Math.min(336, vw - margin * 2);
    const measuredHeight = popoverRef.current?.offsetHeight || 410;

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;

    let top: number;
    let maxHeight: number;

    if (spaceBelow >= measuredHeight || spaceBelow >= spaceAbove) {
      top = Math.min(rect.bottom + gap, vh - Math.min(measuredHeight, vh - margin * 2) - margin);
      top = Math.max(margin, top);
      maxHeight = Math.max(240, vh - top - margin);
    } else {
      const desiredTop = rect.top - measuredHeight - gap;
      top = Math.max(margin, desiredTop);
      maxHeight = Math.max(240, rect.top - gap - margin);
    }

    const left = Math.max(margin, Math.min(rect.left, vw - measuredWidth - margin));

    setPopoverCoords({ top, left, maxHeight });
  }, []);

  useLayoutEffect(() => {
    if (!calendarOpen) {
      return;
    }
    updatePopoverPosition();
    // Re-measure right after portal paints so actual height is exact
    const rafId = window.requestAnimationFrame(() => updatePopoverPosition());
    window.addEventListener('resize', updatePopoverPosition);
    window.addEventListener('scroll', updatePopoverPosition, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
    };
  }, [calendarOpen, updatePopoverPosition, viewYear, viewMonth]);

  // Close popover on outside click (checking both trigger container AND portaled popover) or Escape key
  useEffect(() => {
    if (!calendarOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inTrigger = containerRef.current?.contains(target) ?? false;
      const inPopover = popoverRef.current?.contains(target) ?? false;
      if (!inTrigger && !inPopover) {
        setCalendarOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCalendarOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [calendarOpen]);

  const handleThaiDateChange = (raw: string) => {
    setThaiDateText(raw);
    const parsedIso = parseThaiDateToIso(raw);
    if (parsedIso) {
      setDateInvalid(false);
      const parsed = parseIsoDateYMD(parsedIso);
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      }
      onChange(`${parsedIso}T${hourVal}:${minuteVal}`);
    } else {
      setDateInvalid(true);
    }
  };

  const handleThaiDateBlur = () => {
    const parsedIso = parseThaiDateToIso(thaiDateText);
    if (parsedIso) {
      setThaiDateText(formatThaiDate(parsedIso));
      setDateInvalid(false);
    }
  };

  const handleSelectDateKey = (isoDate: string) => {
    setThaiDateText(formatThaiDate(isoDate));
    setDateInvalid(false);
    const parsed = parseIsoDateYMD(isoDate);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
    onChange(`${isoDate}T${hourVal}:${minuteVal}`);
  };

  const handleHourChange = (nextHour: string) => {
    const safeDate = datePart || todayKey;
    onChange(`${safeDate}T${nextHour}:${minuteVal}`);
  };

  const handleMinuteChange = (nextMinute: string) => {
    const safeDate = datePart || todayKey;
    onChange(`${safeDate}T${hourVal}:${nextMinute}`);
  };

  const handleTypedTimeChange = (raw: string) => {
    setTypedTimeText(raw);
    const parsed = parseTypedTime24h(raw);
    if (parsed) {
      setTimeInvalid(false);
      const safeDate = datePart || todayKey;
      onChange(`${safeDate}T${parsed.hour}:${parsed.minute}`);
    } else {
      setTimeInvalid(true);
    }
  };

  const handleSelectQuickTime = (hhmm: string) => {
    const [h, m] = hhmm.split(':');
    const safeDate = datePart || todayKey;
    setTypedTimeText(hhmm);
    setTimeInvalid(false);
    onChange(`${safeDate}T${h}:${m}`);
  };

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

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ dateKey: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push({ dateKey: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateKey: key, dayNum: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const yearOptions = useMemo(() => {
    const baseYear = today.getFullYear();
    const minY = Math.min(baseYear - 3, viewYear - 2);
    const maxY = Math.max(baseYear + 6, viewYear + 2);
    const years: number[] = [];
    for (let y = minY; y <= maxY; y++) {
      years.push(y);
    }
    return years;
  }, [today, viewYear]);

  const minuteOptions = useMemo(() => {
    if (BASE_MINUTES.includes(minuteVal)) return BASE_MINUTES;
    return [...BASE_MINUTES, minuteVal].sort();
  }, [minuteVal]);

  const calendarPopover =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence onExitComplete={() => setPopoverCoords(null)}>
            {calendarOpen && (
              <motion.div
                key="thai-datepicker-popover"
                ref={popoverRef}
                role="dialog"
                aria-label={`ปฏิทินเลือกวันและเวลาสำหรับ ${label}`}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                style={
                  popoverCoords
                    ? {
                        position: 'fixed',
                        top: `${popoverCoords.top}px`,
                        left: `${popoverCoords.left}px`,
                        maxHeight: `${popoverCoords.maxHeight}px`,
                        zIndex: 9999,
                      }
                    : {
                        position: 'fixed',
                        top: '-9999px',
                        left: '-9999px',
                        zIndex: 9999,
                      }
                }
                className="w-[310px] sm:w-[336px] max-w-[calc(100vw-16px)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl p-3.5 space-y-3 origin-top-left"
              >
            {/* Popover Header: Prev / Month & Year Selects / Next */}
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="เดือนก่อนหน้า"
                className="p-1.5 text-slate-600 hover:text-[#131540] hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 flex-1 justify-center">
                <select
                  aria-label="เลือกเดือน"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number.parseInt(e.target.value, 10))}
                  className="px-2 py-1 text-xs font-semibold text-[#131540] border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
                >
                  {THAI_MONTHS_FULL.map((mName, idx) => (
                    <option key={mName} value={idx}>
                      {mName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="เลือกปี พ.ศ."
                  value={viewYear}
                  onChange={(e) => setViewYear(Number.parseInt(e.target.value, 10))}
                  className="px-2 py-1 text-xs font-semibold text-[#131540] border border-slate-200 rounded-lg bg-slate-50 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y + 543}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="เดือนถัดไป"
                className="p-1.5 text-slate-600 hover:text-[#131540] hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Headers */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_TH.map((dayLabel, idx) => (
                <div
                  key={dayLabel}
                  className={`text-[11px] font-semibold py-1 ${
                    idx === 0 || idx === 6 ? 'text-rose-600' : 'text-slate-500'
                  }`}
                >
                  {dayLabel}
                </div>
              ))}

              {/* Day Cells */}
              {calendarCells.map((cell, idx) => {
                if (!cell.dateKey || !cell.dayNum) {
                  return <div key={`empty-${idx}`} className="h-8" />;
                }
                const isSelected = cell.dateKey === datePart;
                const isToday = cell.dateKey === todayKey;
                const dayMeta = isWeekendOrHoliday(cell.dateKey);

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => handleSelectDateKey(cell.dateKey!)}
                    title={
                      dayMeta.holidayName
                        ? `${formatThaiDate(cell.dateKey)} (${dayMeta.holidayName})`
                        : formatThaiDate(cell.dateKey)
                    }
                    aria-label={`เลือกวันที่ ${cell.dayNum} ${THAI_MONTHS_FULL[viewMonth]} ${viewYear + 543}`}
                    aria-pressed={isSelected}
                    className={`h-8 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer relative ${
                      isSelected
                        ? 'bg-[#131540] text-white shadow-xs'
                        : dayMeta.holidayName
                        ? 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : dayMeta.isWeekend
                        ? 'text-rose-700 hover:bg-rose-50'
                        : 'text-slate-700 hover:bg-sky-50 hover:text-[#1D63B8]'
                    } ${isToday && !isSelected ? 'ring-1 ring-[#009EF7] font-bold' : ''}`}
                  >
                    {cell.dayNum}
                    {dayMeta.holidayName && !isSelected && (
                      <span className="w-1 h-1 rounded-full bg-amber-500 absolute bottom-1 left-1/2 -translate-x-1/2" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Direct Time Typing + Quick Time Chips */}
            <div className="pt-2.5 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`${id}-popover-time`}
                  className="text-xs font-medium text-slate-600 inline-flex items-center gap-1"
                >
                  <Clock className="w-3.5 h-3.5 text-[#1D63B8]" />
                  <span>เวลา (24 ชม.)</span>
                </label>
                <input
                  id={`${id}-popover-time`}
                  type="text"
                  inputMode="numeric"
                  value={typedTimeText}
                  onChange={(e) => handleTypedTimeChange(e.target.value)}
                  placeholder="HH:mm"
                  aria-label={`พิมพ์เวลาสำหรับ ${label} (HH:mm)`}
                  className={`w-24 px-2.5 py-1 text-xs text-center border rounded-lg tabular-nums focus:outline-none focus:ring-2 ${
                    timeInvalid
                      ? 'border-red-400 focus:ring-red-400 bg-red-50/40'
                      : 'border-slate-300 focus:ring-[#1D63B8] bg-white'
                  }`}
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {QUICK_TIMES.map((qt) => {
                  const isActive = `${hourVal}:${minuteVal}` === qt;
                  return (
                    <button
                      key={qt}
                      type="button"
                      onClick={() => handleSelectQuickTime(qt)}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-md tabular-nums cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#009EF7] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {qt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleSelectDateKey(todayKey)}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#1D63B8] hover:bg-sky-50 rounded-lg cursor-pointer"
              >
                เลือกวันนี้
              </button>
              <button
                type="button"
                onClick={() => setCalendarOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>ตกลง</span>
              </button>
            </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="space-y-1.5 relative">
      <label htmlFor={`${id}-date`} className="block text-sm font-medium text-slate-700">
        {label} {required && <span className="text-red-600">*</span>}
      </label>

      <div className="grid grid-cols-12 gap-2">
        {/* Thailand DD/MM/YYYY Buddhist Era input + Interactive Calendar Trigger */}
        <div ref={triggerWrapRef} className="col-span-7 relative">
          <input
            id={`${id}-date`}
            type="text"
            inputMode="numeric"
            value={thaiDateText}
            onChange={(e) => handleThaiDateChange(e.target.value)}
            onBlur={handleThaiDateBlur}
            placeholder="วว/ดด/ปปปป"
            aria-label={`${label} (พิมพ์ วว/ดด/ปปปป หรือเลือกจากปฏิทิน)`}
            className={`w-full pl-3 pr-10 py-2 text-sm border rounded-lg tabular-nums focus:outline-none focus:ring-2 ${
              dateInvalid
                ? 'border-red-400 focus:ring-red-400 bg-red-50/40'
                : 'border-slate-300 focus:ring-[#1D63B8] bg-white'
            }`}
          />
          <button
            type="button"
            onClick={() => setCalendarOpen((open) => !open)}
            aria-label={`เปิดปฏิทินเลือกวันที่สำหรับ ${label}`}
            aria-expanded={calendarOpen}
            title="เลือกวันและเวลาจากปฏิทิน"
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md transition-colors cursor-pointer ${
              calendarOpen
                ? 'bg-[#131540] text-white'
                : 'text-slate-500 hover:text-[#1D63B8] hover:bg-slate-100'
            }`}
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>

        {/* 24-Hour Time Selectors (00:00 - 23:59) */}
        <div className="col-span-5 flex items-center gap-1">
          <div className="relative flex-1">
            <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none hidden sm:block" />
            <select
              id={`${id}-hour`}
              aria-label={`${label} ชั่วโมง (24 ชม.)`}
              value={hourVal}
              onChange={(e) => handleHourChange(e.target.value)}
              className="w-full sm:pl-6 pl-2 pr-1 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
          <span className="text-slate-500 font-semibold text-sm">:</span>
          <select
            id={`${id}-minute`}
            aria-label={`${label} นาที`}
            value={minuteVal}
            onChange={(e) => handleMinuteChange(e.target.value)}
            className="flex-1 px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
          >
            {minuteOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {calendarPopover}

      {dateInvalid && (
        <div className="text-[11px] text-red-600 font-medium">
          กรุณากรอกวันที่รูปแบบ วว/ดด/ปปปป (เช่น 17/12/2569) หรือกดปุ่มปฏิทินเพื่อเลือกวันที่
        </div>
      )}
    </div>
  );
}
