import type {
  AuthorizedAccount,
  EquipmentCategoryConfig,
  EquipmentItem,
  EquipmentRequest,
  HeadUnit,
  NavTab,
  QuickPreset,
  QuickPresetSlot,
  RequestedEquipmentLine,
  RequesterInfo,
  RequestStatus,
  RequestType,
  ServiceRequest,
  SignatureSize,
  StudioRequest,
  StudioRoom,
  SystemSettings,
  TimeSlot,
  UserRole,
} from '../types';

export const THAI_MONTHS_FULL = [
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

export const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

/**
 * 8 Learning Areas + Guidance + Other (custom text)
 */
export const TEACHER_DEPARTMENTS = [
  'ภาษาไทย',
  'คณิตศาสตร์',
  'วิทยาศาสตร์และเทคโนโลยี',
  'สังคมศึกษา ศาสนา และวัฒนธรรม',
  'สุขศึกษาและพลศึกษา',
  'ศิลปะ',
  'การงานอาชีพ',
  'ภาษาต่างประเทศ',
  'งานแนะแนว',
] as const;

export const OTHER_DEPARTMENT_VALUE = '__other__';

/**
 * Thailand Public Holidays (Google Calendar - Holidays in Thailand, 2024-2028)
 */
const FIXED_THAI_HOLIDAYS: Record<string, string> = {
  '01-01': 'วันขึ้นปีใหม่',
  '04-06': 'วันจักรี',
  '04-13': 'วันสงกรานต์',
  '04-14': 'วันสงกรานต์',
  '04-15': 'วันสงกรานต์',
  '05-01': 'วันแรงงานแห่งชาติ',
  '05-04': 'วันฉัตรมงคล',
  '06-03': 'วันเฉลิมพระชนมพรรษาพระราชินี',
  '07-28': 'วันเฉลิมพระชนมพรรษา ร.10',
  '08-12': 'วันแม่แห่งชาติ',
  '10-13': 'วันนวมินทรมหาราช',
  '10-23': 'วันปิยมหาราช',
  '12-05': 'วันพ่อแห่งชาติ',
  '12-10': 'วันรัฐธรรมนูญ',
  '12-31': 'วันสิ้นปี',
};

const YEARLY_THAI_HOLIDAYS: Record<string, string> = {
  // 2024 (2567)
  '2024-02-24': 'วันมาฆบูชา',
  '2024-02-26': 'วันชดเชยวันมาฆบูชา',
  '2024-04-08': 'วันชดเชยวันจักรี',
  '2024-04-16': 'วันชดเชยวันสงกรานต์',
  '2024-05-06': 'วันชดเชยวันฉัตรมงคล',
  '2024-05-22': 'วันวิสาขบูชา',
  '2024-07-20': 'วันอาสาฬหบูชา',
  '2024-07-21': 'วันเข้าพรรษา',
  '2024-07-22': 'วันชดเชยวันอาสาฬหบูชา',
  '2024-07-29': 'วันชดเชยวันเฉลิมฯ ร.10',
  '2024-10-14': 'วันชดเชยวันนวมินทรมหาราช',
  // 2025 (2568)
  '2025-02-12': 'วันมาฆบูชา',
  '2025-04-07': 'วันชดเชยวันจักรี',
  '2025-04-16': 'วันชดเชยวันสงกรานต์',
  '2025-05-05': 'วันชดเชยวันฉัตรมงคล',
  '2025-05-11': 'วันวิสาขบูชา',
  '2025-05-12': 'วันชดเชยวันวิสาขบูชา',
  '2025-07-10': 'วันอาสาฬหบูชา',
  '2025-07-11': 'วันเข้าพรรษา',
  // 2026 (2569)
  '2026-01-02': 'วันหยุดพิเศษปีใหม่',
  '2026-03-03': 'วันมาฆบูชา',
  '2026-05-31': 'วันวิสาขบูชา',
  '2026-06-01': 'วันชดเชยวันวิสาขบูชา',
  '2026-07-29': 'วันอาสาฬหบูชา',
  '2026-07-30': 'วันเข้าพรรษา',
  '2026-12-07': 'วันชดเชยวันพ่อแห่งชาติ',
  // 2027 (2570)
  '2027-02-21': 'วันมาฆบูชา',
  '2027-02-22': 'วันชดเชยวันมาฆบูชา',
  '2027-05-20': 'วันวิสาขบูชา',
  '2027-07-18': 'วันอาสาฬหบูชา',
  '2027-07-19': 'วันเข้าพรรษา',
  '2027-07-20': 'วันชดเชยวันอาสาฬหบูชา',
  '2027-10-25': 'วันชดเชยวันปิยมหาราช',
  '2027-12-06': 'วันชดเชยวันพ่อแห่งชาติ',
  // 2028 (2571)
  '2028-02-10': 'วันมาฆบูชา',
  '2028-05-08': 'วันวิสาขบูชา',
  '2028-07-06': 'วันอาสาฬหบูชา',
  '2028-07-07': 'วันเข้าพรรษา',
};

export function getThaiPublicHoliday(dateKey: string): string | null {
  const clean = dateKey.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  if (YEARLY_THAI_HOLIDAYS[clean]) return YEARLY_THAI_HOLIDAYS[clean];
  const mmdd = clean.slice(5, 10);
  return FIXED_THAI_HOLIDAYS[mmdd] ?? null;
}

export function isWeekendOrHoliday(dateKey: string): {
  isWeekend: boolean;
  isSaturday: boolean;
  isSunday: boolean;
  holidayName: string | null;
} {
  const clean = dateKey.slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { isWeekend: false, isSaturday: false, isSunday: false, holidayName: null };
  }
  const d = new Date(
    Number.parseInt(match[1], 10),
    Number.parseInt(match[2], 10) - 1,
    Number.parseInt(match[3], 10)
  );
  const day = d.getDay();
  const isSunday = day === 0;
  const isSaturday = day === 6;
  return {
    isWeekend: isSunday || isSaturday,
    isSaturday,
    isSunday,
    holidayName: getThaiPublicHoliday(clean),
  };
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/**
 * Checks if a given start/end ISO datetime falls outside configured working hours
 * or falls on a weekend / Thai public holiday.
 */
export function isOutsideWorkingHours(
  startIso: string,
  endIso: string,
  workingHoursStart = '08:00',
  workingHoursEnd = '16:30'
): { isOutside: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!startIso || !endIso) return { isOutside: false, reasons };

  const startKey = startIso.slice(0, 10);
  const endKey = endIso.slice(0, 10);
  const startTime = startIso.slice(11, 16);
  const endTime = endIso.slice(11, 16);

  const startCheck = isWeekendOrHoliday(startKey);
  const endCheck = startKey === endKey ? startCheck : isWeekendOrHoliday(endKey);

  if (startCheck.holidayName) {
    reasons.push(`วันหยุดนักขัตฤกษ์ (${startCheck.holidayName})`);
  } else if (endCheck.holidayName && endKey !== startKey) {
    reasons.push(`วันหยุดนักขัตฤกษ์ (${endCheck.holidayName})`);
  }

  if (startCheck.isWeekend || endCheck.isWeekend) {
    reasons.push('วันเสาร์-อาทิตย์');
  }

  const workStartMin = parseTimeToMinutes(workingHoursStart);
  const workEndMin = parseTimeToMinutes(workingHoursEnd);
  const sMin = parseTimeToMinutes(startTime);
  const eMin = parseTimeToMinutes(endTime);

  if (sMin < workStartMin || eMin > workEndMin || sMin > workEndMin || eMin < workStartMin) {
    reasons.push(`นอกช่วงเวลาทำการ (${workingHoursStart} – ${workingHoursEnd} น.)`);
  }

  return { isOutside: reasons.length > 0, reasons };
}

export function validateSchoolEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase();
  return /^[^\s@]+@srinan\.ac\.th$/.test(trimmed);
}

export function resolveAccountByEmail(
  email: string,
  accounts: AuthorizedAccount[]
): AuthorizedAccount | null {
  const normalized = email.trim().toLowerCase();
  return accounts.find((acc) => acc.email.trim().toLowerCase() === normalized) ?? null;
}

/**
 * Normalizes a StudioRequest into an array of one or more TimeSlots.
 */
export function getStudioSlots(req: StudioRequest): TimeSlot[] {
  if (req.timeSlots && req.timeSlots.length > 0) {
    return req.timeSlots;
  }
  return [{ startDateTime: req.startDateTime, endDateTime: req.endDateTime }];
}

/**
 * Calculates inclusive or fractional borrowing duration in days (minimum 1 day when valid).
 * Returns 0 if dates are invalid or returnDateTime <= borrowDateTime.
 */
export function calculateDurationDays(borrowDateTime: string, returnDateTime: string): number {
  if (!borrowDateTime || !returnDateTime) return 0;
  const start = new Date(borrowDateTime);
  const end = new Date(returnDateTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const diffMs = end.getTime() - start.getTime();
  if (diffMs <= 0) return 0;
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.max(1, Math.ceil(diffMs / dayMs));
}

export function doesRequestMatchStudio(
  req: StudioRequest,
  studioId?: string,
  isPrimaryRoom = false
): boolean {
  if (!studioId) return true;
  if (req.studioId) return req.studioId === studioId;
  return isPrimaryRoom;
}

/**
 * Checks whether a proposed studio booking slot overlaps with any APPROVED studio booking
 * (including multi-slot studio requests).
 * Adjacent bookings (e.g. 09:00-11:00 and 11:00-13:00) do NOT conflict.
 */
export function findStudioConflict(
  requests: ServiceRequest[],
  startDateTime: string,
  endDateTime: string,
  excludeRequestId?: string,
  studioId?: string,
  isPrimaryRoom = false
): StudioRequest | null {
  if (!startDateTime || !endDateTime) return null;
  const startMs = new Date(startDateTime).getTime();
  const endMs = new Date(endDateTime).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) return null;

  for (const req of requests) {
    if (req.type !== 'studio') continue;
    if (req.status !== 'approved') continue;
    if (excludeRequestId && req.id === excludeRequestId) continue;
    if (!doesRequestMatchStudio(req, studioId, isPrimaryRoom)) continue;

    const slots = getStudioSlots(req);
    for (const slot of slots) {
      const existingStart = new Date(slot.startDateTime).getTime();
      const existingEnd = new Date(slot.endDateTime).getTime();
      if (startMs < existingEnd && endMs > existingStart) {
        return req;
      }
    }
  }
  return null;
}

/**
 * Checks multiple proposed studio slots against approved bookings and against each other.
 */
export function findMultiSlotStudioConflicts(
  requests: ServiceRequest[],
  slots: TimeSlot[],
  excludeRequestId?: string,
  studioId?: string,
  isPrimaryRoom = false
): { slotIndex: number; message: string; conflictRequest?: StudioRequest } | null {
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    const sMs = new Date(slot.startDateTime).getTime();
    const eMs = new Date(slot.endDateTime).getTime();
    if (Number.isNaN(sMs) || Number.isNaN(eMs) || eMs <= sMs) {
      return {
        slotIndex: i,
        message: `ช่วงเวลาที่ ${i + 1}: วัน-เวลาสิ้นสุดต้องอยู่หลังวัน-เวลาเริ่มต้น`,
      };
    }

    // Check internal overlap between slots in the same form
    for (let j = 0; j < i; j += 1) {
      const prevStart = new Date(slots[j].startDateTime).getTime();
      const prevEnd = new Date(slots[j].endDateTime).getTime();
      if (sMs < prevEnd && eMs > prevStart) {
        return {
          slotIndex: i,
          message: `ช่วงเวลาที่ ${i + 1} ซ้อนทับกับช่วงเวลาที่ ${j + 1} ในคำร้องเดียวกัน`,
        };
      }
    }

    // Check against approved requests
    const conflict = findStudioConflict(
      requests,
      slot.startDateTime,
      slot.endDateTime,
      excludeRequestId,
      studioId,
      isPrimaryRoom
    );
    if (conflict) {
      return {
        slotIndex: i,
        conflictRequest: conflict,
        message: `ช่วงเวลาที่ ${i + 1} ซ้อนทับกับคิวอนุมัติแล้ว (${conflict.docNumber}: ${conflict.activityName})`,
      };
    }
  }
  return null;
}

