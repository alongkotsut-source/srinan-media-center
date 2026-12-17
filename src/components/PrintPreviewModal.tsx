import { Printer, X } from 'lucide-react';
import type { ServiceRequest, SystemSettings } from '../types';
import {
  formatThaiDateFull,
  formatThaiDateTime,
  formatTimeRange,
  getHeadUnitLabel,
  getStudioSlots,
} from '../utils/workflow';
import { SchoolCrest } from './SchoolCrest';

interface PrintPreviewModalProps {
  request: ServiceRequest;
  settings: SystemSettings;
  onClose: () => void;
}

export function PrintPreviewModal({ request, settings, onClose }: PrintPreviewModalProps) {
  const isEquipment = request.type === 'equipment';
  const assignedUnit = request.staffReview?.assignedHeadUnit || 'media_head';
  const defaultHeadName =
    assignedUnit === 'av_head' ? settings.avHeadName : settings.mediaHeadName;
  const defaultHeadTitle =
    assignedUnit === 'av_head' ? settings.avHeadTitle : settings.mediaHeadTitle;

  const headName = request.headApproval?.approvedBy || defaultHeadName;
  const headTitle = request.headApproval?.approverTitle || defaultHeadTitle;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`ตัวอย่างเอกสารก่อนพิมพ์ ${request.docNumber}`}
      className="print-only-root fixed inset-0 z-50 bg-slate-900/65 flex flex-col items-center p-2 sm:p-5 overflow-hidden"
    >
      <div className="w-full max-w-[210mm] max-h-full flex flex-col rounded-xl overflow-hidden shadow-2xl print-only-root">
        {/* Modal Control Bar (hidden on print) */}
        <div className="no-print w-full bg-[#0F294A] text-white px-5 py-3 flex items-center justify-between gap-4 shrink-0">
          <div className="text-sm font-medium truncate">
            ตัวอย่างเอกสารราชการขนาด A4 · <span className="tabular-nums">{request.docNumber}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-1.5 bg-white text-[#0F294A] hover:bg-sky-50 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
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
        <div className="flex-1 overflow-y-auto bg-slate-100 sm:p-4 print-only-root">
          <div className="print-a4-sheet w-full bg-white text-black shadow-md px-8 sm:px-12 py-9 font-sans text-[14px] leading-relaxed">
        {/* Official School Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-slate-900">
          <div className="flex items-center gap-3.5">
            <SchoolCrest className="w-14 h-14 shrink-0" logoUrl={settings.logoDataUrl} />
            <div>
              <div className="text-lg font-bold text-slate-950 leading-tight">
                {settings.schoolName}
              </div>
              <div className="text-xs font-medium text-slate-700 mt-0.5">
                {settings.centerName}
              </div>
              <div className="text-sm font-bold text-slate-950 mt-1">
                {isEquipment
                  ? 'ใบคำร้องขอยืมอุปกรณ์สื่อเทคโนโลยีและโสตทัศนศึกษา (แบบ ศน.ศส.01)'
                  : 'ใบคำร้องขอใช้ห้องสตูดิโอ ศูนย์พัฒนาสื่อฯ (แบบ ศน.ศส.02)'}
              </div>
            </div>
          </div>

          <div className="text-right text-xs shrink-0 border border-slate-800 px-3 py-2 rounded">
            <div className="font-semibold text-slate-700">
              เลขที่เอกสาร · ปีการศึกษา {request.academicYear}
            </div>
            <div className="text-sm font-bold text-slate-950 tabular-nums mt-0.5">
              {request.docNumber}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
              วันที่ {formatThaiDateFull(request.createdAt)}
            </div>
          </div>
        </div>

        {/* Section 1: Requester Details */}
        <div className="mt-5 space-y-2">
          <div className="font-bold text-slate-950">ส่วนที่ 1 ข้อมูลผู้ขอใช้บริการ</div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13.5px] pl-2">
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
                  <span className="font-semibold">ตำแหน่ง:</span> {request.requester.position || '-'}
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
                  {request.requester.grade || '-'} เลขที่ {request.requester.studentNumber || '-'}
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
          <div className="mt-5 space-y-3">
            <div className="font-bold text-slate-950">ส่วนที่ 2 รายละเอียดการขอยืมและรายการอุปกรณ์</div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13.5px] pl-2">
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

            <table className="w-full border-collapse border border-slate-800 text-[13px] mt-2">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-800 py-1.5 px-2 text-center w-12">ลำดับ</th>
                  <th className="border border-slate-800 py-1.5 px-2 text-left w-24">รหัสอุปกรณ์</th>
                  <th className="border border-slate-800 py-1.5 px-2 text-left">ชื่อรายการอุปกรณ์</th>
                  <th className="border border-slate-800 py-1.5 px-2 text-center w-20">จำนวน</th>
                  <th className="border border-slate-800 py-1.5 px-2 text-left w-36">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody>
                {request.items.map((item, idx) => (
                  <tr key={`${item.equipmentId}-${idx}`}>
                    <td className="border border-slate-800 py-1.5 px-2 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-800 py-1.5 px-2 tabular-nums">
                      {item.equipmentCode}
                    </td>
                    <td className="border border-slate-800 py-1.5 px-2">{item.equipmentName}</td>
                    <td className="border border-slate-800 py-1.5 px-2 text-center tabular-nums">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="border border-slate-800 py-1.5 px-2">{item.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="p-2.5 border border-slate-400 text-[12px] text-slate-800 leading-snug">
              <span className="font-semibold">คำรับรองผู้ยืม:</span> {settings.equipmentTermsText}
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <div className="font-bold text-slate-950">ส่วนที่ 2 รายละเอียดการขอใช้ห้องสตูดิโอ</div>
            <div className="border border-slate-800 p-4 space-y-2 text-[13.5px]">
              <div>
                <span className="font-semibold">ชื่อกิจกรรม / รายการที่ผลิต:</span>{' '}
                {request.activityName}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 space-y-1 tabular-nums">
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
                  <span className="font-semibold">จำนวนผู้เข้าร่วม:</span> {request.attendeeCount} คน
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

            <div className="p-2.5 border border-slate-400 text-[12px] text-slate-800 leading-snug">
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
        <div className="mt-6 grid grid-cols-3 gap-4 text-[12.5px]">
          {/* Requester Signature */}
          <div className="border border-slate-800 p-3 flex flex-col justify-between min-h-[152px]">
            <div className="font-bold text-center border-b border-slate-300 pb-1">
              1. ผู้ขอใช้บริการ
            </div>
            <div className="text-center space-y-1 my-3">
              <div>ลงชื่อ ........................................</div>
              <div>({request.requester.fullName})</div>
              <div className="text-[11.5px] text-slate-600 tabular-nums">
                วันที่ {formatThaiDateFull(request.createdAt)}
              </div>
            </div>
          </div>

          {/* Staff Review */}
          <div className="border border-slate-800 p-3 flex flex-col justify-between min-h-[152px]">
            <div className="font-bold text-center border-b border-slate-300 pb-1">
              2. ผลการตรวจสอบเจ้าหน้าที่ฯ
            </div>
            <div className="space-y-1 text-[12px] my-2">
              <div>
                [ {request.staffReview?.decision === 'forwarded' ? '✓' : ' '} ] ตรวจสอบแล้วพร้อมให้บริการ
              </div>
              <div>
                [ {request.staffReview?.decision === 'rejected' ? '✓' : ' '} ] ไม่สามารถให้บริการได้
              </div>
              <div className="text-[11.5px] text-slate-700">
                หมายเหตุ: {request.staffReview?.note || '..................................'}
              </div>
            </div>
            <div className="text-center space-y-0.5 pt-1">
              <div>
                (
                {request.staffReview?.reviewedBy ||
                  settings.staffOfficerName ||
                  '........................................'}
                )
              </div>
              <div className="text-[11px] text-slate-600">{settings.staffOfficerTitle}</div>
            </div>
          </div>

          {/* Head Approval */}
          <div className="border border-slate-800 p-3 flex flex-col justify-between min-h-[152px]">
            <div className="font-bold text-center border-b border-slate-300 pb-1">
              3. คำสั่งหัวหน้างานฯ ผู้อนุมัติ
            </div>
            <div className="space-y-1 text-[12px] my-2">
              <div className="flex items-center gap-4">
                <span>[ {request.headApproval?.decision === 'approved' ? '✓' : ' '} ] อนุญาต</span>
                <span>[ {request.headApproval?.decision === 'rejected' ? '✓' : ' '} ] ไม่อนุญาต</span>
              </div>
              <div className="text-[11.5px] text-slate-700">
                ความเห็น: {request.headApproval?.comment || '..................................'}
              </div>
            </div>
            <div className="text-center space-y-0.5 pt-1">
              <div>({headName || '........................................'})</div>
              <div className="text-[11px] text-slate-600">{headTitle}</div>
            </div>
          </div>
        </div>

        {/* Section 4: Equipment Return Inspection Record (Form 01 Only) */}
        {isEquipment && (
          <div className="mt-5 border border-slate-800 p-4 space-y-3 text-[12.5px]">
            <div className="font-bold text-slate-950 border-b border-slate-300 pb-1">
              ส่วนที่ 4 บันทึกการตรวจรับคืนอุปกรณ์ (สำหรับเจ้าหน้าที่และหัวหน้างานฯ)
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <span>ผลการตรวจรับคืน:</span>
              <span>
                [ {request.returnInfo?.condition === 'complete' ? '✓' : ' '} ] ครบถ้วนสมบูรณ์ตามรายการ
              </span>
              <span>
                [ {request.returnInfo?.condition === 'incomplete' ? '✓' : ' '} ] ไม่ครบถ้วน / ชำรุด
              </span>
            </div>

            <div>
              <span className="font-semibold">หมายเหตุการตรวจรับคืน:</span>{' '}
              {request.returnInfo?.staffNote ||
                '....................................................................................................................'}
            </div>

            <div className="grid grid-cols-2 gap-6 pt-3">
              <div className="text-center space-y-1">
                <div>ลงชื่อ ................................................ ผู้ตรวจรับคืน</div>
                <div>
                  (
                  {request.returnInfo?.staffCheckedBy ||
                    settings.staffOfficerName ||
                    '........................................'}
                  )
                </div>
                <div className="text-[11.5px] text-slate-600 tabular-nums">
                  {request.returnInfo?.staffCheckedAt
                    ? `วันที่ ${formatThaiDateFull(request.returnInfo.staffCheckedAt)}`
                    : 'วันที่ ............ / ............ / ............'}
                </div>
              </div>
              <div className="text-center space-y-1">
                <div>ลงชื่อ ................................................ ผู้รับทราบการคืน</div>
                <div>
                  (
                  {request.returnInfo?.headAcknowledgedBy ||
                    headName ||
                    '........................................'}
                  )
                </div>
                <div className="text-[11.5px] text-slate-600">
                  {request.returnInfo?.headAcknowledgedTitle || getHeadUnitLabel(assignedUnit)}
                </div>
              </div>
            </div>
          </div>
        )}
          </div>
        </div>
      </div>
    </div>
  );
}
