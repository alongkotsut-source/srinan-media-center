import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilePlus2,
  FileText,
  Loader2,
  Lock,
  Pencil,
  Printer,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Video,
  XCircle,
} from 'lucide-react';
import type {
  EquipmentItem,
  EquipmentRequest,
  HeadUnit,
  NavTab,
  ReturnCondition,
  ServiceRequest,
  StudioRoom,
  SystemSettings,
  UserRole,
} from '../types';
import {
  canDeleteRequest,
  canEditRequest,
  filterRequestsVisibleForRole,
  findStudioConflict,
  formatThaiDate,
  formatThaiDateTime,
  formatTimeRange,
  getEquipmentGroupLabel,
  getHeadUnitLabel,
  getStatusLabel,
  getStudioSlots,
  hasPreliminaryApproval,
  isEquipmentOverdue,
  isRequestCompletedOrPast,
  isStaffOrHigher,
  paginateItems,
  resolveEquipmentCategories,
  resolveEquipmentRequestHeadUnit,
} from '../utils/workflow';
import { PaginationBar } from './PaginationBar';

interface RequestsCenterViewProps {
  requests: ServiceRequest[];
  inventory?: EquipmentItem[];
  studios?: StudioRoom[];
  role: UserRole;
  headUnit: HeadUnit;
  canSwitchHeadUnit?: boolean;
  currentUserEmail: string;
  selectedAcademicYear: string;
  settings: SystemSettings;
  onChangeHeadUnit: (unit: HeadUnit) => void;
  onNavigate: (tab: NavTab) => void;
  onEditRequest: (request: ServiceRequest) => void;
  onDeleteRequest: (requestId: string) => void | Promise<void>;
  onStaffForward: (
    requestId: string,
    assignedHeadUnit: HeadUnit,
    note: string
  ) => void | Promise<void>;
  onStaffReject: (requestId: string, reason: string) => void | Promise<void>;
  onHeadApprove: (requestId: string, comment: string) => void | Promise<void>;
  onHeadReject: (requestId: string, reason: string) => void | Promise<void>;
  onInitiateReturn: (requestId: string) => void | Promise<void>;
  onStaffInspectReturn: (
    requestId: string,
    condition: ReturnCondition,
    note: string
  ) => void | Promise<void>;
  onHeadAcknowledgeReturn: (requestId: string) => void | Promise<void>;
  onPrintRequest: (request: ServiceRequest) => void;
}

interface StepDef {
  label: string;
  done: boolean;
  active: boolean;
  rejected?: boolean;
  timestamp?: string;
}

function buildSteps(req: ServiceRequest): StepDef[] {
  const rejectedAtStaff = req.status === 'rejected' && req.staffReview?.decision === 'rejected';
  const rejectedAtHead = req.status === 'rejected' && req.headApproval?.decision === 'rejected';

  if (req.type === 'studio') {
    const stepOrder = ['pending_staff', 'pending_head', 'approved'];
    const currentIdx =
      req.status === 'rejected'
        ? rejectedAtStaff
          ? 0
          : 1
        : stepOrder.indexOf(req.status);

    return [
      {
        label: '1. ส่งคำร้อง',
        done: true,
        active: false,
        timestamp: req.createdAt,
      },
      {
        label: '2. เจ้าหน้าที่ตรวจสอบ',
        done: currentIdx > 0 && !rejectedAtStaff,
        active: req.status === 'pending_staff',
        rejected: rejectedAtStaff,
        timestamp: req.staffReview?.reviewedAt,
      },
      {
        label: '3. หัวหน้างานฯ อนุมัติ',
        done: req.status === 'approved',
        active: req.status === 'pending_head',
        rejected: rejectedAtHead,
        timestamp: req.headApproval?.approvedAt,
      },
    ];
  }

  // Equipment 6-step full borrow & return lifecycle
  const orderMap: Record<string, number> = {
    pending_staff: 1,
    pending_head: 2,
    borrowed: 3,
    return_pending_staff: 4,
    return_pending_head: 5,
    returned: 6,
  };
  const stage = req.status === 'rejected' ? (rejectedAtStaff ? 1 : 2) : orderMap[req.status] ?? 1;

  return [
    {
      label: '1. ส่งคำร้อง',
      done: true,
      active: false,
      timestamp: req.createdAt,
    },
    {
      label: '2. จนท.ตรวจสอบ',
      done: stage > 1 && !rejectedAtStaff,
      active: req.status === 'pending_staff',
      rejected: rejectedAtStaff,
      timestamp: req.staffReview?.reviewedAt,
    },
    {
      label: '3. หัวหน้าฯ อนุมัติ',
      done: stage > 2 && !rejectedAtHead,
      active: req.status === 'pending_head',
      rejected: rejectedAtHead,
      timestamp: req.headApproval?.approvedAt,
    },
    {
      label: '4. ยืม / แจ้งคืน',
      done: stage > 3,
      active: req.status === 'borrowed',
      timestamp: req.returnInfo?.initiatedAt,
    },
    {
      label: '5. จนท.ตรวจรับคืน',
      done: stage > 4,
      active: req.status === 'return_pending_staff',
      timestamp: req.returnInfo?.staffCheckedAt,
    },
    {
      label: '6. ลงนามรับทราบ',
      done: req.status === 'returned',
      active: req.status === 'return_pending_head',
      timestamp: req.returnInfo?.headAcknowledgedAt,
    },
  ];
}