export interface EquipmentValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates requested equipment rows against current inventory availability,
 * aggregating quantities when the same equipment is added across multiple lines.
 */
export function validateEquipmentSelection(
  lines: Array<{ equipmentId: string; quantity: number }>,
  inventory: EquipmentItem[]
): EquipmentValidationResult {
  if (lines.length === 0) {
    return { valid: false, error: 'กรุณาเลือกรายการอุปกรณ์อย่างน้อย 1 รายการ' };
  }

  const requestedTotals = new Map<string, number>();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.equipmentId) {
      return { valid: false, error: `กรุณาเลือกอุปกรณ์ในแถวที่ ${i + 1}` };
    }
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      return { valid: false, error: `จำนวนที่ยืมในแถวที่ ${i + 1} ต้องมากกว่า 0` };
    }
    requestedTotals.set(
      line.equipmentId,
      (requestedTotals.get(line.equipmentId) ?? 0) + line.quantity
    );
  }

  for (const [equipmentId, totalNeeded] of requestedTotals.entries()) {
    const item = inventory.find((eq) => eq.id === equipmentId);
    if (!item) {
      return { valid: false, error: 'ไม่พบข้อมูลอุปกรณ์ที่เลือกในคลัง' };
    }
    if (item.isHidden) {
      return { valid: false, error: `อุปกรณ์ "${item.name}" ถูกซ่อนจากรายการยืมชั่วคราว` };
    }
    if (item.status !== 'active') {
      return { valid: false, error: `อุปกรณ์ "${item.name}" อยู่ระหว่างซ่อมบำรุง` };
    }
    if (totalNeeded > item.availableQty) {
      return {
        valid: false,
        error: `อุปกรณ์ "${item.name}" มีคงเหลือ ${item.availableQty} ${item.unit} (ขอเบิกทั้งหมด ${totalNeeded} ${item.unit})`,
      };
    }
  }

  return { valid: true };
}

export function isEquipmentVisibleForBorrow(item: EquipmentItem): boolean {
  return !item.isHidden;
}

export function isStudioRoomVisibleForBooking(room: StudioRoom): boolean {
  return !room.isHidden;
}

export interface EquipmentPickerFilterResult {
  groupItems: EquipmentItem[];
  hasExactGroupItems: boolean;
  availabilityScopedItems: EquipmentItem[];
  categories: Array<{ name: string; count: number }>;
  filteredItems: EquipmentItem[];
}

export function filterEquipmentForPicker(params: {
  inventory: EquipmentItem[];
  equipmentGroup: HeadUnit;
  configuredCategories: EquipmentCategoryConfig[];
  availableOnly: boolean;
  selectedCategory: string;
  searchQuery: string;
}): EquipmentPickerFilterResult {
  const {
    inventory,
    equipmentGroup,
    configuredCategories,
    availableOnly,
    selectedCategory,
    searchQuery,
  } = params;

  const visibleActive = inventory.filter((eq) => eq.status === 'active' && !eq.isHidden);
  const exactGroup = visibleActive.filter(
    (eq) => getCategoryHeadUnit(eq.category, configuredCategories) === equipmentGroup
  );
  const hasExactGroupItems = exactGroup.length > 0;
  const groupItems = hasExactGroupItems ? exactGroup : visibleActive;
  const availabilityScopedItems = availableOnly
    ? groupItems.filter((eq) => eq.availableQty > 0)
    : groupItems;

  const orderedNames: string[] = [];
  for (const cfg of configuredCategories) {
    if (groupItems.some((eq) => eq.category === cfg.name) && !orderedNames.includes(cfg.name)) {
      orderedNames.push(cfg.name);
    }
  }
  for (const eq of groupItems) {
    if (eq.category && !orderedNames.includes(eq.category)) {
      orderedNames.push(eq.category);
    }
  }

  const categories = orderedNames.map((catName) => ({
    name: catName,
    count: availabilityScopedItems.filter((eq) => eq.category === catName).length,
  }));

  const q = searchQuery.trim().toLowerCase();
  const filteredItems = availabilityScopedItems.filter((eq) => {
    if (selectedCategory !== 'all' && eq.category !== selectedCategory) return false;
    if (q) {
      const haystack = `${eq.code} ${eq.name} ${eq.category}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return {
    groupItems,
    hasExactGroupItems,
    availabilityScopedItems,
    categories,
    filteredItems,
  };
}

/**
 * Deducts approved equipment quantities from inventory safely.
 */
export function applyStockDeduction(
  inventory: EquipmentItem[],
  lines: RequestedEquipmentLine[]
): EquipmentItem[] {
  const deductMap = new Map<string, number>();
  for (const line of lines) {
    deductMap.set(line.equipmentId, (deductMap.get(line.equipmentId) ?? 0) + line.quantity);
  }

  return inventory.map((item) => {
    const qty = deductMap.get(item.id);
    if (!qty) return item;
    return {
      ...item,
      availableQty: Math.max(0, item.availableQty - qty),
    };
  });
}

/**
 * Restores returned equipment quantities into inventory without exceeding totalQty.
 */
export function applyStockRestore(
  inventory: EquipmentItem[],
  lines: RequestedEquipmentLine[]
): EquipmentItem[] {
  const restoreMap = new Map<string, number>();
  for (const line of lines) {
    restoreMap.set(line.equipmentId, (restoreMap.get(line.equipmentId) ?? 0) + line.quantity);
  }

  return inventory.map((item) => {
    const qty = restoreMap.get(item.id);
    if (!qty) return item;
    return {
      ...item,
      availableQty: Math.min(item.totalQty, item.availableQty + qty),
    };
  });
}

/**
 * Generates official document number e.g. ศน.ศส.01-69/001 or ศน.ศส.02-70/001
 */
export function generateDocNumber(
  type: RequestType,
  existingRequests: ServiceRequest[],
  academicYear?: string,
  referenceDate: Date = new Date()
): string {
  const prefix = type === 'equipment' ? 'ศน.ศส.01' : 'ศน.ศส.02';
  const thaiYearFull =
    academicYear && /^\d{4}$/.test(academicYear)
      ? Number.parseInt(academicYear, 10)
      : referenceDate.getFullYear() + 543;
  const thaiYearShort = String(thaiYearFull % 100).padStart(2, '0');
  const fullPrefix = `${prefix}-${thaiYearShort}/`;

  let maxSeq = 0;
  for (const req of existingRequests) {
    if (req.docNumber.startsWith(fullPrefix)) {
      const seqPart = Number.parseInt(req.docNumber.slice(fullPrefix.length), 10);
      if (!Number.isNaN(seqPart) && seqPart > maxSeq) {
        maxSeq = seqPart;
      }
    }
  }

  return `${fullPrefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function isEquipmentOverdue(req: EquipmentRequest, now: Date = new Date()): boolean {
  if (req.status !== 'borrowed' && req.status !== 'return_pending_staff') return false;
  const due = new Date(req.returnDateTime);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < now.getTime();
}

/**
 * Returns true once a request has received preliminary staff approval (forwarded)
 * or final approval / active loan / returned status.
 */
export function hasPreliminaryApproval(req: ServiceRequest): boolean {
  if (req.staffReview?.decision === 'forwarded') return true;
  return (
    req.status === 'pending_head' ||
    req.status === 'approved' ||
    req.status === 'borrowed' ||
    req.status === 'return_pending_staff' ||
    req.status === 'return_pending_head' ||
    req.status === 'returned'
  );
}

/**
 * Edit permission rule:
 * - Admin: full edit access
 * - Head: can edit while pending review/approval (before final approval)
 * - Staff: can edit ONLY before preliminary approval (status === 'pending_staff')
 * - User: can edit their own request ONLY before preliminary approval (status === 'pending_staff')
 */
export function canEditRequest(
  req: ServiceRequest,
  role: UserRole,
  currentUserEmail: string
): boolean {
  if (role === 'admin') return true;
  if (role === 'head') {
    return req.status === 'pending_staff' || req.status === 'pending_head';
  }
  const hasPreApproval = hasPreliminaryApproval(req);
  if (hasPreApproval || req.status !== 'pending_staff') return false;
  if (role === 'staff') return true;
  if (role === 'user') {
    const clean = currentUserEmail.trim().toLowerCase();
    return Boolean(clean) && req.createdByEmail.trim().toLowerCase() === clean;
  }
  return false;
}

/**
 * Delete permission rule:
 * - Admin: full delete access
 * - Head: can delete while not yet finalized
 * - Staff: can delete ONLY if no preliminary approval yet (status === 'pending_staff')
 * - User: can delete their own request ONLY if no preliminary approval yet (status === 'pending_staff')
 */
export function canDeleteRequest(
  req: ServiceRequest,
  role: UserRole,
  currentUserEmail: string
): boolean {
  if (role === 'admin') return true;
  if (role === 'head') {
    return req.status === 'pending_staff' || req.status === 'pending_head';
  }
  const hasPreApproval = hasPreliminaryApproval(req);
  if (hasPreApproval || req.status !== 'pending_staff') return false;
  if (role === 'staff') return true;
  if (role === 'user') {
    const clean = currentUserEmail.trim().toLowerCase();
    return Boolean(clean) && req.createdByEmail.trim().toLowerCase() === clean;
  }
  return false;
}

/**
 * Returns true when a request is finished/closed or its scheduled time has already passed.
 * Used to subtly dim completed/past items across tables and request lists.
 */
export function isRequestCompletedOrPast(req: ServiceRequest, now: Date = new Date()): boolean {
  if (req.status === 'returned' || req.status === 'rejected') return true;
  if (req.type === 'studio' && req.status === 'approved') {
    const slots = getStudioSlots(req);
    const latestEndMs = slots.reduce((maxMs, slot) => {
      const endMs = new Date(slot.endDateTime).getTime();
      return Number.isNaN(endMs) ? maxMs : Math.max(maxMs, endMs);
    }, 0);
    if (latestEndMs > 0 && latestEndMs < now.getTime()) {
      return true;
    }
  }
  return false;
}

/**
 * Groups non-rejected equipment requests across every YYYY-MM-DD date from borrowDateTime to returnDateTime.
 */
export function getEquipmentLoansByDate(
  requests: ServiceRequest[]
): Map<string, EquipmentRequest[]> {
  const map = new Map<string, EquipmentRequest[]>();
  for (const req of requests) {
    if (req.type !== 'equipment') continue;
    if (req.status === 'rejected') continue;
    const startKey = req.borrowDateTime.slice(0, 10);
    const endKey = req.returnDateTime.slice(0, 10);
    const sMatch = startKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const eMatch = endKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!sMatch || !eMatch) continue;

    const cursor = new Date(
      Number.parseInt(sMatch[1], 10),
      Number.parseInt(sMatch[2], 10) - 1,
      Number.parseInt(sMatch[3], 10)
    );
    const endDate = new Date(
      Number.parseInt(eMatch[1], 10),
      Number.parseInt(eMatch[2], 10) - 1,
      Number.parseInt(eMatch[3], 10)
    );

    let safetyDays = 0;
    while (cursor.getTime() <= endDate.getTime() && safetyDays < 60) {
      const key = toDateKey(cursor);
      const list = map.get(key) ?? [];
      list.push(req);
      map.set(key, list);
      cursor.setDate(cursor.getDate() + 1);
      safetyDays += 1;
    }
  }

  for (const list of map.values()) {
    list.sort((a, b) => a.borrowDateTime.localeCompare(b.borrowDateTime));
  }
  return map;
}

export function isStaffOrHigher(role: UserRole): boolean {
  return role === 'staff' || role === 'head' || role === 'admin';
}

export function getAllowedTabsForRole(role: UserRole): NavTab[] {
  switch (role) {
    case 'user':
      return ['dashboard', 'form-01', 'form-02', 'requests'];
    case 'staff':
      return ['dashboard', 'form-01', 'form-02', 'requests', 'inventory', 'analytics'];
    case 'head':
      return ['dashboard', 'form-01', 'form-02', 'requests', 'inventory', 'analytics', 'settings'];
    case 'admin':
      return ['dashboard', 'form-01', 'form-02', 'requests', 'inventory', 'analytics', 'settings'];
  }
}

export function getStatusLabel(status: RequestStatus): string {
  switch (status) {
    case 'pending_staff':
      return 'รอเจ้าหน้าที่ตรวจสอบ';
    case 'pending_head':
      return 'รอหัวหน้างานฯ อนุมัติ';
    case 'borrowed':
      return 'กำลังยืมใช้งาน';
    case 'return_pending_staff':
      return 'แจ้งคืนแล้ว (รอตรวจรับ)';
    case 'return_pending_head':
      return 'ตรวจรับแล้ว (รอลงนามรับทราบ)';
    case 'returned':
      return 'คืนอุปกรณ์เรียบร้อย';
    case 'approved':
      return 'อนุมัติใช้งานแล้ว';
    case 'rejected':
      return 'ไม่อนุญาต';
  }
}

export function getHeadUnitLabel(unit: HeadUnit): string {
  return unit === 'media_head' ? 'หัวหน้างานศูนย์พัฒนาสื่อฯ' : 'หัวหน้างานโสตทัศนศึกษา';
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'user':
      return 'ผู้ใช้งานทั่วไป (ครู/นักเรียน)';
    case 'staff':
      return 'เจ้าหน้าที่สื่อและโสตฯ (Staff)';
    case 'head':
      return 'หัวหน้างานฯ (Head)';
    case 'admin':
      return 'ผู้ดูแลระบบ (Admin)';
  }
}

function parseLocalDateParts(isoStr: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} | null {
  if (!isoStr) return null;
  const match = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (match) {
    return {
      year: Number.parseInt(match[1], 10),
      month: Number.parseInt(match[2], 10),
      day: Number.parseInt(match[3], 10),
      hour: match[4] ? Number.parseInt(match[4], 10) : 0,
      minute: match[5] ? Number.parseInt(match[5], 10) : 0,
    };
  }
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return null;
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
  };
}

/**
 * Formats date strictly in Thailand DD/MM/YYYY Buddhist Era format (วว/ดด/ปปปป)
 */
export function formatThaiDate(isoStr: string): string {
  const p = parseLocalDateParts(isoStr);
  if (!p) return isoStr || '-';
  const dd = String(p.day).padStart(2, '0');
  const mm = String(p.month).padStart(2, '0');
  const yyyy = p.year + 543;
  return `${dd}/${mm}/${yyyy}`;
}

export function formatThaiDateFull(isoStr: string): string {
  return formatThaiDate(isoStr);
}

/**
 * Formats date & 24-hour time in Thailand format: วว/ดด/ปปปป HH:mm น.
 */
export function formatThaiDateTime(isoStr: string): string {
  const p = parseLocalDateParts(isoStr);
  if (!p) return isoStr || '-';
  const hh = String(p.hour).padStart(2, '0');
  const mi = String(p.minute).padStart(2, '0');
  return `${formatThaiDate(isoStr)} ${hh}:${mi} น.`;
}

/**
 * Formats 24-hour time range: HH:mm – HH:mm น.
 */
export function formatTimeRange(startIso: string, endIso: string): string {
  const s = parseLocalDateParts(startIso);
  const e = parseLocalDateParts(endIso);
  if (!s || !e) return '-';
  const fmt = (p: { hour: number; minute: number }) =>
    `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  return `${fmt(s)} – ${fmt(e)} น.`;
}

/**
 * Converts Thailand DD/MM/YYYY (BE or AD), DD-MM-YYYY, DD.MM.YYYY, or ISO YYYY-MM-DD
 * string to ISO YYYY-MM-DD string. Returns null if invalid.
 */
export function parseThaiDateToIso(thaiDate: string): string | null {
  const trimmed = thaiDate.trim();
  if (!trimmed) return null;

  // Support ISO YYYY-MM-DD if pasted directly
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const rawYear = Number.parseInt(isoMatch[1], 10);
    const month = Number.parseInt(isoMatch[2], 10);
    const day = Number.parseInt(isoMatch[3], 10);
    const yearAD = rawYear >= 2400 ? rawYear - 543 : rawYear;
    if (month < 1 || month > 12 || day < 1 || day > 31 || yearAD < 1900 || yearAD > 2200) {
      return null;
    }
    const testDate = new Date(yearAD, month - 1, day);
    if (
      testDate.getFullYear() !== yearAD ||
      testDate.getMonth() !== month - 1 ||
      testDate.getDate() !== day
    ) {
      return null;
    }
    return `${yearAD}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  const match = trimmed.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/);
  if (!match) return null;
  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const yearInput = Number.parseInt(match[3], 10);
  const yearAD = yearInput >= 2400 ? yearInput - 543 : yearInput;
  if (month < 1 || month > 12 || day < 1 || day > 31 || yearAD < 1900 || yearAD > 2200) {
    return null;
  }
  const testDate = new Date(yearAD, month - 1, day);
  if (
    testDate.getFullYear() !== yearAD ||
    testDate.getMonth() !== month - 1 ||
    testDate.getDate() !== day
  ) {
    return null;
  }
  return `${yearAD}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Parses 24-hour typed time such as "08:30", "8:30", "16.45", or "0830" into padded HH & mm.
 */
export function parseTypedTime24h(raw: string): { hour: string; minute: string } | null {
  const cleaned = raw.trim().replace(/\s*น\.?$/, '');
  if (!cleaned) return null;
  let hourNum: number;
  let minuteNum: number;

  const colonMatch = cleaned.match(/^(\d{1,2})[:.](\d{1,2})$/);
  if (colonMatch) {
    hourNum = Number.parseInt(colonMatch[1], 10);
    minuteNum = Number.parseInt(colonMatch[2], 10);
  } else if (/^\d{4}$/.test(cleaned)) {
    hourNum = Number.parseInt(cleaned.slice(0, 2), 10);
    minuteNum = Number.parseInt(cleaned.slice(2, 4), 10);
  } else {
    return null;
  }

  if (hourNum < 0 || hourNum > 23 || minuteNum < 0 || minuteNum > 59) {
    return null;
  }
  return {
    hour: String(hourNum).padStart(2, '0'),
    minute: String(minuteNum).padStart(2, '0'),
  };
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Date into local YYYY-MM-DDTHH:mm (24-hour local clock) for accurate action timestamps.
 */
export function toLocalDateTimeIso(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${toDateKey(date)}T${hh}:${mi}`;
}

export interface PaginatedResult<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  startIndex: number;
  endIndex: number;
}

