import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  CalendarCheck2,
  Info,
  Loader2,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  RequesterInfo,
  RequesterType,
  ServiceRequest,
  StudioRequest,
  StudioRoom,
  SystemSettings,
  TimeSlot,
  UserProfile,
} from '../types';
import {
  doesRequestMatchStudio,
  findMultiSlotStudioConflicts,
  formatThaiDate,
  formatTimeRange,
  getStudioSlots,
  isOutsideWorkingHours,
  OTHER_DEPARTMENT_VALUE,
  resolveDepartmentSelection,
  TEACHER_DEPARTMENTS,
  toDateKey,
} from '../utils/workflow';
import { ThaiDateTimeInput } from './ThaiDateTimeInput';

interface StudioFormViewProps {
  currentUser: UserProfile;
  requests: ServiceRequest[];
  studios?: StudioRoom[];
  settings: SystemSettings;
  savedRequesterInfo?: RequesterInfo | null;
  prefillDate?: string;
  onSubmit: (
    payload: Omit<
      StudioRequest,
      'id' | 'docNumber' | 'academicYear' | 'status' | 'createdAt' | 'createdByEmail'
    >
  ) => void | Promise<void>;
}

interface DraftSlot extends TimeSlot {
  key: string;
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.slice(0, 10).split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return toDateKey(new Date());
  const d = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return toDateKey(d);
}

