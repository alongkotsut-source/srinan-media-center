import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, AlertTriangle, Loader2, Plus, Send, Trash2 } from 'lucide-react';
import type {
  EquipmentItem,
  EquipmentRequest,
  HeadUnit,
  RequestedEquipmentLine,
  RequesterInfo,
  RequesterType,
  SystemSettings,
  UserProfile,
} from '../types';
import {
  calculateDurationDays,
  EQUIPMENT_GROUP_LABELS,
  getCategoryHeadUnit,
  getEquipmentGroupLabel,
  getHeadUnitLabel,
  isOutsideWorkingHours,
  OTHER_DEPARTMENT_VALUE,
  resolveDepartmentSelection,
  resolveEquipmentCategories,
  TEACHER_DEPARTMENTS,
  toDateKey,
  validateEquipmentSelection,
} from '../utils/workflow';
import { ThaiDateTimeInput } from './ThaiDateTimeInput';

interface EquipmentFormViewProps {
  currentUser: UserProfile;
  inventory: EquipmentItem[];
  settings: SystemSettings;
  savedRequesterInfo?: RequesterInfo | null;
  onSubmit: (
    payload: Omit<
      EquipmentRequest,
      'id' | 'docNumber' | 'academicYear' | 'status' | 'createdAt' | 'createdByEmail'
    >
  ) => void | Promise<void>;
}

interface DraftLine {
  key: string;
  equipmentId: string;
  quantity: number;
  note: string;
}

