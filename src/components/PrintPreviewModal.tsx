import { motion } from 'framer-motion';
import { Printer, X } from 'lucide-react';
import type { ServiceRequest, SignatureSize, SystemSettings } from '../types';
import {
  formatThaiDateFull,
  formatTimeRange,
  formatThaiDateTime,
  getEquipmentGroupLabel,
  getHeadUnitLabel,
  getSignatureSizeClasses,
  getStudioSlots,
  resolveSignatureRenderState,
  type SignatureRenderState,
} from '../utils/workflow';
import { SchoolCrest } from './SchoolCrest';

interface PrintPreviewModalProps {
  request: ServiceRequest;
  settings: SystemSettings;
  currentUserEmail?: string;
  currentUserSignatureUrl?: string;
  currentUserSignatureSize?: SignatureSize;
  onClose: () => void;
}

function formatPositionTitle(rawTitle: string): string {
  const trimmed = rawTitle.trim();
  if (!trimmed) return 'ตำแหน่ง ...................................';
  return trimmed.startsWith('ตำแหน่ง') ? trimmed : `ตำแหน่ง ${trimmed}`;
}

function SignatureSlot({
  state,
  pendingText = 'ลงชื่อ ........................................',
  roleSuffix,
  compact = false,
}: {
  state: SignatureRenderState;
  pendingText?: string;
  roleSuffix?: string;
  compact?: boolean;
}) {
  const slotHeight = roleSuffix
    ? 'min-h-[44px]'
    : compact
      ? 'min-h-[40px]'
      : 'min-h-[48px]';

  if (state.mode === 'image' && state.signatureUrl) {
    return (
      <div
        className={`${slotHeight} flex items-end justify-center gap-1.5 overflow-hidden px-1`}
      >
        {roleSuffix && <span className="shrink-0 leading-none pb-0.5">ลงชื่อ</span>}
        <img
          src={state.signatureUrl}
          alt={state.printedName ? `ลายเซ็น ${state.printedName}` : 'ลายเซ็นผู้ลงนาม'}
          referrerPolicy="no-referrer"
          className={`${getSignatureSizeClasses(
            state.signatureSize
          )} w-auto object-contain select-none`}
        />
        {roleSuffix && <span className="shrink-0 leading-none pb-0.5">{roleSuffix}</span>}
      </div>
    );
  }

  if (state.mode === 'name' && state.printedName) {
    return (
      <div className={`${slotHeight} flex items-end justify-center px-1 pb-0.5`}>
        <span className="font-medium text-slate-950 break-words leading-snug text-center">
          {roleSuffix ? `ลงชื่อ ${state.printedName} ${roleSuffix}` : state.printedName}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`${slotHeight} flex items-end justify-center pb-0.5 text-slate-800 whitespace-nowrap`}
    >
      <span>{pendingText}</span>
    </div>
  );
}