export function StudioFormView({
  requests,
  studios = [],
  settings,
  savedRequesterInfo,
  prefillDate,
  onSubmit,
}: StudioFormViewProps) {
  const initialDate = prefillDate || toDateKey(new Date());
  const initialDept = resolveDepartmentSelection(savedRequesterInfo?.department);
  const isRequesterDirtyRef = useRef(false);

  const [requesterType, setRequesterType] = useState<RequesterType>(
    savedRequesterInfo?.type ?? 'teacher'
  );
  const [fullName, setFullName] = useState(savedRequesterInfo?.fullName ?? '');
  const [phone, setPhone] = useState(savedRequesterInfo?.phone ?? '');
  // Teacher
  const [position, setPosition] = useState(savedRequesterInfo?.position ?? '');
  const [departmentSelect, setDepartmentSelect] = useState(initialDept.departmentSelect);
  const [customDepartment, setCustomDepartment] = useState(initialDept.customDepartment);
  // Student
  const [grade, setGrade] = useState(savedRequesterInfo?.grade ?? '');
  const [studentNumber, setStudentNumber] = useState(savedRequesterInfo?.studentNumber ?? '');
  const [studentId, setStudentId] = useState(savedRequesterInfo?.studentId ?? '');
  const [advisorName, setAdvisorName] = useState(savedRequesterInfo?.advisorName ?? '');
  const [subject, setSubject] = useState(savedRequesterInfo?.subject ?? '');

  useEffect(() => {
    if (!savedRequesterInfo || isRequesterDirtyRef.current) return;
    const dept = resolveDepartmentSelection(savedRequesterInfo.department);
    setRequesterType(savedRequesterInfo.type);
    setFullName(savedRequesterInfo.fullName || '');
    setPhone(savedRequesterInfo.phone || '');
    setPosition(savedRequesterInfo.position || '');
    setDepartmentSelect(dept.departmentSelect);
    setCustomDepartment(dept.customDepartment);
    setGrade(savedRequesterInfo.grade || '');
    setStudentNumber(savedRequesterInfo.studentNumber || '');
    setStudentId(savedRequesterInfo.studentId || '');
    setAdvisorName(savedRequesterInfo.advisorName || '');
    setSubject(savedRequesterInfo.subject || '');
  }, [savedRequesterInfo]);

  // Studio room selection, activity & multi-slot schedule
  const visibleStudios = useMemo(
    () => studios.filter((room) => !room.isHidden),
    [studios]
  );
  const [selectedStudioId, setSelectedStudioId] = useState<string>(() => {
    const firstActive = visibleStudios.find((r) => r.status === 'active') || visibleStudios[0];
    return firstActive?.id ?? '';
  });

  useEffect(() => {
    if (visibleStudios.length === 0) {
      if (selectedStudioId) setSelectedStudioId('');
      return;
    }
    const stillValid = visibleStudios.some((r) => r.id === selectedStudioId);
    if (!stillValid) {
      const firstActive = visibleStudios.find((r) => r.status === 'active') || visibleStudios[0];
      setSelectedStudioId(firstActive?.id ?? '');
    }
  }, [visibleStudios, selectedStudioId]);

  const selectedStudio = useMemo(
    () => visibleStudios.find((r) => r.id === selectedStudioId) ?? null,
    [visibleStudios, selectedStudioId]
  );
  const isPrimarySelectedRoom =
    Boolean(selectedStudio) && studios[0]?.id === selectedStudio?.id;
  const allConfiguredStudiosHidden = studios.length > 0 && visibleStudios.length === 0;
  const selectedRoomInMaintenance = selectedStudio?.status === 'maintenance';

  const [activityName, setActivityName] = useState('');
  const [attendeeCount, setAttendeeCount] = useState(5);
  const [slots, setSlots] = useState<DraftSlot[]>([
    {
      key: 'slot-1',
      startDateTime: `${initialDate}T10:00`,
      endDateTime: `${initialDate}T12:00`,
    },
  ]);
  const [coordinatorName, setCoordinatorName] = useState('');
  const [coordinatorPhone, setCoordinatorPhone] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (prefillDate) {
      setSlots([
        {
          key: 'slot-1',
          startDateTime: `${prefillDate}T10:00`,
          endDateTime: `${prefillDate}T12:00`,
        },
      ]);
    }
  }, [prefillDate]);

  const resolvedDepartment =
    departmentSelect === OTHER_DEPARTMENT_VALUE ? customDepartment.trim() : departmentSelect;

  const multiConflict = useMemo(
    () =>
      findMultiSlotStudioConflicts(
        requests,
        slots,
        undefined,
        selectedStudio?.id,
        isPrimarySelectedRoom
      ),
    [requests, slots, selectedStudio?.id, isPrimarySelectedRoom]
  );

  const afterHoursResults = useMemo(() => {
    const reasonsSet = new Set<string>();
    for (const slot of slots) {
      const check = isOutsideWorkingHours(
        slot.startDateTime,
        slot.endDateTime,
        settings.workingHoursStart,
        settings.workingHoursEnd
      );
      for (const r of check.reasons) reasonsSet.add(r);
    }
    return {
      isOutside: reasonsSet.size > 0,
      reasons: Array.from(reasonsSet),
    };
  }, [slots, settings.workingHoursStart, settings.workingHoursEnd]);

  const selectedDates = useMemo(() => {
    return Array.from(new Set(slots.map((s) => s.startDateTime.slice(0, 10)).filter(Boolean)));
  }, [slots]);

  const approvedOnSelectedDates = useMemo(() => {
    const list: Array<{ req: StudioRequest; slot: TimeSlot }> = [];
    for (const req of requests) {
      if (req.type !== 'studio' || req.status !== 'approved') continue;
      if (selectedStudio && !doesRequestMatchStudio(req, selectedStudio.id, isPrimarySelectedRoom)) {
        continue;
      }
      for (const slot of getStudioSlots(req)) {
        if (selectedDates.includes(slot.startDateTime.slice(0, 10))) {
          list.push({ req, slot });
        }
      }
    }
    return list.sort((a, b) => a.slot.startDateTime.localeCompare(b.slot.startDateTime));
  }, [requests, selectedDates, selectedStudio, isPrimarySelectedRoom]);

  const handleAddSlot = () => {
    setSlots((prev) => {
      const last = prev[prev.length - 1];
      const nextDate = addDaysToIsoDate(last.startDateTime.slice(0, 10), 1);
      const startTime = last.startDateTime.slice(11, 16) || '10:00';
      const endTime = last.endDateTime.slice(11, 16) || '12:00';
      return [
        ...prev,
        {
          key: `slot-${Date.now()}-${prev.length + 1}`,
          startDateTime: `${nextDate}T${startTime}`,
          endDateTime: `${nextDate}T${endTime}`,
        },
      ];
    });
  };

  const handleRemoveSlot = (key: string) => {
    setSlots((prev) => (prev.length > 1 ? prev.filter((s) => s.key !== key) : prev));
  };

  const handleUpdateSlot = (key: string, patch: Partial<TimeSlot>) => {
    setSlots((prev) => prev.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!fullName.trim() || !phone.trim()) {
      setErrorMsg('กรุณากรอกชื่อ-นามสกุลและเบอร์โทรศัพท์ผู้ขอใช้');
      return;
    }
    if (requesterType === 'teacher' && (!position.trim() || !resolvedDepartment)) {
      setErrorMsg('กรุณากรอกตำแหน่งและกลุ่มสาระฯ / กลุ่มงานให้ครบถ้วน');
      return;
    }
    if (
      requesterType === 'student' &&
      (!grade.trim() || !studentNumber.trim() || !studentId.trim() || !subject.trim())
    ) {
      setErrorMsg('กรุณากรอกชั้น เลขที่ เลขประจำตัวนักเรียน และวิชาที่เกี่ยวข้องให้ครบถ้วน');
      return;
    }
    if (allConfiguredStudiosHidden) {
      setErrorMsg('ขณะนี้ไม่มีห้องสตูดิโอที่เปิดให้จอง กรุณาติดต่อเจ้าหน้าที่');
      return;
    }
    if (selectedRoomInMaintenance) {
      setErrorMsg(`ห้อง "${selectedStudio?.name}" อยู่ระหว่างปิดปรับปรุง ไม่สามารถจองได้ในขณะนี้`);
      return;
    }
    if (!activityName.trim()) {
      setErrorMsg('กรุณาระบุชื่อกิจกรรมที่ขอใช้ห้องสตูดิโอ');
      return;
    }
    if (!Number.isInteger(attendeeCount) || attendeeCount <= 0) {
      setErrorMsg('จำนวนผู้เข้าร่วมต้องมากกว่า 0 คน');
      return;
    }
    if (multiConflict) {
      setErrorMsg(multiConflict.message);
      return;
    }
    if (!coordinatorName.trim() || !coordinatorPhone.trim()) {
      setErrorMsg('กรุณาระบุชื่อและเบอร์โทรศัพท์ผู้ติดต่อประสานงาน');
      return;
    }

    const cleanSlots: TimeSlot[] = slots.map(({ startDateTime, endDateTime }) => ({
      startDateTime,
      endDateTime,
    }));

    setErrorMsg('');
    setSubmitting(true);
    try {
      await Promise.resolve(
        onSubmit({
          type: 'studio',
          studioId: selectedStudio?.id,
          studioName: selectedStudio?.name,
          requester:
            requesterType === 'teacher'
              ? {
                  type: 'teacher',
                  fullName: fullName.trim(),
                  phone: phone.trim(),
                  position: position.trim(),
                  department: resolvedDepartment,
                }
              : {
                  type: 'student',
                  fullName: fullName.trim(),
                  phone: phone.trim(),
                  grade: grade.trim(),
                  studentNumber: studentNumber.trim(),
                  studentId: studentId.trim(),
                  advisorName: advisorName.trim() || undefined,
                  subject: subject.trim(),
                },
          activityName: activityName.trim(),
          attendeeCount,
          subject: requesterType === 'student' ? subject.trim() : undefined,
          startDateTime: cleanSlots[0].startDateTime,
          endDateTime: cleanSlots[0].endDateTime,
          timeSlots: cleanSlots,
          coordinatorName: coordinatorName.trim(),
          coordinatorPhone: coordinatorPhone.trim(),
        })
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <div className="text-xs font-semibold text-[#1D63B8]">
          แบบฟอร์มคำร้องออนไลน์ · ศน.ศส.02 · ปีการศึกษา {settings.activeAcademicYear}
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0F294A] mt-0.5">
          แบบคำร้องขอใช้ห้องสตูดิโอ ศูนย์พัฒนาสื่อฯ (ศน.ศส.02)
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          รองรับการเลือกวันและช่วงเวลากิจกรรมหลายช่วง พร้อมตรวจสอบเวลาซ้อนทับกับคิวอนุมัติแล้วโดยอัตโนมัติ
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Requester Information */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F294A]">
                1. ข้อมูลผู้ขอใช้ห้องสตูดิโอ
              </h2>
              {savedRequesterInfo && (
                <p className="text-xs text-slate-500 mt-0.5">
                  ดึงข้อมูลจากคำขอครั้งก่อนให้อัตโนมัติ (สามารถแก้ไขได้ตามต้องการ)
                </p>
              )}
            </div>
            <div
              role="group"
              aria-label="สถานะผู้ขอใช้ห้องสตูดิโอ"
              className="inline-flex p-1 bg-white border border-slate-200 rounded-lg self-start"
            >
              <button
                type="button"
                onClick={() => {
                  isRequesterDirtyRef.current = true;
                  setRequesterType('teacher');
                }}
                className={`relative px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  requesterType === 'teacher'
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {requesterType === 'teacher' && (
                  <motion.span
                    layoutId="stRequesterType"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 bg-[#1D63B8] rounded-md shadow-2xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">ครู / บุคลากร</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  isRequesterDirtyRef.current = true;
                  setRequesterType('student');
                }}
                className={`relative px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  requesterType === 'student'
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {requesterType === 'student' && (
                  <motion.span
                    layoutId="stRequesterType"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 bg-[#1D63B8] rounded-md shadow-2xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">นักเรียน</span>
              </button>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="f02-fullname" className="block text-sm font-medium text-slate-700 mb-1.5">
                ชื่อ-นามสกุล <span className="text-red-600">*</span>
              </label>
              <input
                id="f02-fullname"
                type="text"
                value={fullName}
                onChange={(e) => {
                  isRequesterDirtyRef.current = true;
                  setFullName(e.target.value);
                }}
                placeholder="กรอกชื่อ-นามสกุล"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
              />
            </div>

            <div>
              <label htmlFor="f02-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                เบอร์โทรศัพท์ <span className="text-red-600">*</span>
              </label>
              <input
                id="f02-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  isRequesterDirtyRef.current = true;
                  setPhone(e.target.value);
                }}
                placeholder="08X-XXX-XXXX"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
              />
            </div>

            {requesterType === 'teacher' ? (
              <>
                <div>
                  <label htmlFor="f02-position" className="block text-sm font-medium text-slate-700 mb-1.5">
                    ตำแหน่ง <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="f02-position"
                    type="text"
                    value={position}
                    onChange={(e) => {
                      isRequesterDirtyRef.current = true;
                      setPosition(e.target.value);
                    }}
                    placeholder="เช่น ครูชำนาญการ"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="f02-department" className="block text-sm font-medium text-slate-700">
                    กลุ่มสาระฯ / กลุ่มงาน <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="f02-department"
                    value={departmentSelect}
                    onChange={(e) => {
                      isRequesterDirtyRef.current = true;
                      setDepartmentSelect(e.target.value);
                    }}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                  >
                    <option value="">-- เลือกกลุ่มสาระฯ / กลุ่มงาน --</option>
                    {TEACHER_DEPARTMENTS.map((dep) => (
                      <option key={dep} value={dep}>
                        {dep}
                      </option>
                    ))}
                    <option value={OTHER_DEPARTMENT_VALUE}>อื่นๆ (ระบุเอง)</option>
                  </select>
                  {departmentSelect === OTHER_DEPARTMENT_VALUE && (
                    <input
                      id="f02-department-other"
                      type="text"
                      aria-label="ระบุกลุ่มสาระฯ หรือกลุ่มงานอื่นๆ"
                      value={customDepartment}
                      onChange={(e) => {
                        isRequesterDirtyRef.current = true;
                        setCustomDepartment(e.target.value);
                      }}
                      placeholder="พิมพ์ระบุกลุ่มงาน / ฝ่าย / หน่วยงาน..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    />
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="f02-grade" className="block text-sm font-medium text-slate-700 mb-1.5">
                      ระดับชั้น/ห้อง <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="f02-grade"
                      type="text"
                      value={grade}
                      onChange={(e) => {
                        isRequesterDirtyRef.current = true;
                        setGrade(e.target.value);
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="f02-student-no" className="block text-sm font-medium text-slate-700 mb-1.5">
                      เลขที่ <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="f02-student-no"
                      type="text"
                      value={studentNumber}
                      onChange={(e) => {
                        isRequesterDirtyRef.current = true;
                        setStudentNumber(e.target.value);
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="f02-student-id" className="block text-sm font-medium text-slate-700 mb-1.5">
                      เลขประจำตัว <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="f02-student-id"
                      type="text"
                      inputMode="numeric"
                      value={studentId}
                      onChange={(e) => {
                        isRequesterDirtyRef.current = true;
                        setStudentId(e.target.value);
                      }}
                      placeholder="54321"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="f02-subject" className="block text-sm font-medium text-slate-700 mb-1.5">
                    วิชาที่เกี่ยวข้อง <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="f02-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => {
                      isRequesterDirtyRef.current = true;
                      setSubject(e.target.value);
                    }}
                    placeholder="เช่น การผลิตสื่อดิจิทัล"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="f02-advisor" className="block text-sm font-medium text-slate-700 mb-1.5">
                    รายชื่อครูที่ปรึกษากิจกรรม (ถ้ามี)
                  </label>
                  <input
                    id="f02-advisor"
                    type="text"
                    value={advisorName}
                    onChange={(e) => {
                      isRequesterDirtyRef.current = true;
                      setAdvisorName(e.target.value);
                    }}
                    placeholder="ระบุชื่อ-นามสกุลครูที่ปรึกษากิจกรรม (ไม่บังคับ)"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                  />
                </div>
              </>
            )}
          </div>
        </section>

        {/* Section 2: Activity & Multi-Slot Schedule + Conflict Check */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              2. รายละเอียดกิจกรรมและวัน-เวลาขอใช้ห้องสตูดิโอ
            </h2>
            <button
              type="button"
              onClick={handleAddSlot}
              className="px-3.5 py-1.5 text-xs font-medium bg-white hover:bg-sky-50 text-[#0F294A] border border-sky-300 rounded-lg hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#1D63B8]" />
              <span>เพิ่มวันและช่วงเวลา</span>
            </button>
          </div>

          <div className="p-6 space-y-5">
            {allConfiguredStudiosHidden ? (
              <div
                role="alert"
                className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-2.5"
              >
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">ขณะนี้ปิดแสดงรายการห้องสตูดิโอชั่วคราว</div>
                  <p className="text-xs text-amber-800 mt-0.5">
                    เจ้าหน้าที่ได้ซ่อนห้องสตูดิโอทั้งหมดไว้ชั่วคราว กรุณาติดต่อเจ้าหน้าที่หรือผู้ดูแลระบบ
                  </p>
                </div>
              </div>
            ) : visibleStudios.length > 0 ? (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  เลือกห้องสตูดิโอที่ต้องการขอใช้ <span className="text-red-600">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="เลือกห้องสตูดิโอ">
                  {visibleStudios.map((room) => {
                    const isSelected = room.id === selectedStudioId;
                    const isMaint = room.status === 'maintenance';
                    return (
                      <button
                        key={room.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={isMaint}
                        onClick={() => setSelectedStudioId(room.id)}
                        className={`p-3.5 rounded-xl border text-left transition-all duration-150 ${
                          isMaint
                            ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                            : isSelected
                            ? 'bg-[#F1FAFF] border-[#009EF7] ring-2 ring-[#009EF7]/20 cursor-pointer'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-semibold text-[#131540]">
                            [{room.code}] {room.name}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                              isMaint
                                ? 'bg-amber-100 text-amber-800'
                                : isSelected
                                ? 'bg-[#131540] text-white'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {isMaint ? 'ปิดปรับปรุง' : isSelected ? 'เลือกอยู่' : 'พร้อมใช้'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-1">
                          ความจุ {room.capacity} คน
                          {room.location ? ` · ${room.location}` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-8">
                <label htmlFor="f02-activity" className="block text-sm font-medium text-slate-700 mb-1.5">
                  ชื่อกิจกรรม / รายการที่ผลิต <span className="text-red-600">*</span>
                </label>
                <input
                  id="f02-activity"
                  type="text"
                  value={activityName}
                  onChange={(e) => setActivityName(e.target.value)}
                  placeholder="เช่น บันทึกวิดีโอการสอนออนไลน์ / จัดรายการข่าวโรงเรียน"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="f02-attendees" className="block text-sm font-medium text-slate-700 mb-1.5">
                  จำนวนผู้เข้าร่วม (คน) <span className="text-red-600">*</span>
                </label>
                <input
                  id="f02-attendees"
                  type="number"
                  min={1}
                  max={40}
                  value={attendeeCount}
                  onChange={(e) =>
                    setAttendeeCount(Math.max(1, Number.parseInt(e.target.value || '1', 10)))
                  }
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>
            </div>

            {/* Dynamic Date/Time Slots */}
            <div className="space-y-3" data-testid="studio-slots-list">
              {slots.map((slot, idx) => (
                <div
                  key={slot.key}
                  className="p-4 rounded-lg border border-slate-200 bg-slate-50/50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F294A] tabular-nums">
                      ช่วงเวลาที่ {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSlot(slot.key)}
                      disabled={slots.length === 1}
                      aria-label={`ลบช่วงเวลาที่ ${idx + 1}`}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบช่วงเวลานี้</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <ThaiDateTimeInput
                      id={`f02-start-${idx}`}
                      label="วัน-เวลาเริ่มต้น"
                      value={slot.startDateTime}
                      onChange={(nextVal) =>
                        handleUpdateSlot(slot.key, { startDateTime: nextVal })
                      }
                      required
                    />
                    <ThaiDateTimeInput
                      id={`f02-end-${idx}`}
                      label="วัน-เวลาสิ้นสุด"
                      value={slot.endDateTime}
                      onChange={(nextVal) =>
                        handleUpdateSlot(slot.key, { endDateTime: nextVal })
                      }
                      required
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Outside Working Hours Advisory Warning */}
            {afterHoursResults.isOutside && (
              <div
                role="status"
                data-testid="studio-after-hours-warning"
                className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-sm flex items-start gap-2.5"
              >
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-amber-900">
                    แจ้งเตือนนอกเวลาทำการ ({afterHoursResults.reasons.join(' · ')})
                  </div>
                  <div className="text-xs text-amber-800">{settings.afterHoursWarningText}</div>
                </div>
              </div>
            )}

            {/* Live Conflict Detection Feedback */}
            {multiConflict ? (
              <div
                role="alert"
                data-testid="studio-conflict-alert"
                className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-3"
              >
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-red-800">
                    ไม่สามารถจองช่วงเวลานี้ได้
                  </div>
                  <p className="text-xs text-red-700 mt-1 tabular-nums">{multiConflict.message}</p>
                </div>
              </div>
            ) : (
              <div
                data-testid="studio-slot-available"
                className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2.5"
              >
                <CalendarCheck2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  ช่วงเวลาที่เลือกทั้งหมด ({slots.length} ช่วง) ว่าง สามารถส่งคำร้องขอใช้ห้องสตูดิโอได้
                </span>
              </div>
            )}

            {/* Approved bookings on selected dates for reference */}
            {approvedOnSelectedDates.length > 0 && (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  คิวห้องสตูดิโอที่อนุมัติแล้วในวันที่เลือก:
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {approvedOnSelectedDates.map(({ req, slot }, i) => (
                    <li
                      key={`${req.id}-${i}`}
                      className="flex items-center justify-between gap-2 tabular-nums"
                    >
                      <span className="font-medium text-[#0F294A]">
                        {formatThaiDate(slot.startDateTime)}{' '}
                        {formatTimeRange(slot.startDateTime, slot.endDateTime)}
                      </span>
                      <span className="truncate flex-1">{req.activityName}</span>
                      <span className="text-slate-500 shrink-0">{req.requester.fullName}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Section 3: Coordinator & Studio Rules Notice */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              3. ผู้ติดต่อประสานงานและข้อปฏิบัติการใช้ห้อง
            </h2>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="f02-coord-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  ชื่อผู้ติดต่อประสานงาน <span className="text-red-600">*</span>
                </label>
                <input
                  id="f02-coord-name"
                  type="text"
                  value={coordinatorName}
                  onChange={(e) => setCoordinatorName(e.target.value)}
                  placeholder="ชื่อ-นามสกุล ผู้ประสานงานหลัก"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>

              <div>
                <label htmlFor="f02-coord-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                  เบอร์โทรศัพท์ผู้ประสานงาน <span className="text-red-600">*</span>
                </label>
                <input
                  id="f02-coord-phone"
                  type="tel"
                  value={coordinatorPhone}
                  onChange={(e) => setCoordinatorPhone(e.target.value)}
                  placeholder="08X-XXX-XXXX"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-sky-50/70 border border-sky-200 text-sm text-slate-700 flex items-start gap-3">
              <Info className="w-5 h-5 text-[#1D63B8] shrink-0 mt-0.5" />
              <div className="leading-relaxed">{settings.studioNoticeText}</div>
            </div>
          </div>
        </section>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={
              Boolean(multiConflict) ||
              submitting ||
              allConfiguredStudiosHidden ||
              selectedRoomInMaintenance
            }
            className="px-6 py-2.5 bg-[#131540] hover:bg-[#1E2258] disabled:bg-slate-300 disabled:text-slate-500 text-white text-sm font-semibold rounded-xl hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] disabled:hover:translate-y-0 disabled:hover:shadow-none transition-all duration-150 inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-sm"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{submitting ? 'กำลังส่งคำร้อง...' : 'ส่งคำร้องขอใช้ห้องสตูดิโอ (ศน.ศส.02)'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