export function paginateItems<T>(
  allItems: T[],
  page: number,
  pageSize: number
): PaginatedResult<T> {
  const safeSize = Math.max(1, pageSize);
  const totalItems = allItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safeSize;
  const items = allItems.slice(start, start + safeSize);
  return {
    items,
    totalItems,
    totalPages,
    currentPage,
    startIndex: totalItems === 0 ? 0 : start + 1,
    endIndex: Math.min(start + safeSize, totalItems),
  };
}

export function validateAcademicYear(year: string): boolean {
  const trimmed = year.trim();
  if (!/^\d{4}$/.test(trimmed)) return false;
  const num = Number.parseInt(trimmed, 10);
  return num >= 2550 && num <= 2650;
}

export interface ImportantAlertItem {
  id: string;
  severity: 'danger' | 'warning' | 'success' | 'info';
  title: string;
  detail: string;
  docNumber?: string;
  dismissible: boolean;
}

/**
 * Builds account-scoped alerts for the current user's own requests (and role-assigned queue for staff/head/admin).
 * Overdue alerts have `dismissible: false` so they cannot be hidden until returned.
 */
export function buildImportantAlerts(
  requests: ServiceRequest[],
  role: UserRole,
  now: Date = new Date(),
  currentUserEmail = '',
  headUnit: HeadUnit = 'media_head'
): ImportantAlertItem[] {
  const alerts: ImportantAlertItem[] = [];
  const cleanEmail = currentUserEmail.trim().toLowerCase();

  // Strictly match requests belonging to the logged-in account
  const ownRequests = cleanEmail
    ? requests.filter((r) => r.createdByEmail.trim().toLowerCase() === cleanEmail)
    : [];

  // 1. Overdue equipment returns (non-dismissible!)
  // Users see only their own overdue loans; staff/head/admin see their own + overdue loans requiring follow-up
  const overdueSource = role === 'user' ? ownRequests : requests;
  const overdueList = overdueSource.filter(
    (r): r is EquipmentRequest => r.type === 'equipment' && isEquipmentOverdue(r, now)
  );
  for (const ov of overdueList.slice(0, 3)) {
    alerts.push({
      id: `overdue-${ov.id}`,
      severity: 'danger',
      title: `เกินกำหนดคืนอุปกรณ์ (${ov.docNumber})`,
      detail: `${ov.requester.fullName} · กำหนดคืน ${formatThaiDateTime(ov.returnDateTime)}`,
      docNumber: ov.docNumber,
      dismissible: false,
    });
  }

  // 2. Own rejected requests (dismissible)
  const rejectedOwn = [...ownRequests]
    .filter((r) => r.status === 'rejected')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const rej of rejectedOwn.slice(0, 2)) {
    const reason = rej.headApproval?.comment || rej.staffReview?.note || 'กรุณาตรวจสอบรายละเอียด';
    alerts.push({
      id: `rejected-${rej.id}`,
      severity: 'warning',
      title:
        rej.type === 'studio'
          ? `คำร้องขอใช้ห้องสตูดิโอไม่ได้รับอนุมัติ (${rej.docNumber})`
          : `คำร้องยืมอุปกรณ์ไม่ได้รับอนุมัติ (${rej.docNumber})`,
      detail: `เหตุผล: ${reason}`,
      docNumber: rej.docNumber,
      dismissible: true,
    });
  }

  // 3. Own recently approved studio / equipment requests (non-past, dismissible)
  const approvedOwn = [...ownRequests]
    .filter(
      (r) =>
        (r.status === 'approved' || r.status === 'borrowed') &&
        !isRequestCompletedOrPast(r, now) &&
        !(r.type === 'equipment' && isEquipmentOverdue(r, now))
    )
    .sort((a, b) => {
      const aTime = a.headApproval?.approvedAt || a.createdAt;
      const bTime = b.headApproval?.approvedAt || b.createdAt;
      return bTime.localeCompare(aTime);
    });
  for (const latest of approvedOwn.slice(0, 2)) {
    alerts.push({
      id: `approved-${latest.id}`,
      severity: 'success',
      title:
        latest.type === 'studio'
          ? `อนุมัติใช้ห้องสตูดิโอแล้ว (${latest.docNumber})`
          : `อนุมัติยืมอุปกรณ์แล้ว (${latest.docNumber})`,
      detail:
        latest.type === 'studio'
          ? `${latest.activityName} (${formatThaiDate(latest.startDateTime)} ${formatTimeRange(latest.startDateTime, latest.endDateTime)})`
          : `${latest.purpose} · กำหนดคืน ${formatThaiDateTime(latest.returnDateTime)}`,
      docNumber: latest.docNumber,
      dismissible: true,
    });
  }

  // 4. Role-specific pending action count notice (dismissible)
  if (role === 'staff' || role === 'head' || role === 'admin') {
    const waitingCount = requests.filter((r) => {
      if (role === 'staff') {
        return r.status === 'pending_staff' || r.status === 'return_pending_staff';
      }
      if (role === 'head') {
        const assignedUnit: HeadUnit =
          r.staffReview?.assignedHeadUnit ||
          (r.type === 'studio' ? 'media_head' : r.equipmentGroup || 'media_head');
        return (
          (r.status === 'pending_head' || r.status === 'return_pending_head') &&
          assignedUnit === headUnit
        );
      }
      return (
        r.status === 'pending_staff' ||
        r.status === 'pending_head' ||
        r.status === 'return_pending_staff' ||
        r.status === 'return_pending_head'
      );
    }).length;
    if (waitingCount > 0) {
      alerts.push({
        id: `role-pending-${role}-${headUnit}-${waitingCount}`,
        severity: 'info',
        title: `มีคำร้องรอการดำเนินการของคุณ ${waitingCount} รายการ`,
        detail: 'กรุณาตรวจสอบหรือพิจารณาอนุมัติในเมนูจัดการคำร้อง',
        dismissible: true,
      });
    }
  }

  return alerts;
}