export function RequestsCenterView({
  requests,
  inventory = [],
  studios = [],
  role,
  headUnit,
  canSwitchHeadUnit = false,
  currentUserEmail,
  selectedAcademicYear,
  settings,
  onChangeHeadUnit,
  onNavigate,
  onEditRequest,
  onDeleteRequest,
  onStaffForward,
  onStaffReject,
  onHeadApprove,
  onHeadReject,
  onInitiateReturn,
  onStaffInspectReturn,
  onHeadAcknowledgeReturn,
  onPrintRequest,
}: RequestsCenterViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'equipment' | 'studio'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'actionable' | 'active' | 'completed'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Per-card local inputs for clean inline workflow decisions
  const [staffHeadChoice, setStaffHeadChoice] = useState<Record<string, HeadUnit>>({});
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [returnCondById, setReturnCondById] = useState<Record<string, ReturnCondition>>({});
  const [inlineErrorById, setInlineErrorById] = useState<Record<string, string>>({});
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);

  const runCardAction = async (
    reqId: string,
    actionName: string,
    fn: () => void | Promise<void>
  ) => {
    const key = `${reqId}:${actionName}`;
    if (busyActionKey) return;
    setBusyActionKey(key);
    try {
      await Promise.resolve(fn());
    } finally {
      setBusyActionKey(null);
    }
  };

  const configuredCategories = useMemo(
    () => resolveEquipmentCategories(settings),
    [settings]
  );

  const canManageAll = isStaffOrHigher(role);
  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    setCurrentPage(1);
  }, [typeFilter, statusFilter, searchQuery, selectedAcademicYear, pageSize, role, headUnit]);

  const roleScopedRequests = useMemo(
    () =>
      filterRequestsVisibleForRole({
        requests,
        role,
        headUnit,
        currentUserEmail,
        inventory,
        categories: configuredCategories,
      }),
    [requests, role, headUnit, currentUserEmail, inventory, configuredCategories]
  );

  const isActionableForCurrentRole = (req: ServiceRequest): boolean => {
    if (role === 'staff' || role === 'admin') {
      if (req.status === 'pending_staff' || req.status === 'return_pending_staff') return true;
    }
    if (role === 'head') {
      const targetUnit: HeadUnit =
        req.type === 'studio'
          ? req.staffReview?.assignedHeadUnit || 'media_head'
          : resolveEquipmentRequestHeadUnit(req, inventory, configuredCategories);
      if (
        (req.status === 'pending_head' || req.status === 'return_pending_head') &&
        targetUnit === headUnit
      ) {
        return true;
      }
    } else if (role === 'admin') {
      if (req.status === 'pending_head' || req.status === 'return_pending_head') return true;
    }
    if (role === 'user' || role === 'admin') {
      if (req.type === 'equipment' && req.status === 'borrowed') return true;
    }
    return false;
  };

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...roleScopedRequests]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((req) => {
        if (typeFilter !== 'all' && req.type !== typeFilter) return false;
        if (statusFilter === 'actionable' && !isActionableForCurrentRole(req)) return false;
        if (statusFilter === 'active') {
          if (req.status === 'returned' || req.status === 'rejected') return false;
        }
        if (statusFilter === 'completed') {
          if (req.status !== 'returned' && req.status !== 'approved' && req.status !== 'rejected') {
            return false;
          }
        }
        if (q) {
          const hay = [
            req.docNumber,
            req.academicYear,
            req.requester.fullName,
            req.type === 'equipment' ? req.purpose : req.activityName,
            req.type === 'equipment' ? req.location : '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [roleScopedRequests, typeFilter, statusFilter, searchQuery, role, headUnit]);

  const paginated = useMemo(
    () => paginateItems(filteredRequests, currentPage, pageSize),
    [filteredRequests, currentPage, pageSize]
  );

  const setCardError = (id: string, msg: string) => {
    setInlineErrorById((prev) => ({ ...prev, [id]: msg }));
  };

  const clearCardError = (id: string) => {
    setInlineErrorById((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const headingTitle =
    role === 'user'
      ? 'ติดตามสถานะคำร้องของฉัน'
      : role === 'staff'
      ? 'ศูนย์ตรวจสอบคำร้องและตรวจรับคืน (เจ้าหน้าที่)'
      : role === 'head'
      ? 'ศูนย์พิจารณาอนุมัติคำร้อง (หัวหน้างานฯ)'
      : 'ศูนย์จัดการและติดตามคำร้องทั้งหมด';

  const yearLabel =
    selectedAcademicYear === 'all' ? 'ทุกปีการศึกษา' : `ปีการศึกษา ${selectedAcademicYear}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#1D63B8] tabular-nums">
            จัดการและตรวจสอบคำร้อง · {yearLabel}
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F294A] mt-0.5">{headingTitle}</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {role === 'user'
              ? 'แสดงเฉพาะคำร้องที่ยื่นโดยบัญชีของคุณเท่านั้น สำหรับติดตามสถานะ แจ้งคืนอุปกรณ์ และพิมพ์เอกสารราชการ PDF'
              : role === 'head'
              ? `แสดงเฉพาะคำร้องในสายงานที่เกี่ยวข้อง (${getHeadUnitLabel(headUnit)}) เพื่อพิจารณาอนุมัติ รับทราบการคืน และพิมพ์เอกสาร PDF`
              : role === 'staff'
              ? 'แสดงคำร้องในสายงานตรวจสอบและตรวจรับคืนของเจ้าหน้าที่สื่อและโสตฯ พร้อมพิมพ์เอกสารราชการ PDF'
              : 'แสดงคำร้องทั้งหมดในระบบทุกสายงาน เพื่อตรวจสอบ อนุมัติ แจ้งคืนอุปกรณ์ และพิมพ์เอกสารราชการ PDF'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManageAll && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('form-01')}
                className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#36B5FF]" />
                <span>เพิ่มคำร้องอุปกรณ์ (01)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('form-02')}
                className="px-4 py-2 text-xs font-semibold bg-white hover:bg-[#F1FAFF] text-[#131540] border border-slate-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97]"
              >
                <Video className="w-3.5 h-3.5 text-[#009EF7]" />
                <span>เพิ่มคำร้องสตูดิโอ (02)</span>
              </button>
            </>
          )}

          {/* Head approval unit: locked for actual Head accounts; switchable only in Admin preview */}
          {role === 'head' && canSwitchHeadUnit && (
            <div className="inline-flex p-1 bg-slate-200/70 rounded-lg self-start">
              <button
                type="button"
                onClick={() => onChangeHeadUnit('media_head')}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  headUnit === 'media_head'
                    ? 'text-[#0F294A]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {headUnit === 'media_head' && (
                  <motion.span
                    layoutId="reqHeadUnitFilter"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">
                  หัวหน้างานศูนย์พัฒนาสื่อฯ
                  {settings.mediaHeadName ? ` (${settings.mediaHeadName})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onChangeHeadUnit('av_head')}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  headUnit === 'av_head'
                    ? 'text-[#0F294A]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {headUnit === 'av_head' && (
                  <motion.span
                    layoutId="reqHeadUnitFilter"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">
                  หัวหน้างานโสตทัศนศึกษา
                  {settings.avHeadName ? ` (${settings.avHeadName})` : ''}
                </span>
              </button>
            </div>
          )}
          {role === 'head' && !canSwitchHeadUnit && (
            <div className="px-3 py-1.5 text-xs font-semibold text-[#0F294A] bg-slate-100 border border-slate-200 rounded-lg self-start whitespace-nowrap">
              {headUnit === 'av_head'
                ? `หัวหน้างานโสตทัศนศึกษา${settings.avHeadName ? ` (${settings.avHeadName})` : ''}`
                : `หัวหน้างานศูนย์พัฒนาสื่อฯ${settings.mediaHeadName ? ` (${settings.mediaHeadName})` : ''}`}
            </div>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['equipment', 'ยืมอุปกรณ์ (01)'],
                ['studio', 'ห้องสตูดิโอ (02)'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTypeFilter(val)}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  typeFilter === val
                    ? 'text-[#0F294A] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {typeFilter === val && (
                  <motion.span
                    layoutId="reqTypeFilter"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            ))}
          </div>

          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'ทุกสถานะ'],
                ['actionable', 'รอดำเนินการในบทบาทนี้'],
                ['active', 'กำลังดำเนินการ'],
                ['completed', 'เสร็จสิ้น / ไม่อนุญาต'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === val
                    ? 'text-[#0F294A] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {statusFilter === val && (
                  <motion.span
                    layoutId="reqStatusFilter"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="ค้นหาคำร้อง"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาเลขที่เอกสาร, ชื่อผู้ขอ, กิจกรรม..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
          />
        </div>
      </div>

      {/* Request List */}
      {filteredRequests.length === 0 ? (
        <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-12 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-800">
            ไม่พบรายการคำร้องตามเงื่อนไขที่เลือก
          </h3>
          <p className="text-sm text-slate-500 mt-1">
            ลองเปลี่ยนตัวกรองสถานะ หรือล้างคำค้นหาเพื่อดูรายการทั้งหมด
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {paginated.items.map((req) => {
            const steps = buildSteps(req);
            const overdue = req.type === 'equipment' && isEquipmentOverdue(req, today);
            const defaultEqUnit: HeadUnit =
              req.type === 'equipment'
                ? resolveEquipmentRequestHeadUnit(req, inventory, configuredCategories)
                : 'media_head';
            const assignedUnit: HeadUnit =
              req.staffReview?.assignedHeadUnit || defaultEqUnit;

            const canStaffReview =
              (role === 'staff' || role === 'admin') && req.status === 'pending_staff';
            const canHeadApprove =
              (role === 'head' || role === 'admin') &&
              req.status === 'pending_head' &&
              (role === 'admin' || assignedUnit === headUnit);
            const isHeadWrongUnit =
              role === 'head' &&
              (req.status === 'pending_head' || req.status === 'return_pending_head') &&
              assignedUnit !== headUnit;

            const canUserReturn =
              (role === 'user' || role === 'admin') &&
              req.type === 'equipment' &&
              req.status === 'borrowed';
            const canStaffInspectReturn =
              (role === 'staff' || role === 'admin') &&
              req.type === 'equipment' &&
              req.status === 'return_pending_staff';
            const canHeadAckReturn =
              (role === 'head' || role === 'admin') &&
              req.type === 'equipment' &&
              req.status === 'return_pending_head' &&
              (role === 'admin' || assignedUnit === headUnit);

            const studioConflictOnReview =
              req.type === 'studio' &&
              (req.status === 'pending_staff' || req.status === 'pending_head')
                ? findStudioConflict(
                    requests,
                    req.startDateTime,
                    req.endDateTime,
                    req.id,
                    req.studioId,
                    Boolean(req.studioId && studios[0]?.id === req.studioId)
                  )
                : null;

            const currentNote = noteById[req.id] ?? '';
            const selectedRouteUnit = staffHeadChoice[req.id] ?? defaultEqUnit;
            const selectedReturnCond = returnCondById[req.id] ?? 'complete';
            const cardError = inlineErrorById[req.id];
            const completedOrPast = isRequestCompletedOrPast(req, today);
            const allowEdit = canEditRequest(req, role, currentUserEmail);
            const allowDelete = canDeleteRequest(req, role, currentUserEmail);
            const isOwnRequest =
              Boolean(currentUserEmail.trim()) &&
              req.createdByEmail.trim().toLowerCase() === currentUserEmail.trim().toLowerCase();
            const isLockedAfterApproval =
              (role === 'staff' || (role === 'user' && isOwnRequest)) &&
              hasPreliminaryApproval(req);

            const isCardBusy = Boolean(busyActionKey?.startsWith(`${req.id}:`));

            return (
              <motion.article
                key={req.id}
                data-testid={`request-card-${req.docNumber}`}
                data-completed-past={completedOrPast ? 'true' : 'false'}
                initial={{ opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.05 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className={`border rounded-2xl shadow-sm overflow-hidden transition-all duration-150 ${
                  completedOrPast
                    ? 'bg-slate-50/80 border-slate-200/70 opacity-60 hover:opacity-95'
                    : 'bg-white border-slate-100 hover:shadow-md'
                }`}
              >
                {/* Header Row */}
                <div
                  className={`px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                    completedOrPast ? 'bg-slate-100/60' : 'bg-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="font-semibold text-[#0F294A] tabular-nums">
                        {req.docNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          req.type === 'equipment' ? 'text-[#0F294A]' : 'text-[#1D63B8]'
                        }`}
                      >
                        {req.type === 'equipment'
                          ? 'ขอยืมอุปกรณ์สื่อเทคโนโลยี (ศน.ศส.01)'
                          : 'ขอใช้ห้องสตูดิโอ (ศน.ศส.02)'}
                      </span>
                      {req.type === 'equipment' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              defaultEqUnit === 'av_head'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-sky-50 text-[#1D63B8] border border-sky-200'
                            }`}
                          >
                            {getEquipmentGroupLabel(defaultEqUnit)}
                          </span>
                        </>
                      )}
                      {req.type === 'studio' && req.studioName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-50 text-[#1D63B8] border border-sky-200">
                            {req.studioName}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 tabular-nums">
                        ปีการศึกษา {req.academicYear}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">ยื่นเมื่อ {formatThaiDateTime(req.createdAt)}</span>
                    </div>

                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      {req.type === 'equipment' ? req.purpose : req.activityName}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span>
                        ผู้ขอใช้: <strong className="font-medium text-slate-900">{req.requester.fullName}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {req.requester.type === 'teacher'
                          ? `${req.requester.position || 'ครู'} (${req.requester.department || '-'})`
                          : `นักเรียน ชั้น ${req.requester.grade || '-'} เลขที่ ${req.requester.studentNumber || '-'}${
                              req.requester.studentId ? ` (รหัส ${req.requester.studentId})` : ''
                            }`}
                      </span>
                      {req.requester.type === 'student' && req.requester.advisorName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>ครูที่ปรึกษา: {req.requester.advisorName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">โทร. {req.requester.phone}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div
                      className={`text-xs font-semibold flex items-center gap-1.5 ${
                        overdue
                          ? 'text-red-600'
                          : req.status === 'approved' || req.status === 'returned'
                          ? 'text-emerald-700'
                          : req.status === 'rejected'
                          ? 'text-red-600'
                          : req.status === 'borrowed'
                          ? 'text-[#1D63B8]'
                          : 'text-amber-700'
                      }`}
                    >
                      {overdue && <AlertTriangle className="w-4 h-4" />}
                      <span>{overdue ? 'เกินกำหนดคืน' : getStatusLabel(req.status)}</span>
                    </div>

                    {allowEdit && (
                      <button
                        type="button"
                        onClick={() => onEditRequest(req)}
                        aria-label={`แก้ไขคำร้อง ${req.docNumber}`}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#1D63B8] bg-white hover:bg-sky-50 border border-sky-200 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>แก้ไข</span>
                      </button>
                    )}

                    {allowDelete &&
                      (confirmDeleteId === req.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isCardBusy}
                            onClick={() =>
                              void runCardAction(req.id, 'delete', async () => {
                                await onDeleteRequest(req.id);
                                setConfirmDeleteId(null);
                              })
                            }
                            className="px-2.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            {busyActionKey === `${req.id}:delete` && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            <span>ยืนยันลบ</span>
                          </button>
                          <button
                            type="button"
                            disabled={isCardBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-600 rounded-lg cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isCardBusy}
                          onClick={() => setConfirmDeleteId(req.id)}
                          aria-label={`ลบคำร้อง ${req.docNumber}`}
                          className="px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบ</span>
                        </button>
                      ))}

                    {!allowEdit && !allowDelete && isLockedAfterApproval && (
                      <span
                        title="คำร้องได้รับการอนุมัติขั้นต้นแล้ว ไม่สามารถแก้ไขหรือลบได้"
                        className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Lock className="w-3 h-3" />
                        <span>อนุมัติแล้ว · แก้ไขไม่ได้</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onPrintRequest(req)}
                      aria-label={`พิมพ์เอกสาร PDF ${req.docNumber}`}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F294A] bg-white hover:bg-slate-50 border border-slate-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97]"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>

                <div className="p-5 sm:p-6 space-y-5">

                {/* Visual Workflow Stepper */}
                <div aria-label="ลำดับขั้นตอนคำร้อง" className="overflow-x-auto pb-1">
                  <ol className="flex items-start min-w-[600px] gap-2">
                    {steps.map((step, idx) => (
                      <li key={step.label} className="flex-1 flex items-start gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 ${
                              step.rejected
                                ? 'bg-red-600 text-white'
                                : step.done
                                ? 'bg-emerald-600 text-white'
                                : step.active
                                ? 'bg-[#1D63B8] text-white'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {step.rejected ? (
                              <XCircle className="w-3.5 h-3.5" />
                            ) : step.done ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              idx + 1
                            )}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`text-xs truncate ${
                                step.rejected
                                  ? 'font-semibold text-red-700'
                                  : step.active
                                  ? 'font-semibold text-[#0F294A]'
                                  : step.done
                                  ? 'font-medium text-slate-700'
                                  : 'text-slate-400'
                              }`}
                            >
                              {step.label}
                            </div>
                            {step.timestamp && (
                              <div className="text-[10.5px] text-slate-500 tabular-nums whitespace-nowrap mt-0.5">
                                {formatThaiDateTime(step.timestamp)}
                              </div>
                            )}
                          </div>
                        </div>
                        {idx < steps.length - 1 && (
                          <div
                            className={`flex-1 h-0.5 mt-3.5 ${
                              step.done ? 'bg-emerald-500' : 'bg-slate-200'
                            }`}
                          />
                        )}
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Request Details Summary */}
                {req.type === 'equipment' ? (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-sm">
                    <div className="md:col-span-5 space-y-1.5 text-xs text-slate-600">
                      <div>
                        <span className="text-slate-500">สถานที่ใช้งาน:</span>{' '}
                        <span className="text-slate-900 font-medium">{req.location}</span>
                      </div>
                      <div className="tabular-nums">
                        <span className="text-slate-500">กำหนดยืม:</span>{' '}
                        <span className="text-slate-900 font-medium">
                          {formatThaiDateTime(req.borrowDateTime)}
                        </span>
                      </div>
                      <div className="tabular-nums">
                        <span className="text-slate-500">กำหนดคืน:</span>{' '}
                        <span className={`font-medium ${overdue ? 'text-red-600' : 'text-slate-900'}`}>
                          {formatThaiDateTime(req.returnDateTime)} (รวม {req.durationDays} วัน)
                        </span>
                      </div>
                    </div>

                    <div className="md:col-span-7">
                      <div className="text-xs font-semibold text-slate-600 mb-1.5">
                        รายการอุปกรณ์ ({req.items.length} รายการ)
                      </div>
                      <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
                        {req.items.map((item, i) => (
                          <div
                            key={`${item.equipmentId}-${i}`}
                            className="px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-[#0F294A] tabular-nums mr-1.5">
                                [{item.equipmentCode}]
                              </span>
                              <span className="text-slate-800">{item.equipmentName}</span>
                              {item.note && (
                                <span className="text-slate-500 ml-1.5">({item.note})</span>
                              )}
                            </div>
                            <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                              {item.quantity} {item.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600">
                    <div className="tabular-nums space-y-0.5">
                      <span className="text-slate-500">วัน-เวลาใช้งาน:</span>
                      {getStudioSlots(req).map((slot, i) => (
                        <div key={i} className="text-slate-900 font-medium">
                          {getStudioSlots(req).length > 1 ? `(${i + 1}) ` : ''}
                          {formatThaiDate(slot.startDateTime)}{' '}
                          {formatTimeRange(slot.startDateTime, slot.endDateTime)}
                        </div>
                      ))}
                    </div>
                    <div className="tabular-nums">
                      <span className="text-slate-500">จำนวนผู้เข้าร่วม:</span>{' '}
                      <div className="text-slate-900 font-medium mt-0.5">{req.attendeeCount} คน</div>
                    </div>
                    <div className="tabular-nums">
                      <span className="text-slate-500">ผู้ประสานงาน:</span>{' '}
                      <div className="text-slate-900 font-medium mt-0.5">
                        {req.coordinatorName} ({req.coordinatorPhone})
                      </div>
                    </div>
                  </div>
                )}

                {/* Decision History Trail */}
                {(req.staffReview || req.headApproval || (req.type === 'equipment' && req.returnInfo)) && (
                  <div className="pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600">
                    {req.staffReview && (
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-800">
                          ผลการตรวจสอบเจ้าหน้าที่ ({req.staffReview.reviewedBy})
                        </div>
                        {req.staffReview.reviewedAt && (
                          <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>ทำรายการเมื่อ {formatThaiDateTime(req.staffReview.reviewedAt)}</span>
                          </div>
                        )}
                        <div>
                          {req.staffReview.decision === 'forwarded'
                            ? `ส่งต่อ: ${getHeadUnitLabel(req.staffReview.assignedHeadUnit || 'media_head')}`
                            : 'ไม่อนุญาต'}
                        </div>
                        {req.staffReview.note && (
                          <div className="text-slate-500">หมายเหตุ: {req.staffReview.note}</div>
                        )}
                      </div>
                    )}

                    {req.headApproval && (
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-800">
                          ผลพิจารณาหัวหน้างานฯ ({req.headApproval.approvedBy})
                        </div>
                        {req.headApproval.approvedAt && (
                          <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>ทำรายการเมื่อ {formatThaiDateTime(req.headApproval.approvedAt)}</span>
                          </div>
                        )}
                        <div
                          className={
                            req.headApproval.decision === 'approved'
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-600 font-medium'
                          }
                        >
                          {req.headApproval.decision === 'approved' ? 'อนุญาต' : 'ไม่อนุญาต'}
                        </div>
                        {req.headApproval.comment && (
                          <div className="text-slate-500">ความเห็น: {req.headApproval.comment}</div>
                        )}
                      </div>
                    )}

                    {req.type === 'equipment' &&
                      (req.returnInfo?.initiatedAt ||
                        req.returnInfo?.staffCheckedAt ||
                        req.returnInfo?.headAcknowledgedAt) && (
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-800">บันทึกการคืนและตรวจรับอุปกรณ์</div>
                          {req.returnInfo?.initiatedAt && (
                            <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>แจ้งคืนเมื่อ {formatThaiDateTime(req.returnInfo.initiatedAt)}</span>
                            </div>
                          )}
                          {req.returnInfo?.staffCheckedAt && (
                            <div className="space-y-0.5">
                              <div>
                                ผลตรวจ:{' '}
                                <span className="font-medium text-slate-900">
                                  {req.returnInfo.condition === 'complete'
                                    ? 'ครบถ้วนสมบูรณ์'
                                    : 'ไม่ครบถ้วน / ชำรุด'}
                                </span>
                                {req.returnInfo.staffCheckedBy && (
                                  <span className="text-slate-500">
                                    {' '}
                                    ({req.returnInfo.staffCheckedBy})
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  ตรวจรับเมื่อ {formatThaiDateTime(req.returnInfo.staffCheckedAt)}
                                </span>
                              </div>
                            </div>
                          )}
                          {req.returnInfo?.staffNote && (
                            <div className="text-slate-500">หมายเหตุ: {req.returnInfo.staffNote}</div>
                          )}
                          {req.returnInfo?.headAcknowledgedBy && (
                            <div className="space-y-0.5">
                              <div className="text-emerald-700 font-medium">
                                ลงนามรับทราบแล้วโดย {req.returnInfo.headAcknowledgedBy}
                              </div>
                              {req.returnInfo.headAcknowledgedAt && (
                                <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular-nums">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span>
                                    รับทราบเมื่อ {formatThaiDateTime(req.returnInfo.headAcknowledgedAt)}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                  </div>
                )}

                {/* Inline Action Panel based on Current Role & Request Status */}
                {cardError && (
                  <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {cardError}
                  </div>
                )}

                {canStaffReview && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                    <div className="text-xs font-semibold text-[#0F294A]">
                      ดำเนินการตรวจสอบโดยเจ้าหน้าที่สื่อและโสตฯ
                    </div>

                    {studioConflictOnReview && (
                      <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                        <span>
                          แจ้งเตือน: เวลานี้ซ้อนทับกับคิวอนุมัติแล้ว ({studioConflictOnReview.docNumber})
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {req.type === 'equipment' ? (
                        <div>
                          <label
                            htmlFor={`route-${req.id}`}
                            className="block text-xs font-medium text-slate-700 mb-1"
                          >
                            สายอนุมัติตามหมวดหมู่คำร้อง (ส่งต่อหัวหน้างานฯ)
                          </label>
                          <select
                            id={`route-${req.id}`}
                            value={selectedRouteUnit}
                            onChange={(e) =>
                              setStaffHeadChoice((prev) => ({
                                ...prev,
                                [req.id]: e.target.value as HeadUnit,
                              }))
                            }
                            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="media_head">
                              {settings.mediaHeadTitle || getHeadUnitLabel('media_head')}
                              {settings.mediaHeadName ? ` (${settings.mediaHeadName})` : ''}
                            </option>
                            <option value="av_head">
                              {settings.avHeadTitle || getHeadUnitLabel('av_head')}
                              {settings.avHeadName ? ` (${settings.avHeadName})` : ''}
                            </option>
                          </select>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-600 flex items-center">
                          สายอนุมัติห้องสตูดิโอ:{' '}
                          <strong className="ml-1 text-[#0F294A]">
                            หัวหน้างานศูนย์พัฒนาสื่อฯ
                            {settings.mediaHeadName ? ` (${settings.mediaHeadName})` : ''}
                          </strong>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor={`staff-note-${req.id}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          หมายเหตุเจ้าหน้าที่ / เหตุผลกรณีไม่อนุญาต
                        </label>
                        <input
                          id={`staff-note-${req.id}`}
                          type="text"
                          value={currentNote}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="ระบุผลการตรวจสต็อกหรือเหตุผล..."
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={Boolean(studioConflictOnReview) || isCardBusy}
                        onClick={() => {
                          clearCardError(req.id);
                          void runCardAction(req.id, 'staff-forward', () =>
                            onStaffForward(
                              req.id,
                              req.type === 'studio' ? 'media_head' : selectedRouteUnit,
                              currentNote.trim() || 'ตรวจสอบความถูกต้องและพร้อมใช้งานแล้ว'
                            )
                          );
                        }}
                        className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:bg-slate-300 text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
                      >
                        {busyActionKey === `${req.id}:staff-forward` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {busyActionKey === `${req.id}:staff-forward`
                            ? 'กำลังส่งต่อ...'
                            : 'ส่งต่อเพื่ออนุมัติ'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isCardBusy}
                        onClick={() => {
                          if (!currentNote.trim()) {
                            setCardError(req.id, 'กรุณาระบุเหตุผลในช่องหมายเหตุก่อนกดไม่อนุญาต');
                            return;
                          }
                          clearCardError(req.id);
                          void runCardAction(req.id, 'staff-reject', () =>
                            onStaffReject(req.id, currentNote.trim())
                          );
                        }}
                        className="px-4 py-2 text-xs font-medium bg-white hover:bg-red-50 disabled:opacity-60 text-red-700 border border-red-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97]"
                      >
                        {busyActionKey === `${req.id}:staff-reject` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>ไม่อนุญาต</span>
                      </button>
                    </div>
                  </div>
                )}

                {isHeadWrongUnit && (
                  <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      คำร้องนี้ถูกส่งไปยังสายอนุมัติ:{' '}
                      <strong>{getHeadUnitLabel(assignedUnit)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeHeadUnit(assignedUnit)}
                      className="px-3 py-1 bg-white border border-amber-300 text-amber-900 font-medium rounded-md hover:bg-amber-100 cursor-pointer"
                    >
                      สลับไปมุมมอง {getHeadUnitLabel(assignedUnit)}
                    </button>
                  </div>
                )}

                {canHeadApprove && (
                  <div className="p-4 rounded-lg bg-sky-50/70 border border-sky-200 space-y-3">
                    <div className="text-xs font-semibold text-[#0F294A]">
                      พิจารณาอนุมัติโดย {getHeadUnitLabel(assignedUnit)}
                    </div>

                    {studioConflictOnReview && (
                      <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                        <span>
                          ไม่สามารถอนุมัติได้ เนื่องจากซ้อนทับกับ {studioConflictOnReview.docNumber}
                        </span>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor={`head-note-${req.id}`}
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        ความเห็นของหัวหน้างานฯ (จำเป็นหากไม่อนุญาต)
                      </label>
                      <input
                        id={`head-note-${req.id}`}
                        type="text"
                        value={currentNote}
                        onChange={(e) =>
                          setNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="ระบุความเห็นเพิ่มเติมหรือเหตุผล..."
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(studioConflictOnReview) || isCardBusy}
                        onClick={() => {
                          clearCardError(req.id);
                          void runCardAction(req.id, 'head-approve', () =>
                            onHeadApprove(req.id, currentNote.trim() || 'อนุญาตตามคำร้อง')
                          );
                        }}
                        className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
                      >
                        {busyActionKey === `${req.id}:head-approve` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {busyActionKey === `${req.id}:head-approve`
                            ? 'กำลังบันทึกอนุมัติ...'
                            : req.type === 'equipment'
                            ? 'อนุญาต (ตัดสต็อกอุปกรณ์อัตโนมัติ)'
                            : 'อนุญาต (แสดงบนปฏิทินห้องสตูดิโอ)'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isCardBusy}
                        onClick={() => {
                          if (!currentNote.trim()) {
                            setCardError(req.id, 'กรุณาระบุเหตุผลในช่องความเห็นก่อนกดไม่อนุญาต');
                            return;
                          }
                          clearCardError(req.id);
                          void runCardAction(req.id, 'head-reject', () =>
                            onHeadReject(req.id, currentNote.trim())
                          );
                        }}
                        className="px-4 py-2 text-xs font-medium bg-white hover:bg-red-50 disabled:opacity-60 text-red-700 border border-red-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97]"
                      >
                        {busyActionKey === `${req.id}:head-reject` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>ไม่อนุญาต</span>
                      </button>
                    </div>
                  </div>
                )}

                {canUserReturn && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-slate-700">
                      เมื่อใช้งานอุปกรณ์เรียบร้อยแล้ว กดปุ่มแจ้งส่งคืนเพื่อให้เจ้าหน้าที่ตรวจรับอุปกรณ์เข้าคลัง
                    </div>
                    <button
                      type="button"
                      disabled={isCardBusy}
                      onClick={() =>
                        void runCardAction(req.id, 'initiate-return', () => onInitiateReturn(req.id))
                      }
                      className="px-4 py-2 text-xs font-medium bg-[#1D63B8] hover:bg-[#164E94] disabled:opacity-60 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
                    >
                      {busyActionKey === `${req.id}:initiate-return` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busyActionKey === `${req.id}:initiate-return`
                          ? 'กำลังแจ้งส่งคืน...'
                          : 'แจ้งส่งคืนอุปกรณ์'}
                      </span>
                    </button>
                  </div>
                )}

                {canStaffInspectReturn && (
                  <div className="p-4 rounded-lg bg-amber-50/70 border border-amber-200 space-y-3">
                    <div className="text-xs font-semibold text-[#0F294A]">
                      บันทึกการตรวจรับคืนอุปกรณ์ (เจ้าหน้าที่สื่อและโสตฯ)
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`ret-cond-${req.id}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          สภาพและความครบถ้วนของอุปกรณ์
                        </label>
                        <select
                          id={`ret-cond-${req.id}`}
                          value={selectedReturnCond}
                          onChange={(e) =>
                            setReturnCondById((prev) => ({
                              ...prev,
                              [req.id]: e.target.value as ReturnCondition,
                            }))
                          }
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="complete">ครบถ้วนสมบูรณ์</option>
                          <option value="incomplete">ไม่ครบถ้วน / ชำรุด</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor={`ret-note-${req.id}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          หมายเหตุการตรวจรับคืน
                        </label>
                        <input
                          id={`ret-note-${req.id}`}
                          type="text"
                          value={currentNote}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="เช่น อุปกรณ์และอุปกรณ์เสริมครบตามรายการ"
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isCardBusy}
                      onClick={() => {
                        if (selectedReturnCond === 'incomplete' && !currentNote.trim()) {
                          setCardError(
                            req.id,
                            'กรณีอุปกรณ์ไม่ครบถ้วนหรือชำรุด กรุณาระบุรายละเอียดในหมายเหตุ'
                          );
                          return;
                        }
                        clearCardError(req.id);
                        void runCardAction(req.id, 'staff-inspect', () =>
                          onStaffInspectReturn(
                            req.id,
                            selectedReturnCond,
                            currentNote.trim() || 'ตรวจรับอุปกรณ์ครบถ้วนเรียบร้อย'
                          )
                        );
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-60 text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
                    >
                      {busyActionKey === `${req.id}:staff-inspect` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ClipboardCheck className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busyActionKey === `${req.id}:staff-inspect`
                          ? 'กำลังบันทึกผลตรวจรับ...'
                          : 'บันทึกการตรวจรับคืนและส่งต่อหัวหน้างานฯ'}
                      </span>
                    </button>
                  </div>
                )}

                {canHeadAckReturn && (
                  <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-slate-800">
                      เจ้าหน้าที่ตรวจรับคืนแล้ว (
                      <strong>
                        {(req as EquipmentRequest).returnInfo?.condition === 'complete'
                          ? 'ครบถ้วนสมบูรณ์'
                          : 'ไม่ครบถ้วน / ชำรุด'}
                      </strong>
                      ) — กดลงนามเพื่อจบกระบวนการและคืนจำนวนอุปกรณ์เข้าสต็อกอัตโนมัติ
                    </div>
                    <button
                      type="button"
                      disabled={isCardBusy}
                      onClick={() =>
                        void runCardAction(req.id, 'head-ack-return', () =>
                          onHeadAcknowledgeReturn(req.id)
                        )
                      }
                      className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
                    >
                      {busyActionKey === `${req.id}:head-ack-return` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busyActionKey === `${req.id}:head-ack-return`
                          ? 'กำลังบันทึกรับทราบ...'
                          : 'ลงนามรับทราบการคืน'}
                      </span>
                    </button>
                  </div>
                )}
                </div>
              </motion.article>
            );
          })}

          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <PaginationBar
              label="แบ่งหน้ารายการคำร้อง"
              currentPage={paginated.currentPage}
              totalPages={paginated.totalPages}
              totalItems={paginated.totalItems}
              startIndex={paginated.startIndex}
              endIndex={paginated.endIndex}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </div>
      )}
    </div>
  );
}
