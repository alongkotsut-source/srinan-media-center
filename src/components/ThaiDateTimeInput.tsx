import { useEffect, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';
import { formatThaiDate, parseThaiDateToIso } from '../utils/workflow';

interface ThaiDateTimeInputProps {
  id: string;
  label: string;
  value: string; // YYYY-MM-DDTHH:mm
  onChange: (nextIsoDateTime: string) => void;
  required?: boolean;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export function ThaiDateTimeInput({
  id,
  label,
  value,
  onChange,
  required = false,
}: ThaiDateTimeInputProps) {
  const datePart = value.slice(0, 10);
  const timePart = value.slice(11, 16) || '08:30';
  const [hourVal, minuteVal] = timePart.split(':');

  const [thaiDateText, setThaiDateText] = useState(() =>
    datePart ? formatThaiDate(datePart) : ''
  );
  const [dateInvalid, setDateInvalid] = useState(false);

  useEffect(() => {
    if (datePart) {
      setThaiDateText(formatThaiDate(datePart));
      setDateInvalid(false);
    }
  }, [datePart]);

  const handleThaiDateChange = (raw: string) => {
    setThaiDateText(raw);
    const parsedIso = parseThaiDateToIso(raw);
    if (parsedIso) {
      setDateInvalid(false);
      onChange(`${parsedIso}T${hourVal || '08'}:${minuteVal || '00'}`);
    } else {
      setDateInvalid(true);
    }
  };

  const handleHourChange = (nextHour: string) => {
    const safeDate = datePart || new Date().toISOString().slice(0, 10);
    onChange(`${safeDate}T${nextHour}:${minuteVal || '00'}`);
  };

  const handleMinuteChange = (nextMinute: string) => {
    const safeDate = datePart || new Date().toISOString().slice(0, 10);
    onChange(`${safeDate}T${hourVal || '08'}:${nextMinute}`);
  };

  const normalizedMinute = MINUTES.includes(minuteVal) ? minuteVal : '00';

  return (
    <div className="space-y-1.5">
      <label htmlFor={`${id}-date`} className="block text-sm font-medium text-slate-700">
        {label} {required && <span className="text-red-600">*</span>}
      </label>

      <div className="grid grid-cols-12 gap-2">
        {/* Thailand DD/MM/YYYY Buddhist Era input */}
        <div className="col-span-7 relative">
          <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id={`${id}-date`}
            type="text"
            inputMode="numeric"
            value={thaiDateText}
            onChange={(e) => handleThaiDateChange(e.target.value)}
            placeholder="วว/ดด/ปปปป"
            aria-label={`${label} (วว/ดด/ปปปป)`}
            className={`w-full pl-9 pr-2.5 py-2 text-sm border rounded-lg tabular-nums focus:outline-none focus:ring-2 ${
              dateInvalid
                ? 'border-red-400 focus:ring-red-400 bg-red-50/40'
                : 'border-slate-300 focus:ring-[#1D63B8] bg-white'
            }`}
          />
        </div>

        {/* 24-Hour Time Selectors (00:00 - 23:55) */}
        <div className="col-span-5 flex items-center gap-1">
          <div className="relative flex-1">
            <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none hidden sm:block" />
            <select
              id={`${id}-hour`}
              aria-label={`${label} ชั่วโมง (24 ชม.)`}
              value={HOURS.includes(hourVal) ? hourVal : '08'}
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
            value={normalizedMinute}
            onChange={(e) => handleMinuteChange(e.target.value)}
            className="flex-1 px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
          >
            {MINUTES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {dateInvalid && (
        <div className="text-[11px] text-red-600 font-medium">
          กรุณากรอกวันที่รูปแบบ วว/ดด/ปปปป (พ.ศ.) เช่น 17/12/2569
        </div>
      )}
    </div>
  );
}