export function EquipmentFormView({
  inventory,
  settings,
  savedRequesterInfo,
  onSubmit,
}: EquipmentFormViewProps) {
  const defaultBorrowDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${toDateKey(d)}T08:30`;
  }, []);

  const defaultReturnDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return `${toDateKey(d)}T16:00`;
  }, []);

  const initialDept = resolveDepartmentSelection(savedRequesterInfo?.department);
  const isRequesterDirtyRef = useRef(false);

  const [requesterType, setRequesterType] = useState<RequesterType>(
    savedRequesterInfo?.type ?? 'teacher'
  );
  const [fullName, setFullName] = useState(savedRequesterInfo?.fullName ?? '');
  const [phone, setPhone] = useState(savedRequesterInfo?.phone ?? '');
  // Teacher fields
  const [position, setPosition] = useState(savedRequesterInfo?.position ?? '');
  const [departmentSelect, setDepartmentSelect] = useState(initialDept.departmentSelect);
  const [customDepartment, setCustomDepartment] = useState(initialDept.customDepartment);
  // Student fields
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

  // Request Equipment Group & Loan details
  const [equipmentGroup, setEquipmentGroup] = useState<HeadUnit>('media_head');
  const [purpose, setPurpose] = useState('');
  const [location, setLocation] = useState('');
  const [borrowDateTime, setBorrowDateTime] = useState(defaultBorrowDate);
  const [returnDateTime, setReturnDateTime] = useState(defaultReturnDate);

  const configuredCategories = useMemo(
    () => resolveEquipmentCategories(settings),
    [settings]
  );

  const activeInventory = useMemo(
    () => inventory.filter((eq) => eq.status === 'active' && !eq.isHidden),
    [inventory]
  );

  const groupInventory = useMemo(() => {
    const matched = activeInventory.filter(
      (eq) => getCategoryHeadUnit(eq.category, configuredCategories) === equipmentGroup
    );
    return matched.length > 0 ? matched : activeInventory;
  }, [activeInventory, configuredCategories, equipmentGroup]);

  const hasExactGroupItems = useMemo(
    () =>
      activeInventory.some(
        (eq) => getCategoryHeadUnit(eq.category, configuredCategories) === equipmentGroup
      ),
    [activeInventory, configuredCategories, equipmentGroup]
  );

  const [lines, setLines] = useState<DraftLine[]>([
    {
      key: 'line-1',
      equipmentId: activeInventory[0]?.id ?? '',
      quantity: 1,
      note: '',
    },
  ]);

  const handleSelectEquipmentGroup = (nextGroup: HeadUnit) => {
    setEquipmentGroup(nextGroup);
    const nextGroupItems = activeInventory.filter(
      (eq) => getCategoryHeadUnit(eq.category, configuredCategories) === nextGroup
    );
    if (nextGroupItems.length > 0) {
      setLines((prev) =>
        prev.map((line, index) => {
          const stillInGroup = nextGroupItems.some((eq) => eq.id === line.equipmentId);
          if (stillInGroup) return line;
          const firstAvailable = nextGroupItems.find((eq) => eq.availableQty > 0) || nextGroupItems[0];
          return {
            ...line,
            equipmentId: index === 0 ? firstAvailable?.id ?? '' : '',
          };
        })
      );
    }
  };

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const durationDays = useMemo(
    () => calculateDurationDays(borrowDateTime, returnDateTime),
    [borrowDateTime, returnDateTime]
  );

  const afterHoursCheck = useMemo(
    () =>
      isOutsideWorkingHours(
        borrowDateTime,
        returnDateTime,
        settings.workingHoursStart,
        settings.workingHoursEnd
      ),
    [borrowDateTime, returnDateTime, settings.workingHoursStart, settings.workingHoursEnd]
  );

  const resolvedDepartment =
    departmentSelect === OTHER_DEPARTMENT_VALUE ? customDepartment.trim() : departmentSelect;

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length + 1}`,
        equipmentId: '',
        quantity: 1,
        note: '',
      },
    ]);
  };

  const handleRemoveLine = (key: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  };

  const handleUpdateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!fullName.trim()) {
      setErrorMsg('กรุณากรอกชื่อ-นามสกุลผู้ขอใช้');
      return;
    }
    if (!phone.trim()) {
      setErrorMsg('กรุณากรอกหมายเลขโทรศัพท์ติดต่อ');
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
    if (!purpose.trim() || !location.trim()) {
      setErrorMsg('กรุณากรอกวัตถุประสงค์ที่ยืมและสถานที่ใช้งาน');
      return;
    }
    if (durationDays <= 0) {
      setErrorMsg('วัน-เวลาส่งคืนต้องอยู่หลังวัน-เวลายืม');
      return;
    }

    const eqCheck = validateEquipmentSelection(lines, inventory);
    if (!eqCheck.valid) {
      setErrorMsg(eqCheck.error || 'กรุณาตรวจสอบรายการอุปกรณ์');
      return;
    }

    if (!acceptedTerms) {
      setErrorMsg('กรุณาทำเครื่องหมายยอมรับเงื่อนไขความรับผิดชอบก่อนส่งคำร้อง');
      return;
    }

    const resolvedItems: RequestedEquipmentLine[] = lines.map((line) => {
      const eq = inventory.find((item) => item.id === line.equipmentId)!;
      return {
        equipmentId: eq.id,
        equipmentCode: eq.code,
        equipmentName: eq.name,
        unit: eq.unit,
        quantity: line.quantity,
        note: line.note.trim(),
      };
    });

    setErrorMsg('');
    setSubmitting(true);
    try {
      await Promise.resolve(
        onSubmit({
          type: 'equipment',
          equipmentGroup,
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
          purpose: purpose.trim(),
          location: location.trim(),
          borrowDateTime,
          returnDateTime,
          durationDays,
          items: resolvedItems,
          acceptedTerms: true,
        })
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-[#1D63B8]">
            แบบฟอร์มคำร้องออนไลน์ · ศน.ศส.01 · ปีการศึกษา {settings.activeAcademicYear}
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F294A] mt-0.5">
            แบบคำร้องขอยืมอุปกรณ์สื่อเทคโนโลยีและโสตทัศนศึกษา (ศน.ศส.01)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            กรอกข้อมูลผู้ขอใช้ รายละเอียดการใช้งาน และเลือกรายการอุปกรณ์จากคลังระบบ คำร้องจะถูกส่งให้เจ้าหน้าที่สื่อและโสตฯ ตรวจสอบ
          </p>
        </div>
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
              <h2 className="font-display text-base font-semibold text-[#131540]">
                1. ข้อมูลผู้ขอใช้บริการ
              </h2>
              {savedRequesterInfo && (
                <p className="text-xs text-slate-500 mt-0.5">
                  ดึงข้อมูลจากคำขอครั้งก่อนให้อัตโนมัติ (สามารถแก้ไขได้ตามต้องการ)
                </p>
              )}
            </div>
            <div
              role="group"
              aria-label="สถานะผู้ขอใช้"
              className="inline-flex p-1 bg-[#F5F8FA] border border-slate-200/70 rounded-xl self-start"
            >
              <button
                type="button"
                onClick={() => {
                  isRequesterDirtyRef.current = true;
                  setRequesterType('teacher');
                }}
                className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  requesterType === 'teacher'
                    ? 'text-white'
                    : 'text-slate-600 hover:text-[#131540]'
                }`}
              >
                {requesterType === 'teacher' && (
                  <motion.span
                    layoutId="eqRequesterType"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 bg-[#131540] rounded-lg shadow-xs"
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
                className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  requesterType === 'student'
                    ? 'text-white'
                    : 'text-slate-600 hover:text-[#131540]'
                }`}
              >
                {requesterType === 'student' && (
                  <motion.span
                    layoutId="eqRequesterType"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 bg-[#131540] rounded-lg shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">นักเรียน</span>
              </button>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="f01-fullname" className="block text-sm font-medium text-slate-700 mb-1.5">
                ชื่อ-นามสกุล <span className="text-red-600">*</span>
              </label>
              <input
                id="f01-fullname"
                type="text"
                value={fullName}
                onChange={(e) => {
                  isRequesterDirtyRef.current = true;
                  setFullName(e.target.value);
                }}
                placeholder={requesterType === 'teacher' ? 'เช่น ครูณัฐพงษ์ กิตติวัฒน์' : 'เช่น นางสาวพิมพ์ชนก สุวรรณศรี'}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
              />
            </div>

            <div>
              <label htmlFor="f01-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                เบอร์โทรศัพท์ติดต่อ <span className="text-red-600">*</span>
              </label>
              <input
                id="f01-phone"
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
                  <label htmlFor="f01-position" className="block text-sm font-medium text-slate-700 mb-1.5">
                    ตำแหน่ง <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="f01-position"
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
                  <label htmlFor="f01-department" className="block text-sm font-medium text-slate-700">
                    กลุ่มสาระฯ / กลุ่มงาน <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="f01-department"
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
                      id="f01-department-other"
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
                    <label htmlFor="f01-grade" className="block text-sm font-medium text-slate-700 mb-1.5">
                      ระดับชั้น/ห้อง <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="f01-grade"
                      type="text"
                      value={grade}
                      onChange={(e) => {
                        isRequesterDirtyRef.current = true;
                        setGrade(e.target.value);
                      }}
                      placeholder="ม.5/2"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="f01-student-no" className="block text-sm font-medium text-slate-700 mb-1.5">
                      เลขที่ <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="f01-student-no"
                      type="text"
                      value={studentNumber}
                      onChange={(e) => {
                        isRequesterDirtyRef.current = true;
                        setStudentNumber(e.target.value);
                      }}
                      placeholder="14"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="f01-student-id" className="block text-sm font-medium text-slate-700 mb-1.5">
                      เลขประจำตัว <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="f01-student-id"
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
                  <label htmlFor="f01-subject" className="block text-sm font-medium text-slate-700 mb-1.5">
                    วิชาที่เกี่ยวข้อง <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="f01-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => {
                      isRequesterDirtyRef.current = true;
                      setSubject(e.target.value);
                    }}
                    placeholder="เช่น คอมพิวเตอร์และเทคโนโลยี"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="f01-advisor" className="block text-sm font-medium text-slate-700 mb-1.5">
                    รายชื่อครูที่ปรึกษากิจกรรม (ถ้ามี)
                  </label>
                  <input
                    id="f01-advisor"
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

        {/* Section 2: Purpose, Location, and Dates */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              2. รายละเอียดการใช้งานและระยะเวลายืม
            </h2>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="f01-purpose" className="block text-sm font-medium text-slate-700 mb-1.5">
                  วัตถุประสงค์ที่ยืม <span className="text-red-600">*</span>
                </label>
                <input
                  id="f01-purpose"
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="ระบุกิจกรรม โครงงาน หรือการจัดการเรียนการสอน"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="f01-location" className="block text-sm font-medium text-slate-700 mb-1.5">
                  สถานที่ใช้งาน <span className="text-red-600">*</span>
                </label>
                <input
                  id="f01-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="เช่น หอประชุมศรีน่าน, ห้องเรียน 304 อาคาร 3"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>

              <ThaiDateTimeInput
                id="f01-borrow"
                label="วันที่-เวลายืม"
                value={borrowDateTime}
                onChange={setBorrowDateTime}
                required
              />

              <ThaiDateTimeInput
                id="f01-return"
                label="วันที่-เวลาส่งคืน"
                value={returnDateTime}
                onChange={setReturnDateTime}
                required
              />
            </div>

            {afterHoursCheck.isOutside && (
              <div
                role="status"
                data-testid="after-hours-warning"
                className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-sm flex items-start gap-2.5"
              >
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-amber-900">
                    แจ้งเตือนนอกเวลาทำการ ({afterHoursCheck.reasons.join(' · ')})
                  </div>
                  <div className="text-xs text-amber-800">{settings.afterHoursWarningText}</div>
                </div>
              </div>
            )}

            <div className="p-3.5 rounded-lg bg-sky-50/60 border border-sky-200/80 flex items-center justify-between text-sm">
              <span className="text-slate-700 font-medium">รวมระยะเวลายืม (คำนวณอัตโนมัติ)</span>
              <span
                data-testid="duration-days"
                className={`font-display font-bold tabular-nums ${
                  durationDays > 0 ? 'text-[#0F294A]' : 'text-red-600'
                }`}
              >
                {durationDays > 0 ? `${durationDays} วัน` : 'กรุณาตรวจสอบวัน-เวลาส่งคืน'}
              </span>
            </div>
          </div>
        </section>

        {/* Section 3: Equipment Group & Selection Table */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F294A]">
                3. หมวดหมู่คำร้องและรายการอุปกรณ์ที่ขอยืม
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เลือกหมวดหมู่คำร้องเพื่อแยกสายอนุมัติตามหัวหน้ากลุ่มงาน และเลือกอุปกรณ์จากคลัง
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddLine}
              className="px-3.5 py-2 text-xs font-medium bg-white hover:bg-sky-50 text-[#0F294A] border border-sky-200 rounded-lg hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap self-start cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#1D63B8]" />
              <span>เพิ่มรายการอุปกรณ์</span>
            </button>
          </div>
          <div className="p-6 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#0F294A]">
                หมวดหมู่ของคำร้องขอใช้ <span className="text-red-600">*</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="หมวดหมู่ของคำร้องขอใช้อุปกรณ์">
                {(['media_head', 'av_head'] as const).map((unit) => {
                  const selected = equipmentGroup === unit;
                  const headName = unit === 'av_head' ? settings.avHeadName : settings.mediaHeadName;
                  const headTitle = unit === 'av_head' ? settings.avHeadTitle : settings.mediaHeadTitle;
                  return (
                    <button
                      key={unit}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleSelectEquipmentGroup(unit)}
                      className={`p-3.5 rounded-xl border text-left transition-all duration-150 cursor-pointer ${
                        selected
                          ? 'bg-[#F1FAFF] border-[#009EF7] ring-2 ring-[#009EF7]/20'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-[#131540]">
                          {EQUIPMENT_GROUP_LABELS[unit]}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                            selected
                              ? 'bg-[#131540] text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {selected ? 'เลือกอยู่' : 'เลือกกลุ่มนี้'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        ผู้อนุมัติ: {headTitle || getHeadUnitLabel(unit)}
                        {headName ? ` (${headName})` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
              {!hasExactGroupItems && activeInventory.length > 0 && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  ยังไม่มีรายการอุปกรณ์ในหมวดหมู่ของ {getEquipmentGroupLabel(equipmentGroup)} โดยตรง จึงแสดงรายการอุปกรณ์ทั้งหมดที่มีในคลังให้เลือกใช้งาน
                </p>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs border-y border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-semibold w-10">#</th>
                    <th className="py-2.5 px-3 text-left font-semibold">อุปกรณ์ (รหัส · คงเหลือ)</th>
                    <th className="py-2.5 px-3 text-left font-semibold w-28">จำนวน</th>
                    <th className="py-2.5 px-3 text-left font-semibold w-48">หมายเหตุ</th>
                    <th className="py-2.5 px-3 text-right font-semibold w-14">ลบ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lines.map((line, index) => {
                    const selectedItem = inventory.find((eq) => eq.id === line.equipmentId);
                    return (
                      <tr key={line.key}>
                        <td className="py-3 px-3 text-slate-500 tabular-nums align-top pt-4">
                          {index + 1}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <select
                            aria-label={`เลือกอุปกรณ์แถวที่ ${index + 1}`}
                            value={line.equipmentId}
                            onChange={(e) =>
                              handleUpdateLine(line.key, { equipmentId: e.target.value })
                            }
                            className="w-full min-w-[240px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                          >
                            <option value="">-- เลือกอุปกรณ์จากคลัง --</option>
                            {groupInventory.map((item) => (
                              <option
                                key={item.id}
                                value={item.id}
                                disabled={item.availableQty <= 0}
                              >
                                [{item.code}] {item.name} · {item.category} (คงเหลือ {item.availableQty}/{item.totalQty}{' '}
                                {item.unit})
                              </option>
                            ))}
                          </select>
                          {selectedItem && (
                            <div className="text-xs text-slate-500 mt-1 tabular-nums">
                              รหัสครุภัณฑ์ {selectedItem.code} · หมวด {selectedItem.category} · คงเหลือ{' '}
                              <span className="font-semibold text-[#0F294A]">
                                {selectedItem.availableQty} {selectedItem.unit}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <input
                            type="number"
                            min={1}
                            max={selectedItem ? Math.max(1, selectedItem.availableQty) : 99}
                            aria-label={`จำนวนอุปกรณ์แถวที่ ${index + 1}`}
                            value={line.quantity}
                            onChange={(e) =>
                              handleUpdateLine(line.key, {
                                quantity: Math.max(1, Number.parseInt(e.target.value || '1', 10)),
                              })
                            }
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                          />
                        </td>
                        <td className="py-3 px-3 align-top">
                          <input
                            type="text"
                            aria-label={`หมายเหตุแถวที่ ${index + 1}`}
                            value={line.note}
                            onChange={(e) => handleUpdateLine(line.key, { note: e.target.value })}
                            placeholder="เช่น ขอสายชาร์จ / SD Card"
                            className="w-full min-w-[150px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                          />
                        </td>
                        <td className="py-3 px-3 text-right align-top pt-3.5">
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(line.key)}
                            disabled={lines.length === 1}
                            aria-label={`ลบรายการอุปกรณ์แถวที่ ${index + 1}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Section 4: Responsibility Terms */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-[#131540]">
              4. เงื่อนไขและความรับผิดชอบในการยืมอุปกรณ์
            </h2>
          </div>
          <div className="p-6 space-y-4">
            <div className="p-4 rounded-xl bg-[#F5F8FA] border border-slate-200/70 text-sm text-slate-700 leading-relaxed">
              {settings.equipmentTermsText}
            </div>

            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-1 w-4 h-4 rounded border-slate-300 text-[#009EF7] focus:ring-[#009EF7]"
              />
              <span className="text-sm text-slate-800 font-medium">
                ข้าพเจ้าได้อ่านและยอมรับเงื่อนไขความรับผิดชอบกรณีอุปกรณ์ชำรุดเสียหายหรือสูญหายข้างต้นทุกประการ
              </span>
            </label>
          </div>
        </section>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 bg-[#131540] hover:bg-[#1E2258] disabled:opacity-70 text-white text-sm font-semibold rounded-xl hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-sm"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{submitting ? 'กำลังส่งคำร้อง...' : 'ส่งคำร้องขอยืมอุปกรณ์ (ศน.ศส.01)'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