export interface EquipmentBorrowerRecord {
  requestId: string;
  docNumber: string;
  borrowerName: string;
  departmentOrGrade: string;
  phone: string;
  quantity: number;
  borrowDateTime: string;
  returnDateTime: string;
  status: RequestStatus;
  overdue: boolean;
}

export function getCurrentEquipmentBorrowers(
  equipmentId: string,
  requests: ServiceRequest[],
  now: Date = new Date()
): EquipmentBorrowerRecord[] {
  const activeStatuses: RequestStatus[] = [
    'borrowed',
    'return_pending_staff',
    'return_pending_head',
  ];
  const records: EquipmentBorrowerRecord[] = [];
  for (const req of requests) {
    if (req.type !== 'equipment') continue;
    if (!activeStatuses.includes(req.status)) continue;
    const qty = req.items
      .filter((line) => line.equipmentId === equipmentId)
      .reduce((sum, line) => sum + line.quantity, 0);
    if (qty <= 0) continue;
    records.push({
      requestId: req.id,
      docNumber: req.docNumber,
      borrowerName: req.requester.fullName,
      departmentOrGrade:
        req.requester.type === 'teacher'
          ? req.requester.department || 'ครู/บุคลากร'
          : `นักเรียน ${req.requester.grade || '-'}`,
      phone: req.requester.phone,
      quantity: qty,
      borrowDateTime: req.borrowDateTime,
      returnDateTime: req.returnDateTime,
      status: req.status,
      overdue: isEquipmentOverdue(req, now),
    });
  }
  return records;
}

export function getEquipmentBorrowHistory(
  equipmentId: string,
  requests: ServiceRequest[],
  now: Date = new Date()
): EquipmentBorrowerRecord[] {
  const records: EquipmentBorrowerRecord[] = [];
  for (const req of requests) {
    if (req.type !== 'equipment') continue;
    const qty = req.items
      .filter((line) => line.equipmentId === equipmentId)
      .reduce((sum, line) => sum + line.quantity, 0);
    if (qty <= 0) continue;
    records.push({
      requestId: req.id,
      docNumber: req.docNumber,
      borrowerName: req.requester.fullName,
      departmentOrGrade:
        req.requester.type === 'teacher'
          ? req.requester.department || 'ครู/บุคลากร'
          : `นักเรียน ${req.requester.grade || '-'}`,
      phone: req.requester.phone,
      quantity: qty,
      borrowDateTime: req.borrowDateTime,
      returnDateTime: req.returnDateTime,
      status: req.status,
      overdue: isEquipmentOverdue(req, now),
    });
  }
  return records.sort((a, b) => b.borrowDateTime.localeCompare(a.borrowDateTime));
}

export interface StudioCurrentStatus {
  inUseNow: boolean;
  activeBooking: StudioRequest | null;
  activeSlot: TimeSlot | null;
  upcomingToday: Array<{ request: StudioRequest; slot: TimeSlot }>;
}

export function getStudioLiveStatus(
  requests: ServiceRequest[],
  now: Date = new Date()
): StudioCurrentStatus {
  return getStudioLiveStatusForRoom(requests, undefined, false, now);
}

export function getStudioLiveStatusForRoom(
  requests: ServiceRequest[],
  studioId?: string,
  isPrimaryRoom = false,
  now: Date = new Date()
): StudioCurrentStatus {
  const nowMs = now.getTime();
  const todayKey = toDateKey(now);
  let activeBooking: StudioRequest | null = null;
  let activeSlot: TimeSlot | null = null;
  const upcomingToday: Array<{ request: StudioRequest; slot: TimeSlot }> = [];

  for (const req of requests) {
    if (req.type !== 'studio' || req.status !== 'approved') continue;
    if (!doesRequestMatchStudio(req, studioId, isPrimaryRoom)) continue;
    for (const slot of getStudioSlots(req)) {
      const sMs = new Date(slot.startDateTime).getTime();
      const eMs = new Date(slot.endDateTime).getTime();
      if (nowMs >= sMs && nowMs < eMs) {
        activeBooking = req;
        activeSlot = slot;
      } else if (slot.startDateTime.slice(0, 10) === todayKey && sMs > nowMs) {
        upcomingToday.push({ request: req, slot });
      }
    }
  }

  upcomingToday.sort((a, b) => a.slot.startDateTime.localeCompare(b.slot.startDateTime));

  return {
    inUseNow: Boolean(activeBooking),
    activeBooking,
    activeSlot,
    upcomingToday,
  };
}

export interface DashboardMetrics {
  pendingCount: number;
  borrowedItemUnits: number;
  borrowedRequestCount: number;
  overdueCount: number;
  todayStudioCount: number;
}

export function computeDashboardMetrics(
  requests: ServiceRequest[],
  now: Date = new Date()
): DashboardMetrics {
  const todayKey = toDateKey(now);
  let pendingCount = 0;
  let borrowedItemUnits = 0;
  let borrowedRequestCount = 0;
  let overdueCount = 0;
  let todayStudioCount = 0;

  for (const req of requests) {
    if (
      req.status === 'pending_staff' ||
      req.status === 'pending_head' ||
      req.status === 'return_pending_staff' ||
      req.status === 'return_pending_head'
    ) {
      pendingCount += 1;
    }

    if (req.type === 'equipment') {
      if (
        req.status === 'borrowed' ||
        req.status === 'return_pending_staff' ||
        req.status === 'return_pending_head'
      ) {
        borrowedRequestCount += 1;
        borrowedItemUnits += req.items.reduce((sum, item) => sum + item.quantity, 0);
      }
      if (isEquipmentOverdue(req, now)) {
        overdueCount += 1;
      }
    } else if (req.type === 'studio' && req.status === 'approved') {
      const hasTodaySlot = getStudioSlots(req).some(
        (slot) => slot.startDateTime.slice(0, 10) === todayKey
      );
      if (hasTodaySlot) {
        todayStudioCount += 1;
      }
    }
  }

  return {
    pendingCount,
    borrowedItemUnits,
    borrowedRequestCount,
    overdueCount,
    todayStudioCount,
  };
}

export const UNAUTHORIZED_EMAIL_MESSAGE =
  'ขออภัย ระบบอนุญาตเฉพาะอีเมล @srinan.ac.th เท่านั้น';

/**
 * Recursively strips `undefined` properties because Cloud Firestore rejects undefined values.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefined(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

/**
 * Strictly checks that an email belongs to the institutional @srinan.ac.th domain.
 * Rejects all personal/external domains (e.g., @gmail.com) unconditionally.
 */
export function isAllowedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (
    normalized.endsWith('@srinan.ac.th') &&
    normalized.indexOf('@') > 0 &&
    !/\s/.test(normalized)
  );
}

export function normalizeEmailKey(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function normalizeFirestoreRole(rawRole: unknown): UserRole | null {
  if (typeof rawRole !== 'string') return null;
  const cleaned = rawRole.trim().toLowerCase();
  if (cleaned === 'admin' || cleaned === 'head' || cleaned === 'staff' || cleaned === 'user') {
    return cleaned;
  }
  return null;
}

export function normalizeHeadDepartment(raw: unknown): HeadUnit | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'av_head' || cleaned.includes('โสต') || cleaned === 'av') {
    return 'av_head';
  }
  if (cleaned === 'media_head' || cleaned.includes('สื่อ') || cleaned === 'media') {
    return 'media_head';
  }
  return undefined;
}

/**
 * Resolves the single authoritative role & headDepartment strictly from `users/{emailKey}`.
 * Non-@srinan.ac.th emails always resolve to `'user'`.
 */
export function resolveUserAccessFromDoc(params: {
  email: string | null | undefined;
  userDoc?: {
    role?: unknown;
    headDepartment?: unknown;
    subRole?: unknown;
    headUnit?: unknown;
  } | null;
}): { role: UserRole; headDepartment?: HeadUnit } {
  if (!isAllowedEmail(params.email)) {
    return { role: 'user' };
  }
  const role = normalizeFirestoreRole(params.userDoc?.role) ?? 'user';
  if (role !== 'head') {
    return { role };
  }
  const headDepartment =
    normalizeHeadDepartment(
      params.userDoc?.headDepartment ?? params.userDoc?.subRole ?? params.userDoc?.headUnit
    ) ?? 'media_head';
  return { role: 'head', headDepartment };
}

/**
 * Validates that a custom image source is strictly either an https:// URL
 * or a safe raster image data URL (png/jpeg/webp) — blocking javascript:, http:, and SVG scripts.
 */
export function isSafeImageUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 950_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function resolveEffectiveRole(
  email: string | null | undefined,
  authorizedAccounts: AuthorizedAccount[]
): { role: UserRole; headUnit?: HeadUnit; account: AuthorizedAccount | null } {
  if (!isAllowedEmail(email)) {
    return { role: 'user', account: null };
  }
  const clean = normalizeEmailKey(email);
  const matched =
    authorizedAccounts.find((acc) => normalizeEmailKey(acc.email) === clean) ?? null;
  if (matched) {
    return {
      role: matched.role,
      headUnit: matched.headUnit,
      account: matched,
    };
  }
  return { role: 'user', account: null };
}

/**
 * Enforces strict 1-email = 1-role uniqueness (case-insensitive), keeping the first entry per email.
 */
export function deduplicateAuthorizedAccounts(
  accounts: AuthorizedAccount[]
): AuthorizedAccount[] {
  const seen = new Set<string>();
  const result: AuthorizedAccount[] = [];
  for (const acc of accounts) {
    const cleanEmail = normalizeEmailKey(acc.email);
    if (!cleanEmail || seen.has(cleanEmail)) continue;
    seen.add(cleanEmail);
    result.push({
      ...acc,
      email: cleanEmail,
      headUnit: acc.role === 'head' ? acc.headUnit || 'media_head' : undefined,
    });
  }
  return result;
}

export interface SignatureSizeOption {
  value: SignatureSize;
  label: string;
  description: string;
  imageClasses: string;
}