export function PrintPreviewModal({
  request,
  settings,
  currentUserEmail = '',
  currentUserSignatureUrl,
  currentUserSignatureSize,
  onClose,
}: PrintPreviewModalProps) {
  const isEquipment = request.type === 'equipment';
  const assignedUnit =
    request.staffReview?.assignedHeadUnit ||
    (isEquipment ? request.equipmentGroup || 'media_head' : 'media_head');
  const defaultHeadName =
    assignedUnit === 'av_head' ? settings.avHeadName : settings.mediaHeadName;
  const defaultHeadTitle =
    assignedUnit === 'av_head' ? settings.avHeadTitle : settings.mediaHeadTitle;

  const headName = request.headApproval?.approvedBy || defaultHeadName;
  const headTitle = request.headApproval?.approverTitle || defaultHeadTitle;

  const requesterSigState = resolveSignatureRenderState({
    hasActed: true,
    snapUrl: request.requesterSignatureUrl,
    snapSize: request.requesterSignatureSize,
    signerName: request.requester.fullName,
    actorEmail: request.createdByEmail,
    currentUserEmail,
    currentUserSignatureUrl,
    currentUserSignatureSize,
  });

  const staffDisplayName = request.staffReview?.reviewedBy || settings.staffOfficerName;
  const staffSigState = resolveSignatureRenderState({
    hasActed: Boolean(request.staffReview),
    snapUrl: request.staffReview?.signatureDataUrl,
    snapSize: request.staffReview?.signatureSize,
    signerName: staffDisplayName,
    actorEmail: request.staffReview?.reviewedByEmail,
    currentUserEmail,
    currentUserSignatureUrl,
    currentUserSignatureSize,
  });

  const headSigState = resolveSignatureRenderState({
    hasActed: Boolean(request.headApproval),
    snapUrl: request.headApproval?.signatureDataUrl,
    snapSize: request.headApproval?.signatureSize,
    signerName: headName,
    actorEmail: request.headApproval?.approvedByEmail,
    currentUserEmail,
    currentUserSignatureUrl,
    currentUserSignatureSize,
  });

  const returnStaffName =
    isEquipment ? request.returnInfo?.staffCheckedBy || settings.staffOfficerName : '';
  const returnStaffSigState = isEquipment
    ? resolveSignatureRenderState({
        hasActed: Boolean(request.returnInfo?.staffCheckedBy),
        snapUrl: request.returnInfo?.staffSignatureDataUrl,
        snapSize: request.returnInfo?.staffSignatureSize,
        signerName: returnStaffName,
        actorEmail: request.returnInfo?.staffCheckedByEmail,
        currentUserEmail,
        currentUserSignatureUrl,
        currentUserSignatureSize,
      })
    : { mode: 'pending' as const, signatureSize: 'md' as const };

  const returnHeadName = isEquipment
    ? request.returnInfo?.headAcknowledgedBy || headName
    : '';
  const returnHeadSigState = isEquipment
    ? resolveSignatureRenderState({
        hasActed: Boolean(request.returnInfo?.headAcknowledgedBy),
        snapUrl: request.returnInfo?.headSignatureDataUrl,
        snapSize: request.returnInfo?.headSignatureSize,
        signerName: returnHeadName,
        actorEmail: request.returnInfo?.headAcknowledgedByEmail,
        currentUserEmail,
        currentUserSignatureUrl,
        currentUserSignatureSize,
      })
    : { mode: 'pending' as const, signatureSize: 'md' as const };

  const staffDisplayTitle =
    request.staffReview?.reviewedByTitle || settings.staffOfficerTitle || 'เจ้าหน้าที่สื่อและโสตฯ';
  const returnStaffTitle =
    (isEquipment ? request.returnInfo?.staffCheckedByTitle : undefined) ||
    settings.staffOfficerTitle ||
    'เจ้าหน้าที่สื่อและโสตฯ';
  const returnHeadTitle =
    (isEquipment ? request.returnInfo?.headAcknowledgedTitle : undefined) ||
    headTitle ||
    getHeadUnitLabel(assignedUnit);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`ตัวอย่างเอกสารก่อนพิมพ์ ${request.docNumber}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="print-only-root fixed inset-0 z-50 bg-slate-900/65 flex flex-col items-center p-2 sm:p-5 overflow-hidden print:p-0 print:m-0 print:bg-white print:overflow-visible print:static"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 4 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="w-full max-w-[210mm] max-h-full flex flex-col rounded-xl overflow-hidden shadow-2xl print-only-root print:rounded-none print:shadow-none print:max-h-none print:overflow-visible print:p-0 print:m-0"
      >
        {/* Modal Control Bar (hidden on print) */}
        <div className="no-print w-full bg-[#0F294A] text-white px-5 py-3 flex items-center justify-between gap-4 shrink-0">
          <div className="text-sm font-medium truncate">
            ตัวอย่างเอกสารราชการขนาด A4 · <span className="tabular-nums">{request.docNumber}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-1.5 bg-white text-[#0F294A] hover:bg-sky-50 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
            >
              <Printer className="w-4 h-4" />
              <span>สั่งพิมพ์ / บันทึก PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างตัวอย่างเอกสาร"
              className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable A4 Official Document Sheet */}
        <div className="flex-1 overflow-y-auto bg-slate-100 sm:p-4 print-only-root print:p-0 print:m-0 print:bg-white print:overflow-visible">
          <div className="print-a4-sheet w-full bg-white text-black shadow-md px-6 sm:px-8 py-5 font-[Sarabun,sans-serif] text-[13.5px] leading-[1.38] print:p-0 print:m-0 print:shadow-none print:border-0">
            {/* Official School Header */}
            <div className="flex items-start justify-between gap-4 pb-2 border-b-2 border-slate-900 break-inside-avoid print-break-avoid">
              <div className="flex items-center gap-3">
                <SchoolCrest className="w-12 h-12 shrink-0" logoUrl={settings.logoDataUrl} />
                <div>
                  <div className="text-[15.5px] font-bold text-slate-950 leading-tight">
                    {settings.schoolName}
                  </div>
                  <div className="text-[12.5px] font-medium text-slate-700 leading-snug">
                    {settings.centerName}
                  </div>
                  <div className="text-[14px] font-bold text-slate-950 mt-0.5 leading-snug">
                    {isEquipment
                      ? 'ใบคำร้องขอยืมอุปกรณ์สื่อเทคโนโลยีและโสตทัศนศึกษา (แบบ ศน.ศส.01)'
                      : 'ใบคำร้องขอใช้ห้องสตูดิโอ ศูนย์พัฒนาสื่อฯ (แบบ ศน.ศส.02)'}
                  </div>
                </div>
              </div>

              <div className="text-right text-[11px] leading-tight shrink-0 border border-slate-800 px-2.5 py-1.5 rounded">
                <div className="font-semibold text-slate-700">
                  เลขที่เอกสาร · ปีการศึกษา {request.academicYear}
                </div>
                <div className="text-[13px] font-bold text-slate-950 tabular-nums mt-0.5">
                  {request.docNumber}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                  วันที่ {formatThaiDateFull(request.createdAt)}
                </div>
              </div>
            </div>

            {/* Section 1: Requester Details */}
            <div className="mt-2.5 space-y-1 break-inside-avoid print-break-avoid">
              <div className="text-[14px] font-bold text-slate-950">
                ส่วนที่ 1 ข้อมูลผู้ขอใช้บริการ
              </div>
              <div className="grid grid-cols-2 gap-x-5 gap-y-0.5 text-[13.5px] leading-[1.35] pl-1.5">
                <div>
                  <span className="font-semibold">ชื่อ-นามสกุล:</span> {request.requester.fullName}
                </div>
                <div>
                  <span className="font-semibold">สถานะ:</span>{' '}
                  {request.requester.type === 'teacher' ? 'ครู / บุคลากร' : 'นักเรียน'}
                </div>
                {request.requester.type === 'teacher' ? (
                  <>
                    <div>
                      <span className="font-semibold">ตำแหน่ง:</span>{' '}
                      {request.requester.position || '-'}
                    </div>
                    <div>
                      <span className="font-semibold">กลุ่มสาระฯ / กลุ่มงาน:</span>{' '}
                      {request.requester.department || '-'}
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span className="font-semibold">ชั้น / เลขที่:</span> ชั้น{' '}
                      {request.requester.grade || '-'} เลขที่{' '}
                      {request.requester.studentNumber || '-'}
                      {request.requester.studentId && (
                        <span className="tabular-nums"> (รหัส {request.requester.studentId})</span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold">วิชาที่เกี่ยวข้อง:</span>{' '}
                      {request.requester.subject || '-'}
                    </div>
                    {request.requester.advisorName && (
                      <div className="col-span-2">
                        <span className="font-semibold">ครูที่ปรึกษากิจกรรม:</span>{' '}
                        {request.requester.advisorName}
                      </div>
                    )}
                  </>
                )}
                <div className="tabular-nums">
                  <span className="font-semibold">เบอร์โทรศัพท์:</span> {request.requester.phone}
                </div>
                <div>
                  <span className="font-semibold">อีเมลสถาบัน:</span> {request.createdByEmail}
                </div>
              </div>
            </div>

            {/* Section 2: Request Details */}
            {isEquipment ? (
              <div className="mt-2.5 space-y-1.5">
                <div className="text-[14px] font-bold text-slate-950">
                  ส่วนที่ 2 รายละเอียดการขอยืมและรายการอุปกรณ์
                </div>
                <div className="grid grid-cols-2 gap-x-5 gap-y-0.5 text-[13.5px] leading-[1.35] pl-1.5 break-inside-avoid print-break-avoid">
                  <div className="col-span-2">
                    <span className="font-semibold">หมวดหมู่คำร้อง:</span>{' '}
                    {getEquipmentGroupLabel(assignedUnit)} ({headTitle || getHeadUnitLabel(assignedUnit)})
                  </div>
                  <div className="col-span-2">
                    <span className="font-semibold">วัตถุประสงค์ที่ยืม:</span> {request.purpose}
                  </div>
                  <div className="col-span-2">
                    <span className="font-semibold">สถานที่ใช้งาน:</span> {request.location}
                  </div>
                  <div className="tabular-nums">
                    <span className="font-semibold">วันที่-เวลายืม:</span>{' '}
                    {formatThaiDateTime(request.borrowDateTime)}
                  </div>
                  <div className="tabular-nums">
                    <span className="font-semibold">วันที่-เวลาส่งคืน:</span>{' '}
                    {formatThaiDateTime(request.returnDateTime)} (รวม {request.durationDays} วัน)
                  </div>
                </div>

                <table className="w-full border-collapse border border-slate-800 text-[13px] leading-[1.3] mt-1">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-800 py-1 px-2 text-center w-12">
                        ลำดับ
                      </th>
                      <th className="border border-slate-800 py-1 px-2 text-left w-24">
                        รหัสอุปกรณ์
                      </th>
                      <th className="border border-slate-800 py-1 px-2 text-left">
                        ชื่อรายการอุปกรณ์
                      </th>
                      <th className="border border-slate-800 py-1 px-2 text-center w-20">
                        จำนวน
                      </th>
                      <th className="border border-slate-800 py-1 px-2 text-left w-32">
                        หมายเหตุ
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {request.items.map((item, idx) => (
                      <tr
                        key={`${item.equipmentId}-${idx}`}
                        className="break-inside-avoid print-break-avoid"
                      >
                        <td className="border border-slate-800 py-0.5 px-2 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-800 py-0.5 px-2 tabular-nums">
                          {item.equipmentCode}
                        </td>
                        <td className="border border-slate-800 py-0.5 px-2">
                          {item.equipmentName}
                        </td>
                        <td className="border border-slate-800 py-0.5 px-2 text-center tabular-nums">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="border border-slate-800 py-0.5 px-2">{item.note || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="px-2.5 py-1.5 border border-slate-400 text-[12.5px] text-slate-800 leading-[1.35] break-inside-avoid print-break-avoid">
                  <span className="font-semibold">คำรับรองผู้ยืม:</span>{' '}
                  {settings.equipmentTermsText}
                </div>
              </div>
            ) : (
              <div className="mt-2.5 space-y-1.5">
                <div className="text-[14px] font-bold text-slate-950">
                  ส่วนที่ 2 รายละเอียดการขอใช้ห้องสตูดิโอ
                </div>
                <div className="border border-slate-800 px-3 py-2 space-y-1 text-[13.5px] leading-[1.35] break-inside-avoid print-break-avoid">
                  <div>
                    <span className="font-semibold">ห้องสตูดิโอที่ขอใช้:</span>{' '}
                    {request.studioName || 'ห้องสตูดิโอ ศูนย์พัฒนาสื่อฯ'}
                  </div>
                  <div>
                    <span className="font-semibold">ชื่อกิจกรรม / รายการที่ผลิต:</span>{' '}
                    {request.activityName}
                  </div>
                  <div className="grid grid-cols-2 gap-x-5 gap-y-1">
                    <div className="col-span-2 space-y-0.5 tabular-nums">
                      <span className="font-semibold">วัน-เวลาที่ขอใช้:</span>
                      {getStudioSlots(request).map((slot, i) => (
                        <div key={i} className="pl-2">
                          {getStudioSlots(request).length > 1 ? `${i + 1}. ` : ''}
                          วันที่ {formatThaiDateFull(slot.startDateTime)} เวลา{' '}
                          {formatTimeRange(slot.startDateTime, slot.endDateTime)}
                        </div>
                      ))}
                    </div>
                    <div className="tabular-nums">
                      <span className="font-semibold">จำนวนผู้เข้าร่วม:</span>{' '}
                      {request.attendeeCount} คน
                    </div>
                    <div>
                      <span className="font-semibold">วิชาที่เกี่ยวข้อง:</span>{' '}
                      {request.subject || request.requester.subject || '-'}
                    </div>
                    <div>
                      <span className="font-semibold">ผู้ติดต่อประสานงาน:</span>{' '}
                      {request.coordinatorName}
                    </div>
                    <div className="tabular-nums">
                      <span className="font-semibold">เบอร์โทรผู้ประสานงาน:</span>{' '}
                      {request.coordinatorPhone}
                    </div>
                  </div>
                </div>

                <div className="px-2.5 py-1.5 border border-slate-400 text-[12.5px] text-slate-800 leading-[1.35] break-inside-avoid print-break-avoid">
                  {settings.studioNoticeText.startsWith('ข้อปฏิบัติ') ? (
                    settings.studioNoticeText
                  ) : (
                    <>
                      <span className="font-semibold">ข้อปฏิบัติการใช้ห้องสตูดิโอ:</span>{' '}
                      {settings.studioNoticeText}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Section 3: Signatures (Requester, Staff Check, Head Approval) */}
            <div className="mt-2.5 grid grid-cols-3 gap-2.5 text-[12.5px] leading-[1.35] break-inside-avoid print-break-avoid">
              {/* Requester Signature */}
              <div className="border border-slate-800 p-2.5 flex flex-col justify-between min-h-[144px] break-inside-avoid print-break-avoid">
                <div className="font-bold text-center border-b border-slate-300 pb-1">
                  1. ผู้ขอใช้บริการ
                </div>
                <div className="text-center space-y-0.5 my-1">
                  <SignatureSlot state={requesterSigState} />
                  <div>({request.requester.fullName})</div>
                  <div className="text-[11px] text-slate-600 tabular-nums">
                    วันที่ {formatThaiDateTime(request.createdAt)}
                  </div>
                </div>
              </div>

              {/* Staff Review */}
              <div className="border border-slate-800 p-2.5 flex flex-col justify-between min-h-[144px] break-inside-avoid print-break-avoid">
                <div className="font-bold text-center border-b border-slate-300 pb-1">
                  2. ผลการตรวจสอบเจ้าหน้าที่ฯ
                </div>
                <div className="space-y-0.5 text-[12.5px] my-1">
                  <div>
                    [ {request.staffReview?.decision === 'forwarded' ? '✓' : ' '} ]{' '}
                    ตรวจสอบแล้วพร้อมให้บริการ
                  </div>
                  <div>
                    [ {request.staffReview?.decision === 'rejected' ? '✓' : ' '} ]{' '}
                    ไม่สามารถให้บริการได้
                  </div>
                  <div className="text-[11.5px] text-slate-700">
                    หมายเหตุ: {request.staffReview?.note || '............................'}
                  </div>
                </div>
                <div className="text-center space-y-0.5 pt-0.5">
                  <SignatureSlot state={staffSigState} compact />
                  <div>({staffDisplayName || '...................................'})</div>
                  <div className="text-[11px] text-slate-600">{staffDisplayTitle}</div>
                  <div className="text-[11px] text-slate-600 tabular-nums">
                    {request.staffReview?.reviewedAt
                      ? `วันที่ ${formatThaiDateTime(request.staffReview.reviewedAt)}`
                      : 'วันที่ ......./......./....... เวลา ....... น.'}
                  </div>
                </div>
              </div>

              {/* Head Approval */}
              <div className="border border-slate-800 p-2.5 flex flex-col justify-between min-h-[144px] break-inside-avoid print-break-avoid">
                <div className="font-bold text-center border-b border-slate-300 pb-1">
                  3. คำสั่งหัวหน้างานฯ ผู้อนุมัติ
                </div>
                <div className="space-y-0.5 text-[12.5px] my-1">
                  <div className="flex items-center gap-3">
                    <span>
                      [ {request.headApproval?.decision === 'approved' ? '✓' : ' '} ] อนุญาต
                    </span>
                    <span>
                      [ {request.headApproval?.decision === 'rejected' ? '✓' : ' '} ] ไม่อนุญาต
                    </span>
                  </div>
                  <div className="text-[11.5px] text-slate-700">
                    ความเห็น: {request.headApproval?.comment || '............................'}
                  </div>
                </div>
                <div className="text-center space-y-0.5 pt-0.5">
                  <SignatureSlot state={headSigState} compact />
                  <div>({headName || '...................................'})</div>
                  <div className="text-[11px] text-slate-600">{headTitle}</div>
                  <div className="text-[11px] text-slate-600 tabular-nums">
                    {request.headApproval?.approvedAt
                      ? `วันที่ ${formatThaiDateTime(request.headApproval.approvedAt)}`
                      : 'วันที่ ......./......./....... เวลา ....... น.'}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 4: Equipment Return Inspection Record (Form 01 Only) */}
            {isEquipment && (
              <div className="mt-2.5 border border-slate-800 px-3 py-2 space-y-1.5 text-[13px] leading-[1.35] break-inside-avoid print-break-avoid">
                <div className="text-[14px] font-bold text-slate-950 border-b border-slate-300 pb-1">
                  ส่วนที่ 4 บันทึกการตรวจรับคืนอุปกรณ์ (สำหรับเจ้าหน้าที่และหัวหน้างานฯ)
                </div>

                <div className="flex flex-wrap items-center gap-6">
                  <span className="font-semibold">ผลการตรวจรับคืน:</span>
                  <span>
                    [ {request.returnInfo?.condition === 'complete' ? '✓' : ' '} ]{' '}
                    ครบถ้วนสมบูรณ์ตามรายการ
                  </span>
                  <span>
                    [ {request.returnInfo?.condition === 'incomplete' ? '✓' : ' '} ] ไม่ครบถ้วน /
                    ชำรุด
                  </span>
                </div>

                <div>
                  <span className="font-semibold">หมายเหตุการตรวจรับคืน:</span>{' '}
                  {request.returnInfo?.staffNote ||
                    '..............................................................................................'}
                </div>

                <div className="grid grid-cols-2 gap-5 pt-0.5 text-[12.5px] leading-[1.35] break-inside-avoid print-break-avoid">
                  <div className="text-center space-y-0.5 break-inside-avoid print-break-avoid">
                    <SignatureSlot
                      state={returnStaffSigState}
                      pendingText="ลงชื่อ ....................................... ผู้ตรวจรับคืน"
                      roleSuffix="ผู้ตรวจรับคืน"
                      compact
                    />
                    <div>
                      (
                      {request.returnInfo?.staffCheckedBy ||
                        settings.staffOfficerName ||
                        '...................................'}
                      )
                    </div>
                    <div className="text-[12px] text-slate-700">
                      {formatPositionTitle(returnStaffTitle)}
                    </div>
                    <div className="text-[11.5px] text-slate-600 tabular-nums">
                      {request.returnInfo?.staffCheckedAt
                        ? `วันที่ ${formatThaiDateTime(request.returnInfo.staffCheckedAt)}`
                        : 'วันที่ ......./......./....... เวลา ....... น.'}
                    </div>
                  </div>

                  <div className="text-center space-y-0.5 break-inside-avoid print-break-avoid">
                    <SignatureSlot
                      state={returnHeadSigState}
                      pendingText="ลงชื่อ ....................................... ผู้รับทราบการคืน"
                      roleSuffix="ผู้รับทราบการคืน"
                      compact
                    />
                    <div>
                      (
                      {request.returnInfo?.headAcknowledgedBy ||
                        headName ||
                        '...................................'}
                      )
                    </div>
                    <div className="text-[12px] text-slate-700">
                      {formatPositionTitle(returnHeadTitle)}
                    </div>
                    <div className="text-[11.5px] text-slate-600 tabular-nums">
                      {request.returnInfo?.headAcknowledgedAt
                        ? `วันที่ ${formatThaiDateTime(request.returnInfo.headAcknowledgedAt)}`
                        : 'วันที่ ......./......./....... เวลา ....... น.'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
