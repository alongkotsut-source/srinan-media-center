import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import type {
  EquipmentItem,
  EquipmentRequest,
  HeadUnit,
  RequestedEquipmentLine,
  RequestStatus,
  ServiceRequest,
  StudioRequest,
  StudioRoom,
  SystemSettings,
  TimeSlot,
} from '../types';
import {
  calculateDurationDays,
  EQUIPMENT_GROUP_LABELS,
  getHeadUnitLabel,
  getStudioSlots,
  inferEquipmentGroupFromItems,
  OTHER_DEPARTMENT_VALUE,
  resolveEquipmentCategories,
  TEACHER_DEPARTMENTS,
} from '../utils/workflow';
import { ThaiDateTimeInput } from './ThaiDateTimeInput';

interface EditRequestModalProps {
  request: ServiceRequest;
  inventory: EquipmentItem[];
  studios?: StudioRoom[];
  academicYears: string[];
  settings?: SystemSettings;
  canChangeStatus?: boolean;
  onSave: (updated: ServiceRequest) => void | Promise<void>;
  onClose: () => void;
}

const EQUIPMENT_STATUSES: Array<{ value: RequestStatus; label: string }> = [
  { value: 'pending_staff', label: 'รอเจ้าหน้าที่ตรวจสอบ' },
  { value: 'pending_head', label: 'รอหัวหน้างานฯ อนุมัติ' },
  { value: 'borrowed', label: 'กำลังยืมใช้งาน' },
  { value: 'return_pending_staff', label: 'แจ้งคืนแล้ว (รอตรวจรับ)' },
  { value: 'return_pending_head', label: 'ตรวจรับแล้ว (รอลงนามรับทราบ)' },
  { value: 'returned', label: 'คืนอุปกรณ์เรียบร้อย' },
  { value: 'rejected', label: 'ไม่อนุญาต' },
];

const STUDIO_STATUSES: Array<{ value: RequestStatus; label: string }> = [
  { value: 'pending_staff', label: 'รอเจ้าหน้าที่ตรวจสอบ' },
  { value: 'pending_head', label: 'รอหัวหน้างานฯ อนุมัติ' },
  { value: 'approved', label: 'อนุมัติใช้งานแล้ว' },
  { value: 'rejected', label: 'ไม่อนุญาต' },
];