export const SIGNATURE_SIZE_OPTIONS: SignatureSizeOption[] = [
  {
    value: 'xs',
    label: 'เล็กมาก',
    description: 'กะทัดรัด',
    imageClasses: 'max-h-7 max-w-[96px]',
  },
  {
    value: 'sm',
    label: 'เล็ก',
    description: 'พอดีช่องแคบ',
    imageClasses: 'max-h-9 max-w-[120px]',
  },
  {
    value: 'md',
    label: 'กลาง',
    description: 'มาตรฐาน A4',
    imageClasses: 'max-h-11 max-w-[148px]',
  },
  {
    value: 'lg',
    label: 'ใหญ่',
    description: 'ชัดเจน',
    imageClasses: 'max-h-14 max-w-[172px]',
  },
  {
    value: 'xl',
    label: 'ใหญ่มาก',
    description: 'เต็มกรอบช่อง',
    imageClasses: 'max-h-16 max-w-[196px]',
  },
];

export function normalizeSignatureSize(raw: unknown): SignatureSize {
  if (raw === 'xs' || raw === 'sm' || raw === 'md' || raw === 'lg' || raw === 'xl') {
    return raw;
  }
  return 'md';
}

export function getSignatureSizeClasses(size?: SignatureSize): string {
  const normalized = normalizeSignatureSize(size);
  return (
    SIGNATURE_SIZE_OPTIONS.find((opt) => opt.value === normalized)?.imageClasses ??
    'max-h-11 max-w-[148px]'
  );
}

export function isSafeSignatureDataUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  return (
    /^data:image\/(png|jpeg|jpg|webp);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed) &&
    trimmed.length <= 260_000
  );
}

export interface SignatureRenderState {
  mode: 'image' | 'name' | 'pending';
  signatureUrl?: string;
  signatureSize: SignatureSize;
  printedName?: string;
}

export function resolveSignatureRenderState(params: {
  hasActed: boolean;
  snapUrl?: string;
  snapSize?: SignatureSize;
  signerName?: string;
  actorEmail?: string;
  currentUserEmail?: string;
  currentUserSignatureUrl?: string;
  currentUserSignatureSize?: SignatureSize;
}): SignatureRenderState {
  const cleanSignerName = params.signerName?.trim() || '';
  if (!params.hasActed) {
    return {
      mode: 'pending',
      signatureSize: 'md',
    };
  }

  const cleanCurrentEmail = normalizeEmailKey(params.currentUserEmail);
  const cleanActorEmail = normalizeEmailKey(params.actorEmail);
  const isCurrentUserActor = Boolean(
    cleanCurrentEmail && cleanActorEmail && cleanCurrentEmail === cleanActorEmail
  );

  if (isCurrentUserActor) {
    if (isSafeSignatureDataUrl(params.currentUserSignatureUrl)) {
      return {
        mode: 'image',
        signatureUrl: params.currentUserSignatureUrl!.trim(),
        signatureSize: normalizeSignatureSize(params.currentUserSignatureSize),
        printedName: cleanSignerName || undefined,
      };
    }
    if (cleanSignerName) {
      return {
        mode: 'name',
        signatureSize: normalizeSignatureSize(params.currentUserSignatureSize),
        printedName: cleanSignerName,
      };
    }
    return {
      mode: 'pending',
      signatureSize: 'md',
    };
  }

  if (isSafeSignatureDataUrl(params.snapUrl)) {
    return {
      mode: 'image',
      signatureUrl: params.snapUrl!.trim(),
      signatureSize: normalizeSignatureSize(params.snapSize),
      printedName: cleanSignerName || undefined,
    };
  }

  if (cleanSignerName) {
    return {
      mode: 'name',
      signatureSize: normalizeSignatureSize(params.snapSize),
      printedName: cleanSignerName,
    };
  }

  return {
    mode: 'pending',
    signatureSize: 'md',
  };
}

export function resolveDepartmentSelection(department?: string): {
  departmentSelect: string;
  customDepartment: string;
} {
  const clean = (department ?? '').trim();
  if (!clean) {
    return { departmentSelect: '', customDepartment: '' };
  }
  if ((TEACHER_DEPARTMENTS as readonly string[]).includes(clean)) {
    return { departmentSelect: clean, customDepartment: '' };
  }
  return { departmentSelect: OTHER_DEPARTMENT_VALUE, customDepartment: clean };
}

/**
 * Resolves the current user's previously entered RequesterInfo (Section 1 of forms):
 * 1) Prefers `profileRequester` saved on `users/{emailKey}`,
 * 2) Falls back to the most recent submitted request matching `currentUserEmail`,
 * 3) Returns `null` if the user has never submitted any request before.
 */
export function resolveSavedRequesterInfo(params: {
  profileRequester?: RequesterInfo | null;
  requests: ServiceRequest[];
  currentUserEmail?: string;
}): RequesterInfo | null {
  const p = params.profileRequester;
  if (p && (p.fullName?.trim() || p.phone?.trim())) {
    return p;
  }

  const cleanEmail = normalizeEmailKey(params.currentUserEmail);
  if (!cleanEmail) return null;

  const ownSorted = params.requests
    .filter((req) => normalizeEmailKey(req.createdByEmail) === cleanEmail)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const latest = ownSorted[0]?.requester;
  if (latest && (latest.fullName?.trim() || latest.phone?.trim())) {
    return latest;
  }
  return null;
}

export const EQUIPMENT_GROUP_LABELS: Record<HeadUnit, string> = {
  media_head: 'กลุ่มอุปกรณ์งานสื่อ',
  av_head: 'กลุ่มอุปกรณ์งานโสต',
};

export function getEquipmentGroupLabel(unit?: HeadUnit): string {
  return unit === 'av_head'
    ? EQUIPMENT_GROUP_LABELS.av_head
    : EQUIPMENT_GROUP_LABELS.media_head;
}

export const FALLBACK_EQUIPMENT_CATEGORIES: EquipmentCategoryConfig[] = [
  { id: 'cat-camera', name: 'กล้องถ่ายภาพและวิดีโอ', headUnit: 'media_head' },
  { id: 'cat-computer', name: 'แท็บเล็ตและคอมพิวเตอร์', headUnit: 'media_head' },
  { id: 'cat-rig', name: 'อุปกรณ์เสริมถ่ายทำ', headUnit: 'media_head' },
  { id: 'cat-audio', name: 'อุปกรณ์บันทึกเสียง', headUnit: 'av_head' },
  { id: 'cat-lighting', name: 'อุปกรณ์จัดแสง', headUnit: 'av_head' },
  { id: 'cat-projector', name: 'เครื่องฉายและจอภาพ', headUnit: 'av_head' },
];

export function sanitizeEquipmentCategories(
  rawCategories?: Array<Partial<EquipmentCategoryConfig>> | null
): EquipmentCategoryConfig[] {
  if (!Array.isArray(rawCategories)) return [];
  const seenNames = new Set<string>();
  const result: EquipmentCategoryConfig[] = [];
  rawCategories.forEach((cat, idx) => {
    const cleanName = typeof cat?.name === 'string' ? cat.name.trim() : '';
    if (!cleanName || seenNames.has(cleanName.toLowerCase())) return;
    seenNames.add(cleanName.toLowerCase());
    const cleanId =
      typeof cat?.id === 'string' && cat.id.trim()
        ? cat.id.trim()
        : `cat-${idx + 1}-${cleanName.slice(0, 12)}`;
    const unit: HeadUnit = cat?.headUnit === 'av_head' ? 'av_head' : 'media_head';
    result.push({
      id: cleanId,
      name: cleanName,
      headUnit: unit,
    });
  });
  return result;
}

export function resolveEquipmentCategories(
  settings?: Pick<SystemSettings, 'equipmentCategories'> | null
): EquipmentCategoryConfig[] {
  const sanitized = sanitizeEquipmentCategories(settings?.equipmentCategories);
  return sanitized.length > 0 ? sanitized : FALLBACK_EQUIPMENT_CATEGORIES;
}

export function getCategoryHeadUnit(
  categoryName: string,
  categories: EquipmentCategoryConfig[]
): HeadUnit {
  const clean = categoryName.trim().toLowerCase();
  if (!clean) return 'media_head';
  const exact = categories.find((cat) => cat.name.trim().toLowerCase() === clean);
  if (exact) return exact.headUnit;
  if (
    clean.includes('เสียง') ||
    clean.includes('แสง') ||
    clean.includes('ฉาย') ||
    clean.includes('โสต')
  ) {
    return 'av_head';
  }
  return 'media_head';
}

export function inferEquipmentGroupFromItems(
  items: Pick<RequestedEquipmentLine, 'equipmentId'>[],
  inventory: Pick<EquipmentItem, 'id' | 'category'>[],
  categories: EquipmentCategoryConfig[]
): HeadUnit {
  let avCount = 0;
  let mediaCount = 0;
  for (const line of items) {
    const eq = inventory.find((item) => item.id === line.equipmentId);
    if (!eq) continue;
    const unit = getCategoryHeadUnit(eq.category, categories);
    if (unit === 'av_head') {
      avCount += 1;
    } else {
      mediaCount += 1;
    }
  }
  return avCount > mediaCount ? 'av_head' : 'media_head';
}

export function resolveEquipmentRequestHeadUnit(
  request: EquipmentRequest,
  inventory: Pick<EquipmentItem, 'id' | 'category'>[],
  categories: EquipmentCategoryConfig[]
): HeadUnit {
  if (request.staffReview?.assignedHeadUnit) {
    return request.staffReview.assignedHeadUnit;
  }
  if (request.equipmentGroup === 'av_head' || request.equipmentGroup === 'media_head') {
    return request.equipmentGroup;
  }
  return inferEquipmentGroupFromItems(request.items, inventory, categories);
}

export interface RoleSignatoryHolder {
  email?: string;
  displayName: string;
  title?: string;
  role: UserRole;
  headDepartment?: HeadUnit;
}

export function syncSignatoriesFromUsers<T extends Pick<
  SystemSettings,
  | 'staffOfficerName'
  | 'staffOfficerTitle'
  | 'mediaHeadName'
  | 'mediaHeadTitle'
  | 'avHeadName'
  | 'avHeadTitle'
>>(users: RoleSignatoryHolder[], currentSettings: T): T {
  const staffHolder = users.find((u) => u.role === 'staff' && u.displayName?.trim());
  const mediaHeadHolder = users.find(
    (u) => u.role === 'head' && (u.headDepartment ?? 'media_head') === 'media_head' && u.displayName?.trim()
  );
  const avHeadHolder = users.find(
    (u) => u.role === 'head' && u.headDepartment === 'av_head' && u.displayName?.trim()
  );

  return {
    ...currentSettings,
    staffOfficerName: staffHolder ? staffHolder.displayName.trim() : currentSettings.staffOfficerName,
    staffOfficerTitle: staffHolder
      ? staffHolder.title?.trim() || currentSettings.staffOfficerTitle || 'เจ้าหน้าที่สื่อและโสตทัศนศึกษา'
      : currentSettings.staffOfficerTitle,
    mediaHeadName: mediaHeadHolder ? mediaHeadHolder.displayName.trim() : currentSettings.mediaHeadName,
    mediaHeadTitle: mediaHeadHolder
      ? mediaHeadHolder.title?.trim() || currentSettings.mediaHeadTitle || 'หัวหน้างานศูนย์พัฒนาสื่อ นวัตกรรมฯ'
      : currentSettings.mediaHeadTitle,
    avHeadName: avHeadHolder ? avHeadHolder.displayName.trim() : currentSettings.avHeadName,
    avHeadTitle: avHeadHolder
      ? avHeadHolder.title?.trim() || currentSettings.avHeadTitle || 'หัวหน้างานโสตทัศนศึกษา'
      : currentSettings.avHeadTitle,
  };
}

export function resolveRoleSignatory(params: {
  targetRole: 'staff' | 'head';
  unit?: HeadUnit;
  users: RoleSignatoryHolder[];
  settings: Pick<
    SystemSettings,
    | 'staffOfficerName'
    | 'staffOfficerTitle'
    | 'mediaHeadName'
    | 'mediaHeadTitle'
    | 'avHeadName'
    | 'avHeadTitle'
  >;
  actingUser?: {
    email?: string;
    name: string;
    title: string;
    actualRole: UserRole;
    actualHeadUnit?: HeadUnit;
  };
}): { name: string; title: string } {
  const { targetRole, unit = 'media_head', users, settings, actingUser } = params;

  if (targetRole === 'staff') {
    const configuredStaffTitle = settings.staffOfficerTitle?.trim();
    const cleanActorEmail = normalizeEmailKey(actingUser?.email);
    if (actingUser && actingUser.actualRole === 'staff' && actingUser.name.trim()) {
      const matched = users.find((u) => normalizeEmailKey(u.email) === cleanActorEmail);
      return {
        name: matched?.displayName?.trim() || actingUser.name.trim(),
        title:
          configuredStaffTitle ||
          matched?.title?.trim() ||
          actingUser.title.trim() ||
          'เจ้าหน้าที่สื่อและโสตทัศนศึกษา',
      };
    }
    const assignedStaff = users.find((u) => u.role === 'staff' && u.displayName?.trim());
    if (assignedStaff) {
      return {
        name: assignedStaff.displayName.trim(),
        title:
          configuredStaffTitle ||
          assignedStaff.title?.trim() ||
          'เจ้าหน้าที่สื่อและโสตทัศนศึกษา',
      };
    }
    return {
      name: settings.staffOfficerName?.trim() || actingUser?.name?.trim() || '',
      title: configuredStaffTitle || 'เจ้าหน้าที่สื่อและโสตทัศนศึกษา',
    };
  }

  const configuredHeadTitle =
    unit === 'av_head' ? settings.avHeadTitle?.trim() : settings.mediaHeadTitle?.trim();
  const fallbackHeadLabel =
    unit === 'av_head' ? 'หัวหน้างานโสตทัศนศึกษา' : 'หัวหน้างานศูนย์พัฒนาสื่อ นวัตกรรมฯ';

  const cleanActorEmail = normalizeEmailKey(actingUser?.email);
  if (
    actingUser &&
    actingUser.actualRole === 'head' &&
    (actingUser.actualHeadUnit ?? 'media_head') === unit &&
    actingUser.name.trim()
  ) {
    const matched = users.find((u) => normalizeEmailKey(u.email) === cleanActorEmail);
    return {
      name: matched?.displayName?.trim() || actingUser.name.trim(),
      title:
        configuredHeadTitle ||
        matched?.title?.trim() ||
        actingUser.title.trim() ||
        fallbackHeadLabel,
    };
  }

  const assignedHead = users.find(
    (u) => u.role === 'head' && (u.headDepartment ?? 'media_head') === unit && u.displayName?.trim()
  );
  if (assignedHead) {
    return {
      name: assignedHead.displayName.trim(),
      title: configuredHeadTitle || assignedHead.title?.trim() || fallbackHeadLabel,
    };
  }

  const settingsName = unit === 'av_head' ? settings.avHeadName : settings.mediaHeadName;
  return {
    name: settingsName?.trim() || actingUser?.name?.trim() || '',
    title: configuredHeadTitle || fallbackHeadLabel,
  };
}

/**
 * Resolves signatory titles printed on official PDF documents (ศน.ศส.01 & ศน.ศส.02).
 * Always prioritizes the titles configured in Settings Section 7
 * ("รายชื่อและตำแหน่งผู้อนุมัติบนเอกสารราชการ PDF") over any historical request snapshot.
 */
export function resolveDocumentSignatoryTitles(params: {
  request: ServiceRequest;
  settings: Pick<
    SystemSettings,
    'staffOfficerTitle' | 'mediaHeadTitle' | 'avHeadTitle'
  >;
}): {
  assignedUnit: HeadUnit;
  staffTitle: string;
  headTitle: string;
  returnStaffTitle: string;
  returnHeadTitle: string;
} {
  const { request, settings } = params;
  const isEquipment = request.type === 'equipment';
  const assignedUnit: HeadUnit =
    request.staffReview?.assignedHeadUnit ||
    (isEquipment ? request.equipmentGroup || 'media_head' : 'media_head');

  const configuredStaffTitle = settings.staffOfficerTitle?.trim();
  const configuredHeadTitle =
    assignedUnit === 'av_head'
      ? settings.avHeadTitle?.trim()
      : settings.mediaHeadTitle?.trim();
  const fallbackHeadTitle = getHeadUnitLabel(assignedUnit);

  const staffTitle =
    configuredStaffTitle ||
    request.staffReview?.reviewedByTitle?.trim() ||
    'เจ้าหน้าที่สื่อและโสตทัศนศึกษา';

  const headTitle =
    configuredHeadTitle ||
    request.headApproval?.approverTitle?.trim() ||
    fallbackHeadTitle;

  const returnStaffTitle =
    configuredStaffTitle ||
    (isEquipment ? request.returnInfo?.staffCheckedByTitle?.trim() : undefined) ||
    'เจ้าหน้าที่สื่อและโสตทัศนศึกษา';

  const returnHeadTitle =
    configuredHeadTitle ||
    (isEquipment ? request.returnInfo?.headAcknowledgedTitle?.trim() : undefined) ||
    headTitle;

  return {
    assignedUnit,
    staffTitle,
    headTitle,
    returnStaffTitle,
    returnHeadTitle,
  };
}

export const FALLBACK_QUICK_PRESETS: QuickPreset[] = [
  {
    id: 'preset-media-photo',
    name: 'ชุดถ่ายภาพนิ่งกิจกรรม',
    description: 'กล้องถ่ายภาพพร้อมการ์ดความจำสำหรับเก็บภาพกิจกรรมโรงเรียน',
    equipmentGroup: 'media_head',
    enabled: true,
    slots: [
      {
        id: 'slot-photo-cam',
        label: 'กล้องถ่ายภาพ',
        category: 'กล้องถ่ายภาพและวิดีโอ',
        keyword: 'กล้อง/Camera/Sony/Canon/Nikon/Fuji',
        quantity: 1,
      },
      {
        id: 'slot-photo-mem',
        label: 'การ์ดความจำ (Memory)',
        category: 'อุปกรณ์เสริมถ่ายทำ',
        keyword: 'Memory/SD/การ์ด/เมม',
        quantity: 1,
      },
    ],
  },
  {
    id: 'preset-media-video',
    name: 'ชุดถ่ายวิดีโอ / ทำคลิป',
    description: 'กล้องวิดีโอ การ์ดความจำความจุสูง และขาตั้งกล้องหรือไมค์เสริม',
    equipmentGroup: 'media_head',
    enabled: true,
    slots: [
      {
        id: 'slot-video-cam',
        label: 'กล้องถ่ายภาพ/วิดีโอ',
        category: 'กล้องถ่ายภาพและวิดีโอ',
        keyword: 'วิดีโอ/Video/กล้อง/Camera/Sony/Canon',
        quantity: 1,
      },
      {
        id: 'slot-video-mem',
        label: 'Memory 64GB ขึ้นไป',
        category: 'อุปกรณ์เสริมถ่ายทำ',
        keyword: 'Memory 64GB/SD 64GB/64GB/128GB/Memory/SD/การ์ด',
        quantity: 1,
      },
      {
        id: 'slot-video-rig',
        label: 'ขาตั้งกล้อง / ไมค์',
        category: 'อุปกรณ์เสริมถ่ายทำ',
        keyword: 'ขาตั้ง/Tripod/Gimbal/ไมค์/Mic',
        quantity: 1,
      },
    ],
  },
  {
    id: 'preset-media-studio',
    name: 'ชุดสตูดิโอ / สัมภาษณ์',
    description: 'ชุดกล้อง การ์ดความจำ และอุปกรณ์เสริมแสงหรือเสียงสำหรับงานสัมภาษณ์',
    equipmentGroup: 'media_head',
    enabled: true,
    slots: [
      {
        id: 'slot-studio-cam',
        label: 'กล้องถ่ายภาพ/วิดีโอ',
        category: 'กล้องถ่ายภาพและวิดีโอ',
        keyword: 'กล้อง/Camera/Sony/Canon',
        quantity: 1,
      },
      {
        id: 'slot-studio-mem',
        label: 'การ์ดความจำ (Memory)',
        category: 'อุปกรณ์เสริมถ่ายทำ',
        keyword: 'Memory/SD/การ์ด/เมม',
        quantity: 1,
      },
      {
        id: 'slot-studio-acc',
        label: 'ไฟ / ขาตั้ง / ไมค์',
        category: 'อุปกรณ์เสริมถ่ายทำ',
        keyword: 'ไฟ/LED/ขาตั้ง/Tripod/ไมค์/Mic',
        quantity: 1,
      },
    ],
  },
  {
    id: 'preset-av-meeting',
    name: 'ชุดประชุม / บรรยาย',
    description: 'โปรเจกเตอร์หรือสายสัญญาณ พอยเตอร์ และชุดเครื่องเสียงสำหรับห้องประชุม',
    equipmentGroup: 'av_head',
    enabled: true,
    slots: [
      {
        id: 'slot-meet-proj',
        label: 'โปรเจกเตอร์ / สายสัญญาณ',
        category: 'เครื่องฉายและจอภาพ',
        keyword: 'โปรเจกเตอร์/Projector/HDMI/สายสัญญาณ',
        quantity: 1,
      },
      {
        id: 'slot-meet-ptr',
        label: 'พอยเตอร์ (Presenter)',
        category: 'เครื่องฉายและจอภาพ',
        keyword: 'พอยเตอร์/Pointer/Presenter/รีโมท',
        quantity: 1,
      },
      {
        id: 'slot-meet-audio',
        label: 'ลำโพง / ไมค์',
        category: 'อุปกรณ์บันทึกเสียง',
        keyword: 'ลำโพง/Speaker/ไมค์/Mic',
        quantity: 1,
      },
    ],
  },
  {
    id: 'preset-av-outdoor',
    name: 'ชุดกิจกรรมกลางแจ้ง',
    description: 'ลำโพงล้อลากหรือพกพา ไมค์ลอย 2 ตัว และปลั๊กพ่วงสำหรับงานกลางแจ้ง',
    equipmentGroup: 'av_head',
    enabled: true,
    slots: [
      {
        id: 'slot-out-spk',
        label: 'ลำโพงล้อลาก / พกพา',
        category: 'อุปกรณ์บันทึกเสียง',
        keyword: 'ลำโพงล้อลาก/ลำโพงพกพา/ลำโพง/Speaker/PA',
        quantity: 1,
      },
      {
        id: 'slot-out-mic',
        label: 'ไมค์ลอย',
        category: 'อุปกรณ์บันทึกเสียง',
        keyword: 'ไมค์ลอย/ไมค์ไร้สาย/Wireless/ไมค์/Mic',
        quantity: 2,
      },
      {
        id: 'slot-out-plug',
        label: 'ปลั๊กพ่วง',
        category: 'อุปกรณ์จัดแสง',
        keyword: 'ปลั๊กพ่วง/ปลั๊ก/สายไฟ/Extension',
        quantity: 1,
      },
    ],
  },
  {
    id: 'preset-av-slide',
    name: 'ชุดนำเสนอสไลด์พกพา',
    description: 'พอยเตอร์ควบคุมสไลด์พร้อมสาย HDMI หรือตัวแปลงสัญญาณภาพ',
    equipmentGroup: 'av_head',
    enabled: true,
    slots: [
      {
        id: 'slot-slide-ptr',
        label: 'พอยเตอร์ (Presenter)',
        category: 'เครื่องฉายและจอภาพ',
        keyword: 'พอยเตอร์/Pointer/Presenter/รีโมท',
        quantity: 1,
      },
      {
        id: 'slot-slide-hdmi',
        label: 'สาย HDMI / ตัวแปลง',
        category: 'เครื่องฉายและจอภาพ',
        keyword: 'HDMI/ตัวแปลง/Adapter/Dongle/Type-C/VGA',
        quantity: 1,
      },
    ],
  },
];