export function EditRequestModal({
  request,
  inventory,
  studios = [],
  academicYears,
  settings,
  canChangeStatus = false,
  onSave,
  onClose,
}: EditRequestModalProps) {
  const isEquipment = request.type === 'equipment';
  const configuredCategories = resolveEquipmentCategories(settings);
  const selectableInventory = inventory.filter(
    (eq) =>
      !eq.isHidden ||
      (isEquipment && request.items.some((line) => line.equipmentId === eq.id))
  );
  const selectableStudios = studios.filter(
    (room) => !room.isHidden || (!isEquipment && request.studioId === room.id)
  );

  const initDept = request.requester.department || TEACHER_DEPARTMENTS[0];
  const isKnownDept = (TEACHER_DEPARTMENTS as readonly string[]).includes(initDept);

  const [academicYear, setAcademicYear] = useState(request.academicYear);
  const [status, setStatus] = useState<RequestStatus>(request.status);
  const [fullName, setFullName] = useState(request.requester.fullName);
  const [phone, setPhone] = useState(request.requester.phone);
  const [position, setPosition] = useState(request.requester.position || '');
  const [deptSelect, setDeptSelect] = useState(
    isKnownDept ? initDept : OTHER_DEPARTMENT_VALUE
  );
  const [customDept, setCustomDept] = useState(isKnownDept ? '' : initDept);
  const [grade, setGrade] = useState(request.requester.grade || '');
  const [studentNumber, setStudentNumber] = useState(request.requester.studentNumber || '');
  const [studentId, setStudentId] = useState(request.requester.studentId || '');
  const [advisorName, setAdvisorName] = useState(request.requester.advisorName || '');
  const [subject, setSubject] = useState(request.requester.subject || '');

  // Equipment fields
  const [equipmentGroup, setEquipmentGroup] = useState<HeadUnit>(
    isEquipment
      ? request.equipmentGroup ||
          inferEquipmentGroupFromItems(request.items, inventory, configuredCategories)
      : 'media_head'
  );
  const [purpose, setPurpose] = useState(isEquipment ? request.purpose : '');
  const [location, setLocation] = useState(isEquipment ? request.location : '');
  const [borrowDateTime, setBorrowDateTime] = useState(
    isEquipment ? request.borrowDateTime : ''
  );
  const [returnDateTime, setReturnDateTime] = useState(
    isEquipment ? request.returnDateTime : ''
  );
  const [items, setItems] = useState<RequestedEquipmentLine[]>(
    isEquipment ? request.items : []
  );

  // Studio fields
  const [studioId, setStudioId] = useState(!isEquipment ? request.studioId || '' : '');
  const [activityName, setActivityName] = useState(!isEquipment ? request.activityName : '');
  const [attendeeCount, setAttendeeCount] = useState(!isEquipment ? request.attendeeCount : 5);
  const [slots, setSlots] = useState<TimeSlot[]>(
    !isEquipment ? getStudioSlots(request) : []
  );
  const [coordinatorName, setCoordinatorName] = useState(
    !isEquipment ? request.coordinatorName : ''
  );
  const [coordinatorPhone, setCoordinatorPhone] = useState(
    !isEquipment ? request.coordinatorPhone : ''
  );

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!fullName.trim() || !phone.trim()) {
      setError('กรุณากรอกชื่อ-นามสกุลและเบอร์โทรศัพท์ผู้ขอใช้');
      return;
    }

    const resolvedDept =
      deptSelect === OTHER_DEPARTMENT_VALUE ? customDept.trim() : deptSelect;

    const updatedRequester =
      request.requester.type === 'teacher'
        ? {
            type: 'teacher' as const,
            fullName: fullName.trim(),
            phone: phone.trim(),
            position: position.trim(),
            department: resolvedDept,
          }
        : {
            type: 'student' as const,
            fullName: fullName.trim(),
            phone: phone.trim(),
            grade: grade.trim(),
            studentNumber: studentNumber.trim(),
            studentId: studentId.trim() || undefined,
            advisorName: advisorName.trim() || undefined,
            subject: subject.trim(),
          };

    if (isEquipment) {
      const dur = calculateDurationDays(borrowDateTime, returnDateTime);
      if (!purpose.trim() || !location.trim() || dur <= 0) {
        setError('กรุณาตรวจสอบวัตถุประสงค์ สถานที่ และวัน-เวลายืมคืนให้ถูกต้อง');
        return;
      }
      if (items.length === 0) {
        setError('ต้องมีรายการอุปกรณ์อย่างน้อย 1 รายการ');
        return;
      }
      const nextReq: EquipmentRequest = {
        ...request,
        academicYear,
        status,
        equipmentGroup,
        requester: updatedRequester,
        purpose: purpose.trim(),
        location: location.trim(),
        borrowDateTime,
        returnDateTime,
        durationDays: dur,
        items,
      };
      setSaving(true);
      try {
        await Promise.resolve(onSave(nextReq));
      } finally {
        setSaving(false);
      }
    } else {
      if (!activityName.trim() || slots.length === 0) {
        setError('กรุณากรอกชื่อกิจกรรมและกำหนดช่วงเวลาอย่างน้อย 1 ช่วง');
        return;
      }
      const chosenStudio = studios.find((s) => s.id === studioId);
      const nextReq: StudioRequest = {
        ...request,
        academicYear,
        status,
        studioId: studioId || undefined,
        studioName: chosenStudio?.name || (!studioId ? undefined : request.studioName),
        requester: updatedRequester,
        activityName: activityName.trim(),
        attendeeCount: Math.max(1, attendeeCount),
        startDateTime: slots[0].startDateTime,
        endDateTime: slots[0].endDateTime,
        timeSlots: slots,
        coordinatorName: coordinatorName.trim(),
        coordinatorPhone: coordinatorPhone.trim(),
      };
      setSaving(true);
      try {
        await Promise.resolve(onSave(nextReq));
      } finally {
        setSaving(false);
      }
    }
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`แก้ไขคำร้อง ${request.docNumber}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 bg-[#0F294A] text-white flex items-center justify-between gap-4 shrink-0">
          <div>
            <div className="text-xs text-sky-200 tabular-nums">
              แก้ไขข้อมูลคำร้อง · {request.docNumber}
            </div>
            <h2 className="font-display text-base font-bold mt-0.5">
              {isEquipment
                ? 'แก้ไขคำร้องขอยืมอุปกรณ์ (ศน.ศส.01)'
                : 'แก้ไขคำร้องขอใช้ห้องสตูดิโอ (ศน.ศส.02)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างแก้ไขคำร้อง"
            className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Status & Academic Year */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-status" className="block text-xs font-semibold text-slate-700 mb-1">
                สถานะคำร้อง
              </label>
              <select
                id="edit-status"
                value={status}
                disabled={!canChangeStatus}
                onChange={(e) => setStatus(e.target.value as RequestStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
              >
                {(isEquipment ? EQUIPMENT_STATUSES : STUDIO_STATUSES).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-year" className="block text-xs font-semibold text-slate-700 mb-1">
                ปีการศึกษา
              </label>
              <select
                id="edit-year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums"
              >
                {academicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    ปีการศึกษา {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Requester Details */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-semibold text-[#0F294A]">ข้อมูลผู้ขอใช้</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-name" className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อ-นามสกุล
                </label>
                <input
                  id="edit-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="edit-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  เบอร์โทรศัพท์
                </label>
                <input
                  id="edit-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white tabular-nums"
                />
              </div>

              {request.requester.type === 'teacher' ? (
                <>
                  <div>
                    <label htmlFor="edit-pos" className="block text-xs font-medium text-slate-700 mb-1">
                      ตำแหน่ง
                    </label>
                    <input
                      id="edit-pos"
                      type="text"
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="edit-dept" className="block text-xs font-medium text-slate-700">
                      กลุ่มสาระฯ / กลุ่มงาน
                    </label>
                    <select
                      id="edit-dept"
                      value={deptSelect}
                      onChange={(e) => setDeptSelect(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {TEACHER_DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                      <option value={OTHER_DEPARTMENT_VALUE}>อื่นๆ (ระบุเอง)</option>
                    </select>
                    {deptSelect === OTHER_DEPARTMENT_VALUE && (
                      <input
                        type="text"
                        value={customDept}
                        onChange={(e) => setCustomDept(e.target.value)}
                        placeholder="ระบุกลุ่มงาน..."
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="edit-grade" className="block text-xs font-medium text-slate-700 mb-1">
                        ชั้น/ห้อง
                      </label>
                      <input
                        id="edit-grade"
                        type="text"
                        value={grade}
                        onChange={(e) => setGrade(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-no" className="block text-xs font-medium text-slate-700 mb-1">
                        เลขที่
                      </label>
                      <input
                        id="edit-no"
                        type="text"
                        value={studentNumber}
                        onChange={(e) => setStudentNumber(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-sid" className="block text-xs font-medium text-slate-700 mb-1">
                        เลขประจำตัว
                      </label>
                      <input
                        id="edit-sid"
                        type="text"
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="edit-subj" className="block text-xs font-medium text-slate-700 mb-1">
                      วิชาที่เกี่ยวข้อง
                    </label>
                    <input
                      id="edit-subj"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="edit-advisor" className="block text-xs font-medium text-slate-700 mb-1">
                      ครูที่ปรึกษากิจกรรม (ถ้ามี)
                    </label>
                    <input
                      id="edit-advisor"
                      type="text"
                      value={advisorName}
                      onChange={(e) => setAdvisorName(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Type-specific details */}
          {isEquipment ? (
            <div className="space-y-4">
              <div>
                <label htmlFor="edit-eq-group" className="block text-xs font-semibold text-slate-700 mb-1">
                  หมวดหมู่กลุ่มงานคำร้อง (สายอนุมัติ)
                </label>
                <select
                  id="edit-eq-group"
                  value={equipmentGroup}
                  onChange={(e) => setEquipmentGroup(e.target.value as HeadUnit)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="media_head">
                    {EQUIPMENT_GROUP_LABELS.media_head} ({getHeadUnitLabel('media_head')})
                  </option>
                  <option value="av_head">
                    {EQUIPMENT_GROUP_LABELS.av_head} ({getHeadUnitLabel('av_head')})
                  </option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-purpose" className="block text-xs font-semibold text-slate-700 mb-1">
                  วัตถุประสงค์ที่ยืม
                </label>
                <input
                  id="edit-purpose"
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-location" className="block text-xs font-semibold text-slate-700 mb-1">
                  สถานที่ใช้งาน
                </label>
                <input
                  id="edit-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ThaiDateTimeInput
                  id="edit-borrow"
                  label="วันที่-เวลายืม"
                  value={borrowDateTime}
                  onChange={setBorrowDateTime}
                  required
                />
                <ThaiDateTimeInput
                  id="edit-return"
                  label="วันที่-เวลาส่งคืน"
                  value={returnDateTime}
                  onChange={setReturnDateTime}
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">รายการอุปกรณ์</span>
                  <button
                    type="button"
                    onClick={() => {
                      const firstEq = selectableInventory[0] || inventory[0];
                      if (!firstEq) return;
                      setItems((prev) => [
                        ...prev,
                        {
                          equipmentId: firstEq.id,
                          equipmentCode: firstEq.code,
                          equipmentName: firstEq.name,
                          unit: firstEq.unit,
                          quantity: 1,
                          note: '',
                        },
                      ]);
                    }}
                    className="text-xs font-medium text-[#1D63B8] hover:text-[#0F294A] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มอุปกรณ์
                  </button>
                </div>
                <div className="space-y-2">
                  {items.map((line, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={line.equipmentId}
                        onChange={(e) => {
                          const found = inventory.find((eq) => eq.id === e.target.value);
                          if (!found) return;
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? {
                                    ...it,
                                    equipmentId: found.id,
                                    equipmentCode: found.code,
                                    equipmentName: found.name,
                                    unit: found.unit,
                                  }
                                : it
                            )
                          );
                        }}
                        className="col-span-7 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {selectableInventory.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            [{eq.code}] {eq.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? { ...it, quantity: Math.max(1, Number(e.target.value) || 1) }
                                : it
                            )
                          )
                        }
                        className="col-span-3 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={items.length === 1}
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`ลบรายการอุปกรณ์ที่ ${idx + 1}`}
                        className="col-span-2 flex justify-center p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {selectableStudios.length > 0 && (
                <div>
                  <label htmlFor="edit-studio-room" className="block text-xs font-semibold text-slate-700 mb-1">
                    ห้องสตูดิโอที่ขอใช้
                  </label>
                  <select
                    id="edit-studio-room"
                    value={studioId}
                    onChange={(e) => setStudioId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- ห้องสตูดิโอหลัก --</option>
                    {selectableStudios.map((room) => (
                      <option key={room.id} value={room.id}>
                        [{room.code}] {room.name} (ความจุ {room.capacity} คน)
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label htmlFor="edit-activity" className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อกิจกรรม
                  </label>
                  <input
                    id="edit-activity"
                    type="text"
                    value={activityName}
                    onChange={(e) => setActivityName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor="edit-attendees" className="block text-xs font-semibold text-slate-700 mb-1">
                    ผู้เข้าร่วม (คน)
                  </label>
                  <input
                    id="edit-attendees"
                    type="number"
                    min={1}
                    value={attendeeCount}
                    onChange={(e) => setAttendeeCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">วันและช่วงเวลากิจกรรม</span>
                  <button
                    type="button"
                    onClick={() => {
                      const last = slots[slots.length - 1];
                      setSlots((prev) => [
                        ...prev,
                        {
                          startDateTime: last?.startDateTime || '2026-12-18T10:00',
                          endDateTime: last?.endDateTime || '2026-12-18T12:00',
                        },
                      ]);
                    }}
                    className="text-xs font-medium text-[#1D63B8] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มช่วงเวลา
                  </button>
                </div>
                {slots.map((slot, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span>ช่วงเวลาที่ {i + 1}</span>
                      {slots.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSlots((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-red-600 hover:underline cursor-pointer"
                        >
                          ลบ
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <ThaiDateTimeInput
                        id={`edit-slot-s-${i}`}
                        label="เริ่มต้น"
                        value={slot.startDateTime}
                        onChange={(val) =>
                          setSlots((prev) =>
                            prev.map((s, idx) => (idx === i ? { ...s, startDateTime: val } : s))
                          )
                        }
                      />
                      <ThaiDateTimeInput
                        id={`edit-slot-e-${i}`}
                        label="สิ้นสุด"
                        value={slot.endDateTime}
                        onChange={(val) =>
                          setSlots((prev) =>
                            prev.map((s, idx) => (idx === i ? { ...s, endDateTime: val } : s))
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-coord" className="block text-xs font-medium text-slate-700 mb-1">
                    ผู้ประสานงาน
                  </label>
                  <input
                    id="edit-coord"
                    type="text"
                    value={coordinatorName}
                    onChange={(e) => setCoordinatorName(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="edit-coord-p" className="block text-xs font-medium text-slate-700 mb-1">
                    เบอร์โทรผู้ประสานงาน
                  </label>
                  <input
                    id="edit-coord-p"
                    type="text"
                    value={coordinatorPhone}
                    onChange={(e) => setCoordinatorPhone(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium bg-[#0F294A] hover:bg-[#163A66] disabled:opacity-60 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