export function sanitizeQuickPresets(
  rawPresets?: Array<Partial<QuickPreset>> | null
): QuickPreset[] {
  if (!Array.isArray(rawPresets)) return [];
  const seenIds = new Set<string>();
  const result: QuickPreset[] = [];
  rawPresets.forEach((preset, pIdx) => {
    const cleanName = typeof preset?.name === 'string' ? preset.name.trim() : '';
    if (!cleanName) return;
    const rawId =
      typeof preset?.id === 'string' && preset.id.trim()
        ? preset.id.trim()
        : `preset-${pIdx + 1}`;
    const uniqueId = seenIds.has(rawId) ? `${rawId}-${pIdx + 1}` : rawId;
    seenIds.add(uniqueId);

    const rawSlots = Array.isArray(preset?.slots) ? preset.slots : [];
    const slots: QuickPresetSlot[] = [];
    rawSlots.forEach((slot, sIdx) => {
      const cleanLabel = typeof slot?.label === 'string' ? slot.label.trim() : '';
      const cleanEquipmentId =
        typeof slot?.equipmentId === 'string' && slot.equipmentId.trim()
          ? slot.equipmentId.trim()
          : undefined;
      const cleanCategory =
        typeof slot?.category === 'string' && slot.category.trim()
          ? slot.category.trim()
          : undefined;
      const cleanKeyword =
        typeof slot?.keyword === 'string' && slot.keyword.trim()
          ? slot.keyword.trim()
          : undefined;
      if (!cleanLabel && !cleanEquipmentId && !cleanCategory && !cleanKeyword) return;
      const qtyRaw = typeof slot?.quantity === 'number' ? slot.quantity : Number(slot?.quantity);
      const quantity = Number.isFinite(qtyRaw) && qtyRaw >= 1 ? Math.floor(qtyRaw) : 1;
      slots.push({
        id:
          typeof slot?.id === 'string' && slot.id.trim()
            ? slot.id.trim()
            : `${uniqueId}-slot-${sIdx + 1}`,
        label: cleanLabel || cleanCategory || cleanKeyword || `รายการที่ ${sIdx + 1}`,
        category: cleanCategory,
        keyword: cleanKeyword,
        equipmentId: cleanEquipmentId,
        quantity,
      });
    });

    if (slots.length === 0) return;

    result.push({
      id: uniqueId,
      name: cleanName,
      description:
        typeof preset?.description === 'string' && preset.description.trim()
          ? preset.description.trim()
          : undefined,
      equipmentGroup: preset?.equipmentGroup === 'av_head' ? 'av_head' : 'media_head',
      enabled: preset?.enabled !== false,
      slots,
    });
  });
  return result;
}

/**
 * Resolves quick presets from SystemSettings.
 * If `quickPresets` has never been saved (`undefined`), falls back to `FALLBACK_QUICK_PRESETS`.
 * If explicitly saved as an array (even empty), honors the saved configuration.
 */
export function resolveQuickPresets(
  settings?: Pick<SystemSettings, 'quickPresets'> | null
): QuickPreset[] {
  if (!settings || settings.quickPresets === undefined) {
    return FALLBACK_QUICK_PRESETS;
  }
  return sanitizeQuickPresets(settings.quickPresets);
}

export interface QuickPresetMatchedLine {
  item: EquipmentItem;
  quantity: number;
  slotLabel: string;
}

export interface QuickPresetAutoPickResult {
  matchedLines: QuickPresetMatchedLine[];
  missingLabels: string[];
  skippedAlreadySelected: string[];
}

function parseKeywordAlternatives(keyword?: string): string[][] {
  if (!keyword) return [];
  return keyword
    .split(/[/,|、]+/)
    .map((branch) =>
      branch
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
    )
    .filter((terms) => terms.length > 0);
}

function getKeywordMatchPriority(item: EquipmentItem, alternatives: string[][]): number {
  if (alternatives.length === 0) return -1;
  const haystack = `${item.code} ${item.name} ${item.category}`.toLowerCase();
  for (let i = 0; i < alternatives.length; i += 1) {
    const terms = alternatives[i];
    if (terms.every((t) => haystack.includes(t))) {
      return i;
    }
  }
  return -1;
}

/**
 * Smart Auto-Pick engine for Quick Presets.
 * Resolves each preset slot to an available real inventory item in the preset's group,
 * avoiding duplicates with already-selected items or earlier slots, and collecting any
 * out-of-stock / unmatched slot labels for clear user notification.
 */
export function resolveQuickPresetAutoPick(params: {
  preset: QuickPreset;
  inventory: EquipmentItem[];
  configuredCategories: EquipmentCategoryConfig[];
  alreadySelectedIds?: string[];
}): QuickPresetAutoPickResult {
  const { preset, inventory, configuredCategories, alreadySelectedIds = [] } = params;
  const visibleActive = inventory.filter((eq) => eq.status === 'active' && !eq.isHidden);
  const exactGroup = visibleActive.filter(
    (eq) => getCategoryHeadUnit(eq.category, configuredCategories) === preset.equipmentGroup
  );
  const groupScope = exactGroup.length > 0 ? exactGroup : visibleActive;

  const alreadySet = new Set(alreadySelectedIds.filter(Boolean));
  const pickedIds = new Set<string>(alreadySet);
  const matchedLines: QuickPresetMatchedLine[] = [];
  const missingLabels: string[] = [];
  const skippedAlreadySelected: string[] = [];

  const rankCandidates = (
    candidates: Array<{ item: EquipmentItem; priority: number }>,
    desiredQty: number
  ): EquipmentItem | null => {
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const aEnough = a.item.availableQty >= desiredQty ? 0 : 1;
      const bEnough = b.item.availableQty >= desiredQty ? 0 : 1;
      if (aEnough !== bEnough) return aEnough - bEnough;
      if (b.item.availableQty !== a.item.availableQty) {
        return b.item.availableQty - a.item.availableQty;
      }
      return a.item.code.localeCompare(b.item.code, 'th');
    });
    return candidates[0].item;
  };

  for (const slot of preset.slots) {
    const desiredQty = Math.max(1, Math.floor(slot.quantity || 1));

    // 1. Pinned equipmentId match
    if (slot.equipmentId) {
      const pinned = visibleActive.find((eq) => eq.id === slot.equipmentId);
      if (pinned && alreadySet.has(pinned.id)) {
        skippedAlreadySelected.push(slot.label || pinned.name);
        continue;
      }
      if (pinned && !pickedIds.has(pinned.id) && pinned.availableQty > 0) {
        pickedIds.add(pinned.id);
        matchedLines.push({
          item: pinned,
          quantity: Math.min(desiredQty, pinned.availableQty),
          slotLabel: slot.label || pinned.name,
        });
        continue;
      }
      missingLabels.push(slot.label || pinned?.name || 'อุปกรณ์ที่ระบุ');
      continue;
    }

    // 2. Category + Keyword rule-based match
    const cleanCat = slot.category?.trim().toLowerCase() ?? '';
    const alternatives = parseKeywordAlternatives(slot.keyword);
    const hasKeywords = alternatives.length > 0;

    const findMatchingPool = (pool: EquipmentItem[]) => {
      const tier1: Array<{ item: EquipmentItem; priority: number }> = [];
      const tier2: Array<{ item: EquipmentItem; priority: number }> = [];

      for (const eq of pool) {
        const catMatches = cleanCat ? eq.category.trim().toLowerCase() === cleanCat : false;
        if (hasKeywords) {
          const kwPriority = getKeywordMatchPriority(eq, alternatives);
          if (kwPriority >= 0) {
            if (catMatches || !cleanCat) {
              tier1.push({ item: eq, priority: kwPriority });
            } else {
              tier2.push({ item: eq, priority: kwPriority });
            }
          }
        } else if (catMatches) {
          tier1.push({ item: eq, priority: 0 });
        }
      }

      return tier1.length > 0 ? tier1 : tier2;
    };

    const availableUnpickedScope = groupScope.filter(
      (eq) => eq.availableQty > 0 && !pickedIds.has(eq.id)
    );
    const matchedPool = findMatchingPool(availableUnpickedScope);
    const winner = rankCandidates(matchedPool, desiredQty);

    if (winner) {
      pickedIds.add(winner.id);
      matchedLines.push({
        item: winner,
        quantity: Math.min(desiredQty, winner.availableQty),
        slotLabel: slot.label,
      });
      continue;
    }

    // Check whether the slot is already satisfied by an item the user selected previously
    const alreadySelectedPool = groupScope.filter((eq) => alreadySet.has(eq.id));
    if (findMatchingPool(alreadySelectedPool).length > 0) {
      skippedAlreadySelected.push(slot.label);
    } else {
      missingLabels.push(slot.label);
    }
  }

  return {
    matchedLines,
    missingLabels,
    skippedAlreadySelected,
  };
}

export interface TopUserStat {
  key: string;
  fullName: string;
  email: string;
  requesterType: 'teacher' | 'student';
  departmentOrGrade: string;
  positionOrStudentId: string;
  totalRequests: number;
  equipmentRequests: number;
  studioRequests: number;
  totalBorrowedUnits: number;
  approvedOrCompletedCount: number;
  rejectedCount: number;
  latestUsedAt: string;
  topActivityOrPurpose: string;
}

export interface GroupBreakdownStat {
  name: string;
  totalRequests: number;
  equipmentRequests: number;
  studioRequests: number;
  uniqueUsers: number;
  totalBorrowedUnits: number;
}

export interface AnalyticsDetailedSummary {
  topTeachers: TopUserStat[];
  topStudents: TopUserStat[];
  departmentBreakdown: GroupBreakdownStat[];
  gradeBreakdown: GroupBreakdownStat[];
  uniqueTeacherCount: number;
  uniqueStudentCount: number;
  approvalRatePct: number;
  onTimeReturnRatePct: number;
  returnedCount: number;
  onTimeReturnedCount: number;
  avgBorrowDays: number;
  totalBorrowedUnits: number;
  totalStudioAttendees: number;
}

/**
 * Computes rich academic-year user frequency rankings (separated by Teacher/Staff vs Student),
 * department & grade breakdowns, and operational quality metrics for AnalyticsView.
 */
export function computeTopUsersAnalytics(requests: ServiceRequest[]): AnalyticsDetailedSummary {
  interface MutableUserAgg {
    key: string;
    fullName: string;
    email: string;
    requesterType: 'teacher' | 'student';
    departmentOrGrade: string;
    positionOrStudentId: string;
    totalRequests: number;
    equipmentRequests: number;
    studioRequests: number;
    totalBorrowedUnits: number;
    approvedOrCompletedCount: number;
    rejectedCount: number;
    latestUsedAt: string;
    purposeCounts: Map<string, number>;
  }

  interface MutableGroupAgg {
    name: string;
    totalRequests: number;
    equipmentRequests: number;
    studioRequests: number;
    userKeys: Set<string>;
    totalBorrowedUnits: number;
  }

  const teacherMap = new Map<string, MutableUserAgg>();
  const studentMap = new Map<string, MutableUserAgg>();
  const deptMap = new Map<string, MutableGroupAgg>();
  const gradeMap = new Map<string, MutableGroupAgg>();

  let decidedCount = 0;
  let approvedDecidedCount = 0;
  let returnedCount = 0;
  let onTimeReturnedCount = 0;
  let borrowDurationSum = 0;
  let borrowDurationCount = 0;
  let totalBorrowedUnits = 0;
  let totalStudioAttendees = 0;

  for (const req of requests) {
    const rType = req.requester.type === 'student' ? 'student' : 'teacher';
    const cleanName = req.requester.fullName?.trim() || 'ไม่ระบุชื่อ';
    const cleanEmail = req.createdByEmail?.trim().toLowerCase() || '';
    const studentIdClean = req.requester.studentId?.trim() || '';

    // Stable grouping key per person within type (prefer studentId for students, email/name for teachers)
    const userKey =
      rType === 'student'
        ? studentIdClean
          ? `student:id:${studentIdClean}`
          : cleanEmail
          ? `student:email:${cleanEmail}:${cleanName.toLowerCase()}`
          : `student:name:${cleanName.toLowerCase()}`
        : cleanEmail
        ? `teacher:email:${cleanEmail}:${cleanName.toLowerCase()}`
        : `teacher:name:${cleanName.toLowerCase()}`;

    const deptOrGrade =
      rType === 'teacher'
        ? req.requester.department?.trim() || 'ไม่ระบุกลุ่มสาระฯ/กลุ่มงาน'
        : req.requester.grade?.trim() || 'ไม่ระบุระดับชั้น';

    const posOrId =
      rType === 'teacher'
        ? req.requester.position?.trim() || 'ครู / บุคลากร'
        : studentIdClean
        ? `รหัส ${studentIdClean}`
        : req.requester.studentNumber
        ? `เลขที่ ${req.requester.studentNumber}`
        : 'นักเรียน';

    const units =
      req.type === 'equipment'
        ? req.items.reduce((sum, item) => sum + (item.quantity || 0), 0)
        : 0;

    const isApprovedOrDone =
      req.status === 'approved' ||
      req.status === 'borrowed' ||
      req.status === 'return_pending_staff' ||
      req.status === 'return_pending_head' ||
      req.status === 'returned';
    const isRejected = req.status === 'rejected';

    if (isApprovedOrDone || isRejected) {
      decidedCount += 1;
      if (isApprovedOrDone) approvedDecidedCount += 1;
    }

    if (req.type === 'equipment') {
      if (!isRejected) {
        totalBorrowedUnits += units;
        if (req.durationDays > 0) {
          borrowDurationSum += req.durationDays;
          borrowDurationCount += 1;
        }
      }
      if (req.status === 'returned') {
        returnedCount += 1;
        const dueMs = new Date(req.returnDateTime).getTime();
        const actualReturnStr =
          req.returnInfo?.staffCheckedAt ||
          req.returnInfo?.initiatedAt ||
          req.returnInfo?.headAcknowledgedAt ||
          '';
        const actualMs = actualReturnStr ? new Date(actualReturnStr).getTime() : Number.NaN;
        if (Number.isNaN(dueMs) || Number.isNaN(actualMs) || actualMs <= dueMs) {
          onTimeReturnedCount += 1;
        }
      }
    } else if (!isRejected) {
      totalStudioAttendees += Math.max(0, req.attendeeCount || 0);
    }

    const usedDate =
      req.type === 'equipment'
        ? req.borrowDateTime || req.createdAt
        : req.startDateTime || req.createdAt;
    const purposeLabel =
      req.type === 'equipment'
        ? req.purpose?.trim() || 'ยืมอุปกรณ์'
        : req.activityName?.trim() || 'ใช้ห้องสตูดิโอ';

    const targetMap = rType === 'teacher' ? teacherMap : studentMap;
    let agg = targetMap.get(userKey);
    if (!agg) {
      agg = {
        key: userKey,
        fullName: cleanName,
        email: cleanEmail,
        requesterType: rType,
        departmentOrGrade: deptOrGrade,
        positionOrStudentId: posOrId,
        totalRequests: 0,
        equipmentRequests: 0,
        studioRequests: 0,
        totalBorrowedUnits: 0,
        approvedOrCompletedCount: 0,
        rejectedCount: 0,
        latestUsedAt: usedDate,
        purposeCounts: new Map<string, number>(),
      };
      targetMap.set(userKey, agg);
    }

    agg.totalRequests += 1;
    if (req.type === 'equipment') {
      agg.equipmentRequests += 1;
      if (!isRejected) agg.totalBorrowedUnits += units;
    } else {
      agg.studioRequests += 1;
    }
    if (isApprovedOrDone) agg.approvedOrCompletedCount += 1;
    if (isRejected) agg.rejectedCount += 1;
    if (usedDate && (!agg.latestUsedAt || usedDate > agg.latestUsedAt)) {
      agg.latestUsedAt = usedDate;
      if (deptOrGrade && !deptOrGrade.startsWith('ไม่ระบุ')) {
        agg.departmentOrGrade = deptOrGrade;
      }
      if (posOrId) {
        agg.positionOrStudentId = posOrId;
      }
    }
    agg.purposeCounts.set(purposeLabel, (agg.purposeCounts.get(purposeLabel) ?? 0) + 1);

    const gMap = rType === 'teacher' ? deptMap : gradeMap;
    let gAgg = gMap.get(deptOrGrade);
    if (!gAgg) {
      gAgg = {
        name: deptOrGrade,
        totalRequests: 0,
        equipmentRequests: 0,
        studioRequests: 0,
        userKeys: new Set<string>(),
        totalBorrowedUnits: 0,
      };
      gMap.set(deptOrGrade, gAgg);
    }
    gAgg.totalRequests += 1;
    if (req.type === 'equipment') {
      gAgg.equipmentRequests += 1;
      if (!isRejected) gAgg.totalBorrowedUnits += units;
    } else {
      gAgg.studioRequests += 1;
    }
    gAgg.userKeys.add(userKey);
  }

  const finalizeUsers = (map: Map<string, MutableUserAgg>): TopUserStat[] =>
    Array.from(map.values())
      .map((u) => {
        let topPurpose = '';
        let maxPurposeCount = 0;
        for (const [label, count] of u.purposeCounts.entries()) {
          if (count > maxPurposeCount) {
            maxPurposeCount = count;
            topPurpose = label;
          }
        }
        return {
          key: u.key,
          fullName: u.fullName,
          email: u.email,
          requesterType: u.requesterType,
          departmentOrGrade: u.departmentOrGrade,
          positionOrStudentId: u.positionOrStudentId,
          totalRequests: u.totalRequests,
          equipmentRequests: u.equipmentRequests,
          studioRequests: u.studioRequests,
          totalBorrowedUnits: u.totalBorrowedUnits,
          approvedOrCompletedCount: u.approvedOrCompletedCount,
          rejectedCount: u.rejectedCount,
          latestUsedAt: u.latestUsedAt,
          topActivityOrPurpose: topPurpose,
        };
      })
      .sort((a, b) => {
        if (b.totalRequests !== a.totalRequests) return b.totalRequests - a.totalRequests;
        if (b.totalBorrowedUnits !== a.totalBorrowedUnits) {
          return b.totalBorrowedUnits - a.totalBorrowedUnits;
        }
        return b.latestUsedAt.localeCompare(a.latestUsedAt);
      });

  const finalizeGroups = (map: Map<string, MutableGroupAgg>): GroupBreakdownStat[] =>
    Array.from(map.values())
      .map((g) => ({
        name: g.name,
        totalRequests: g.totalRequests,
        equipmentRequests: g.equipmentRequests,
        studioRequests: g.studioRequests,
        uniqueUsers: g.userKeys.size,
        totalBorrowedUnits: g.totalBorrowedUnits,
      }))
      .sort((a, b) => {
        if (b.totalRequests !== a.totalRequests) return b.totalRequests - a.totalRequests;
        return b.uniqueUsers - a.uniqueUsers;
      });

  const topTeachers = finalizeUsers(teacherMap);
  const topStudents = finalizeUsers(studentMap);

  return {
    topTeachers,
    topStudents,
    departmentBreakdown: finalizeGroups(deptMap),
    gradeBreakdown: finalizeGroups(gradeMap),
    uniqueTeacherCount: topTeachers.length,
    uniqueStudentCount: topStudents.length,
    approvalRatePct:
      decidedCount > 0 ? Math.round((approvedDecidedCount / decidedCount) * 100) : 0,
    onTimeReturnRatePct:
      returnedCount > 0 ? Math.round((onTimeReturnedCount / returnedCount) * 100) : 0,
    returnedCount,
    onTimeReturnedCount,
    avgBorrowDays:
      borrowDurationCount > 0
        ? Math.round((borrowDurationSum / borrowDurationCount) * 10) / 10
        : 0,
    totalBorrowedUnits,
    totalStudioAttendees,
  };
}

export const PRIVILEGED_ROLES: readonly ('admin' | 'head' | 'staff')[] = [
  'admin',
  'head',
  'staff',
];

export function isPrivilegedRole(role: unknown): role is 'admin' | 'head' | 'staff' {
  if (typeof role !== 'string') return false;
  const normalized = role.trim().toLowerCase();
  return normalized === 'admin' || normalized === 'head' || normalized === 'staff';
}

export function filterPrivilegedUsers<T extends { role?: unknown }>(users: T[]): T[] {
  return users.filter((u) => isPrivilegedRole(u.role));
}

/**
 * Determines whether a service request should be visible in RequestsCenterView for the given role:
 * - `admin`: sees all requests across every unit
 * - `user`: sees ONLY requests submitted by their own email
 * - `head`: sees ONLY requests belonging to their assigned headUnit (plus requests they personally submitted)
 * - `staff`: handles preliminary review & return inspection across the media/AV service workflow
 */
export function isRequestVisibleForRole(params: {
  request: ServiceRequest;
  role: UserRole;
  headUnit: HeadUnit;
  currentUserEmail: string;
  inventory: Pick<EquipmentItem, 'id' | 'category'>[];
  categories: EquipmentCategoryConfig[];
}): boolean {
  const { request, role, headUnit, currentUserEmail, inventory, categories } = params;
  if (role === 'admin') return true;

  const cleanUserEmail = normalizeEmailKey(currentUserEmail);
  const isOwn =
    cleanUserEmail.length > 0 && normalizeEmailKey(request.createdByEmail) === cleanUserEmail;

  if (role === 'user') {
    return isOwn;
  }

  if (role === 'head') {
    if (isOwn) return true;
    const targetUnit: HeadUnit =
      request.type === 'studio'
        ? request.staffReview?.assignedHeadUnit || 'media_head'
        : resolveEquipmentRequestHeadUnit(request, inventory, categories);
    return targetUnit === headUnit;
  }

  // `staff` (เจ้าหน้าที่สื่อและโสตฯ) reviews & inspects returns for both media/AV equipment & studio requests
  return true;
}

export function filterRequestsVisibleForRole(params: {
  requests: ServiceRequest[];
  role: UserRole;
  headUnit: HeadUnit;
  currentUserEmail: string;
  inventory: Pick<EquipmentItem, 'id' | 'category'>[];
  categories: EquipmentCategoryConfig[];
}): ServiceRequest[] {
  const { requests, role, headUnit, currentUserEmail, inventory, categories } = params;
  return requests.filter((request) =>
    isRequestVisibleForRole({
      request,
      role,
      headUnit,
      currentUserEmail,
      inventory,
      categories,
    })
  );
}

/**
 * Computes the Dashboard "รายการคำร้องล่าสุด 5 ลำดับ" list:
 * - For `user`: strictly scoped to requests submitted by `currentUserEmail`
 * - For `staff`, `head`, `admin`: preserves all requests (unchanged)
 */
export function getRecentRequestsForRole(params: {
  requests: ServiceRequest[];
  role: UserRole;
  currentUserEmail: string;
  limit?: number;
}): ServiceRequest[] {
  const { requests, role, currentUserEmail, limit = 5 } = params;
  const cleanEmail = normalizeEmailKey(currentUserEmail);
  const source =
    role === 'user'
      ? cleanEmail
        ? requests.filter((req) => normalizeEmailKey(req.createdByEmail) === cleanEmail)
        : []
      : requests;
  return [...source]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}







