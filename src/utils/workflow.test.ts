import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStockDeduction,
  applyStockRestore,
  buildImportantAlerts,
  calculateDurationDays,
  canDeleteRequest,
  canEditRequest,
  computeDashboardMetrics,
  computeTopUsersAnalytics,
  deduplicateAuthorizedAccounts,
  FALLBACK_QUICK_PRESETS,
  filterEquipmentForPicker,
  filterPrivilegedUsers,
  filterRequestsVisibleForRole,
  findMultiSlotStudioConflicts,
  findStudioConflict,
  formatThaiDate,
  formatThaiDateTime,
  formatTimeRange,
  generateDocNumber,
  getAllowedTabsForRole,
  getCategoryHeadUnit,
  getCurrentEquipmentBorrowers,
  getEquipmentBorrowHistory,
  getEquipmentGroupLabel,
  getEquipmentLoansByDate,
  getRecentRequestsForRole,
  getSignatureSizeClasses,
  getStudioLiveStatusForRoom,
  getThaiPublicHoliday,
  hasPreliminaryApproval,
  inferEquipmentGroupFromItems,
  isAllowedEmail,
  isEquipmentOverdue,
  isEquipmentVisibleForBorrow,
  isOutsideWorkingHours,
  isPrivilegedRole,
  isRequestCompletedOrPast,
  isSafeImageUrl,
  isSafeSignatureDataUrl,
  isStudioRoomVisibleForBooking,
  isWeekendOrHoliday,
  normalizeEmailKey,
  normalizeFirestoreRole,
  normalizeHeadDepartment,
  normalizeSignatureSize,
  paginateItems,
  parseThaiDateToIso,
  parseTypedTime24h,
  resolveAccountByEmail,
  resolveDepartmentSelection,
  resolveDocumentSignatoryTitles,
  resolveEffectiveRole,
  resolveEquipmentCategories,
  resolveEquipmentRequestHeadUnit,
  resolveQuickPresetAutoPick,
  resolveQuickPresets,
  resolveRoleSignatory,
  resolveSavedRequesterInfo,
  resolveSignatureRenderState,
  resolveUserAccessFromDoc,
  stripUndefined,
  syncSignatoriesFromUsers,
  toLocalDateTimeIso,
  validateAcademicYear,
  validateEquipmentSelection,
  validateSchoolEmail,
} from './workflow';
import type {
  AuthorizedAccount,
  EquipmentItem,
  EquipmentRequest,
  QuickPreset,
  ServiceRequest,
  StudioRequest,
  StudioRoom,
} from '../types';

const sampleInventory: EquipmentItem[] = [
  {
    id: 'eq-1',
    code: 'AV-001',
    name: 'กล้องวิดีโอ Sony FX30',
    category: 'กล้องและเลนส์',
    totalQty: 4,
    availableQty: 2,
    unit: 'ชุด',
    status: 'active',
  },
  {
    id: 'eq-2',
    code: 'AV-002',
    name: 'ไมโครโฟนไร้สาย Rode Wireless Pro',
    category: 'ระบบเสียง',
    totalQty: 6,
    availableQty: 5,
    unit: 'ชุด',
    status: 'active',
  },
  {
    id: 'eq-3',
    code: 'AV-003',
    name: 'ไฟสตูดิโอ Aputure 60d',
    category: 'ระบบแสง',
    totalQty: 3,
    availableQty: 0,
    unit: 'ดวง',
    status: 'maintenance',
  },
];

test('validateSchoolEmail enforces @srinan.ac.th domain', () => {
  assert.equal(validateSchoolEmail('teacher@srinan.ac.th'), true);
  assert.equal(validateSchoolEmail('  STUDENT01@SRINAN.AC.TH '), true);
  assert.equal(validateSchoolEmail('someone@gmail.com'), false);
  assert.equal(validateSchoolEmail('invalid-email'), false);
});

test('Thailand DD/MM/YYYY BE date and 24-hour time formatting & parsing', () => {
  assert.equal(formatThaiDate('2026-12-17'), '17/12/2569');
  assert.equal(formatThaiDateTime('2026-12-17T15:45'), '17/12/2569 15:45 น.');
  assert.equal(formatThaiDateTime('2026-01-05T08:05'), '05/01/2569 08:05 น.');
  assert.equal(formatTimeRange('2026-12-17T13:30', '2026-12-17T16:00'), '13:30 – 16:00 น.');
  assert.equal(parseThaiDateToIso('17/12/2569'), '2026-12-17');
  assert.equal(parseThaiDateToIso('05/01/2569'), '2026-01-05');
  assert.equal(parseThaiDateToIso('31/02/2569'), null);
  assert.equal(parseThaiDateToIso('bad'), null);
});

test('Thai public holidays and weekend detection match Thailand calendar', () => {
  assert.equal(getThaiPublicHoliday('2026-12-10'), 'วันรัฐธรรมนูญ');
  assert.equal(getThaiPublicHoliday('2026-12-05'), 'วันพ่อแห่งชาติ');
  assert.equal(getThaiPublicHoliday('2026-12-17'), null);

  const sat = isWeekendOrHoliday('2026-12-19');
  assert.equal(sat.isWeekend, true);
  assert.equal(sat.isSaturday, true);

  const weekday = isWeekendOrHoliday('2026-12-17');
  assert.equal(weekday.isWeekend, false);
  assert.equal(weekday.holidayName, null);
});

test('isOutsideWorkingHours detects after-hours, weekends, and holidays', () => {
  // Normal Thursday 09:00 - 15:00 within 08:00 - 16:30
  assert.equal(
    isOutsideWorkingHours('2026-12-17T09:00', '2026-12-17T15:00', '08:00', '16:30').isOutside,
    false
  );
  // After 16:30
  assert.equal(
    isOutsideWorkingHours('2026-12-17T15:00', '2026-12-17T18:00', '08:00', '16:30').isOutside,
    true
  );
  // Saturday within 09:00 - 11:00
  assert.equal(
    isOutsideWorkingHours('2026-12-19T09:00', '2026-12-19T11:00', '08:00', '16:30').isOutside,
    true
  );
  // Constitution Day (Thursday 10 Dec 2026)
  assert.equal(
    isOutsideWorkingHours('2026-12-10T09:00', '2026-12-10T11:00', '08:00', '16:30').isOutside,
    true
  );
});

test('validateAcademicYear accepts valid 4-digit Thai Buddhist academic years', () => {
  assert.equal(validateAcademicYear('2569'), true);
  assert.equal(validateAcademicYear('2570'), true);
  assert.equal(validateAcademicYear('69'), false);
  assert.equal(validateAcademicYear('2026'), false);
});

test('paginateItems slices accurately and clamps out-of-bounds pages', () => {
  const list = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const p1 = paginateItems(list, 1, 5);
  assert.deepEqual(p1.items, [1, 2, 3, 4, 5]);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.startIndex, 1);
  assert.equal(p1.endIndex, 5);

  const p3 = paginateItems(list, 99, 5);
  assert.equal(p3.currentPage, 3);
  assert.deepEqual(p3.items, [11]);
  assert.equal(p3.startIndex, 11);
  assert.equal(p3.endIndex, 11);

  const empty = paginateItems([], 1, 10);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);
});

test('calculateDurationDays computes valid day durations and rejects invalid ranges', () => {
  assert.equal(calculateDurationDays('2026-12-17T08:30', '2026-12-17T16:30'), 1);
  assert.equal(calculateDurationDays('2026-12-17T08:30', '2026-12-19T08:30'), 2);
  assert.equal(calculateDurationDays('2026-12-17T08:30', '2026-12-19T12:00'), 3);
  assert.equal(calculateDurationDays('2026-12-19T12:00', '2026-12-17T08:30'), 0);
  assert.equal(calculateDurationDays('', '2026-12-17T12:00'), 0);
});

test('findStudioConflict and findMultiSlotStudioConflicts detect overlaps across multi-slot bookings', () => {
  const bookings: StudioRequest[] = [
    {
      id: 'st-1',
      docNumber: 'ศน.ศส.02-69/001',
      academicYear: '2569',
      type: 'studio',
      status: 'approved',
      createdAt: '2026-12-15T09:00',
      createdByEmail: 'a@srinan.ac.th',
      requester: { type: 'teacher', fullName: 'ครูสมศรี', phone: '0811111111' },
      activityName: 'บันทึกเทปการสอนคณิตศาสตร์',
      attendeeCount: 5,
      startDateTime: '2026-12-18T09:00',
      endDateTime: '2026-12-18T11:00',
      timeSlots: [
        { startDateTime: '2026-12-18T09:00', endDateTime: '2026-12-18T11:00' },
        { startDateTime: '2026-12-21T13:00', endDateTime: '2026-12-21T15:00' },
      ],
      coordinatorName: 'ครูสมศรี',
      coordinatorPhone: '0811111111',
    },
    {
      id: 'st-2',
      docNumber: 'ศน.ศส.02-69/002',
      academicYear: '2569',
      type: 'studio',
      status: 'pending_staff',
      createdAt: '2026-12-15T10:00',
      createdByEmail: 'b@srinan.ac.th',
      requester: { type: 'student', fullName: 'ด.ญ.มานี', phone: '0822222222' },
      activityName: 'ซ้อมจัดรายการ',
      attendeeCount: 4,
      startDateTime: '2026-12-18T13:00',
      endDateTime: '2026-12-18T15:00',
      coordinatorName: 'ด.ญ.มานี',
      coordinatorPhone: '0822222222',
    },
  ];

  assert.equal(findStudioConflict(bookings, '2026-12-18T10:30', '2026-12-18T12:00')?.id, 'st-1');
  assert.equal(findStudioConflict(bookings, '2026-12-21T14:00', '2026-12-21T16:00')?.id, 'st-1');
  assert.equal(findStudioConflict(bookings, '2026-12-18T11:00', '2026-12-18T13:00'), null);
  assert.equal(findStudioConflict(bookings, '2026-12-18T13:30', '2026-12-18T14:30'), null);

  // Internal overlap in same form
  const internalOverlap = findMultiSlotStudioConflicts(bookings, [
    { startDateTime: '2026-12-22T09:00', endDateTime: '2026-12-22T11:00' },
    { startDateTime: '2026-12-22T10:30', endDateTime: '2026-12-22T12:00' },
  ]);
  assert.equal(internalOverlap?.slotIndex, 1);

  // Clean multi-slot booking
  const cleanMulti = findMultiSlotStudioConflicts(bookings, [
    { startDateTime: '2026-12-22T09:00', endDateTime: '2026-12-22T11:00' },
    { startDateTime: '2026-12-23T09:00', endDateTime: '2026-12-23T11:00' },
  ]);
  assert.equal(cleanMulti, null);
});

test('validateEquipmentSelection checks duplicate line sums, stock limits, and maintenance items', () => {
  assert.equal(
    validateEquipmentSelection([{ equipmentId: 'eq-1', quantity: 2 }], sampleInventory).valid,
    true
  );

  const dupExceed = validateEquipmentSelection(
    [
      { equipmentId: 'eq-1', quantity: 1 },
      { equipmentId: 'eq-1', quantity: 2 },
    ],
    sampleInventory
  );
  assert.equal(dupExceed.valid, false);

  const maint = validateEquipmentSelection([{ equipmentId: 'eq-3', quantity: 1 }], sampleInventory);
  assert.equal(maint.valid, false);
});

test('applyStockDeduction and applyStockRestore keep availableQty within [0, totalQty]', () => {
  const lines = [
    {
      equipmentId: 'eq-1',
      equipmentCode: 'AV-001',
      equipmentName: 'กล้องวิดีโอ Sony FX30',
      unit: 'ชุด',
      quantity: 2,
      note: '',
    },
  ];

  const deducted = applyStockDeduction(sampleInventory, lines);
  assert.equal(deducted.find((e) => e.id === 'eq-1')?.availableQty, 0);

  const restored = applyStockRestore(deducted, lines);
  assert.equal(restored.find((e) => e.id === 'eq-1')?.availableQty, 2);

  const overRestored = applyStockRestore(restored, [{ ...lines[0], quantity: 10 }]);
  assert.equal(overRestored.find((e) => e.id === 'eq-1')?.availableQty, 4);
});

test('generateDocNumber uses academicYear prefix and increments sequentially', () => {
  const refDate = new Date('2026-12-17T10:00:00');
  const existing: ServiceRequest[] = [
    {
      id: '1',
      docNumber: 'ศน.ศส.01-69/002',
      academicYear: '2569',
      type: 'equipment',
      status: 'pending_staff',
      createdAt: '2026-12-16T08:00',
      createdByEmail: 'a@srinan.ac.th',
      requester: { type: 'teacher', fullName: 'ครูเอ', phone: '081' },
      purpose: 'สอน',
      location: 'ห้อง 1',
      borrowDateTime: '2026-12-17T08:00',
      returnDateTime: '2026-12-18T16:00',
      durationDays: 2,
      items: [],
      acceptedTerms: true,
    },
  ];

  assert.equal(generateDocNumber('equipment', existing, '2569', refDate), 'ศน.ศส.01-69/003');
  assert.equal(generateDocNumber('equipment', existing, '2570', refDate), 'ศน.ศส.01-70/001');
  assert.equal(generateDocNumber('studio', existing, '2569', refDate), 'ศน.ศส.02-69/001');
});

test('isEquipmentOverdue, buildImportantAlerts, and borrower history track active & historical loans', () => {
  const now = new Date('2026-12-17T12:00:00');
  const overdueReq: EquipmentRequest = {
    id: 'eq-r1',
    docNumber: 'ศน.ศส.01-69/001',
    academicYear: '2569',
    type: 'equipment',
    status: 'borrowed',
    createdAt: '2026-12-10T09:00',
    createdByEmail: 't@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูบี', phone: '081' },
    purpose: 'ถ่ายกิจกรรม',
    location: 'หอประชุม',
    borrowDateTime: '2026-12-12T08:00',
    returnDateTime: '2026-12-15T16:00',
    durationDays: 4,
    items: [
      {
        equipmentId: 'eq-1',
        equipmentCode: 'AV-001',
        equipmentName: 'กล้องวิดีโอ Sony FX30',
        unit: 'ชุด',
        quantity: 2,
        note: '',
      },
    ],
    acceptedTerms: true,
  };

  assert.equal(isEquipmentOverdue(overdueReq, now), true);

  const metrics = computeDashboardMetrics([overdueReq], now);
  assert.equal(metrics.overdueCount, 1);
  assert.equal(metrics.borrowedItemUnits, 2);
  assert.equal(metrics.pendingCount, 0);

  const alerts = buildImportantAlerts([overdueReq], 'staff', now);
  assert.equal(alerts.some((a) => a.severity === 'danger'), true);

  const borrowers = getCurrentEquipmentBorrowers('eq-1', [overdueReq], now);
  assert.equal(borrowers.length, 1);
  assert.equal(borrowers[0].borrowerName, 'ครูบี');
  assert.equal(borrowers[0].quantity, 2);

  const history = getEquipmentBorrowHistory('eq-1', [overdueReq], now);
  assert.equal(history.length, 1);
});

test('resolveAccountByEmail and getAllowedTabsForRole map permissions accurately', () => {
  const accounts: AuthorizedAccount[] = [
    {
      id: '1',
      email: 'staff01@srinan.ac.th',
      name: 'เจ้าหน้าที่ 1',
      title: 'เจ้าหน้าที่โสตฯ',
      role: 'staff',
      department: 'ศูนย์พัฒนาสื่อฯ',
    },
  ];
  assert.equal(resolveAccountByEmail('STAFF01@SRINAN.AC.TH', accounts)?.role, 'staff');
  assert.equal(resolveAccountByEmail('unknown@srinan.ac.th', accounts), null);

  assert.equal(getAllowedTabsForRole('user').includes('settings'), false);
  assert.equal(getAllowedTabsForRole('user').includes('inventory'), false);
  assert.equal(getAllowedTabsForRole('staff').includes('inventory'), true);
  assert.equal(getAllowedTabsForRole('staff').includes('form-01'), true);
  assert.equal(getAllowedTabsForRole('head').includes('inventory'), true);
  assert.equal(getAllowedTabsForRole('head').includes('analytics'), true);
  assert.equal(getAllowedTabsForRole('admin').includes('settings'), true);
});

test('canEditRequest and canDeleteRequest enforce pre-approval delete and post-approval lock for user and staff', () => {
  const pendingReq: EquipmentRequest = {
    id: 'p1',
    docNumber: 'ศน.ศส.01-69/010',
    academicYear: '2569',
    type: 'equipment',
    status: 'pending_staff',
    createdAt: '2026-12-17T08:00',
    createdByEmail: 'alice@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูอลิซ', phone: '081' },
    purpose: 'สอน',
    location: 'ห้อง 1',
    borrowDateTime: '2026-12-18T08:00',
    returnDateTime: '2026-12-19T16:00',
    durationDays: 2,
    items: [],
    acceptedTerms: true,
  };

  const preApprovedReq: EquipmentRequest = {
    ...pendingReq,
    id: 'p2',
    status: 'pending_head',
    staffReview: {
      reviewedBy: 'เจ้าหน้าที่',
      reviewedAt: '2026-12-17T09:00',
      decision: 'forwarded',
      assignedHeadUnit: 'media_head',
      note: 'ผ่านการตรวจเบื้องต้น',
    },
  };

  const borrowedReq: EquipmentRequest = {
    ...preApprovedReq,
    id: 'p3',
    status: 'borrowed',
  };

  assert.equal(hasPreliminaryApproval(pendingReq), false);
  assert.equal(hasPreliminaryApproval(preApprovedReq), true);

  // Before preliminary approval: owner user & staff can delete and edit; another user cannot
  assert.equal(canDeleteRequest(pendingReq, 'user', 'alice@srinan.ac.th'), true);
  assert.equal(canEditRequest(pendingReq, 'user', 'alice@srinan.ac.th'), true);
  assert.equal(canDeleteRequest(pendingReq, 'user', 'bob@srinan.ac.th'), false);
  assert.equal(canDeleteRequest(pendingReq, 'staff', 'somchai@srinan.ac.th'), true);
  assert.equal(canEditRequest(pendingReq, 'staff', 'somchai@srinan.ac.th'), true);

  // Once preliminary or final approval exists: user and staff CANNOT edit or delete
  assert.equal(canDeleteRequest(preApprovedReq, 'user', 'alice@srinan.ac.th'), false);
  assert.equal(canEditRequest(preApprovedReq, 'user', 'alice@srinan.ac.th'), false);
  assert.equal(canDeleteRequest(preApprovedReq, 'staff', 'somchai@srinan.ac.th'), false);
  assert.equal(canEditRequest(preApprovedReq, 'staff', 'somchai@srinan.ac.th'), false);
  assert.equal(canEditRequest(borrowedReq, 'staff', 'somchai@srinan.ac.th'), false);

  // Admin retains full management override
  assert.equal(canEditRequest(borrowedReq, 'admin', 'admin@srinan.ac.th'), true);
  assert.equal(canDeleteRequest(borrowedReq, 'admin', 'admin@srinan.ac.th'), true);
});

test('account-scoped alerts show only own account items for user and lock overdue alerts from dismissal', () => {
  const now = new Date('2026-12-17T12:00:00');
  const aliceOverdue: EquipmentRequest = {
    id: 'a-ov',
    docNumber: 'ศน.ศส.01-69/020',
    academicYear: '2569',
    type: 'equipment',
    status: 'borrowed',
    createdAt: '2026-12-10T09:00',
    createdByEmail: 'alice@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูอลิซ', phone: '081' },
    purpose: 'ถ่ายภาพ',
    location: 'หอประชุม',
    borrowDateTime: '2026-12-11T08:00',
    returnDateTime: '2026-12-14T16:00',
    durationDays: 4,
    items: [],
    acceptedTerms: true,
  };
  const bobApproved: StudioRequest = {
    id: 'b-app',
    docNumber: 'ศน.ศส.02-69/020',
    academicYear: '2569',
    type: 'studio',
    status: 'approved',
    createdAt: '2026-12-16T09:00',
    createdByEmail: 'bob@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูบ็อบ', phone: '082' },
    activityName: 'บันทึกเทปวิชาเคมี',
    attendeeCount: 4,
    startDateTime: '2026-12-20T09:00',
    endDateTime: '2026-12-20T11:00',
    coordinatorName: 'ครูบ็อบ',
    coordinatorPhone: '082',
  };

  // Alice sees ONLY her own overdue alert (non-dismissible) and NOT Bob's approved alert
  const aliceAlerts = buildImportantAlerts([aliceOverdue, bobApproved], 'user', now, 'alice@srinan.ac.th');
  assert.equal(aliceAlerts.length, 1);
  assert.equal(aliceAlerts[0].id, 'overdue-a-ov');
  assert.equal(aliceAlerts[0].dismissible, false);

  // Bob sees ONLY his own approved alert (dismissible) and NOT Alice's overdue alert
  const bobAlerts = buildImportantAlerts([aliceOverdue, bobApproved], 'user', now, 'bob@srinan.ac.th');
  assert.equal(bobAlerts.length, 1);
  assert.equal(bobAlerts[0].id, 'approved-b-app');
  assert.equal(bobAlerts[0].dismissible, true);

  // Guest (empty email) sees 0 personal alerts
  const guestAlerts = buildImportantAlerts([aliceOverdue, bobApproved], 'user', now, '');
  assert.equal(guestAlerts.length, 0);
});

test('isRequestCompletedOrPast and getEquipmentLoansByDate identify past items and multi-day loans', () => {
  const now = new Date('2026-12-17T14:00:00');
  const returnedEq: EquipmentRequest = {
    id: 'r-1',
    docNumber: 'ศน.ศส.01-69/001',
    academicYear: '2569',
    type: 'equipment',
    status: 'returned',
    createdAt: '2026-12-01T08:00',
    createdByEmail: 'a@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูเอ', phone: '081' },
    purpose: 'สอน',
    location: 'ห้อง 1',
    borrowDateTime: '2026-12-02T08:00',
    returnDateTime: '2026-12-04T16:00',
    durationDays: 3,
    items: [],
    acceptedTerms: true,
  };
  const pastStudio: StudioRequest = {
    id: 's-past',
    docNumber: 'ศน.ศส.02-69/001',
    academicYear: '2569',
    type: 'studio',
    status: 'approved',
    createdAt: '2026-12-01T08:00',
    createdByEmail: 'a@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูเอ', phone: '081' },
    activityName: 'บันทึกเทปเก่า',
    attendeeCount: 3,
    startDateTime: '2026-12-10T09:00',
    endDateTime: '2026-12-10T11:00',
    coordinatorName: 'ครูเอ',
    coordinatorPhone: '081',
  };
  const upcomingStudio: StudioRequest = {
    ...pastStudio,
    id: 's-future',
    startDateTime: '2026-12-20T09:00',
    endDateTime: '2026-12-20T11:00',
  };

  assert.equal(isRequestCompletedOrPast(returnedEq, now), true);
  assert.equal(isRequestCompletedOrPast(pastStudio, now), true);
  assert.equal(isRequestCompletedOrPast(upcomingStudio, now), false);

  const byDate = getEquipmentLoansByDate([returnedEq]);
  assert.equal(byDate.get('2026-12-02')?.length, 1);
  assert.equal(byDate.get('2026-12-03')?.length, 1);
  assert.equal(byDate.get('2026-12-04')?.length, 1);
  assert.equal(byDate.get('2026-12-05'), undefined);
});

test('stripUndefined removes nested undefined properties safely for Firestore writes', () => {
  const payload = {
    id: 'req-1',
    note: undefined,
    nested: {
      name: 'ครูสมชาย',
      advisorName: undefined,
      count: 0,
      active: false,
      empty: '',
    },
    list: [{ a: 1, b: undefined }, { a: 2 }],
  };
  const cleaned = stripUndefined(payload);
  assert.deepEqual(cleaned, {
    id: 'req-1',
    nested: {
      name: 'ครูสมชาย',
      count: 0,
      active: false,
      empty: '',
    },
    list: [{ a: 1 }, { a: 2 }],
  });
  assert.equal('note' in cleaned, false);
  assert.equal('advisorName' in cleaned.nested, false);
});

test('isAllowedEmail strictly allows @srinan.ac.th only and blocks all personal/external domains', () => {
  const accounts: AuthorizedAccount[] = [
    {
      id: '1',
      email: 'staff@srinan.ac.th',
      name: 'เจ้าหน้าที่',
      title: 'เจ้าหน้าที่สื่อฯ',
      role: 'staff',
      department: 'ศูนย์สื่อฯ',
    },
    {
      id: '2',
      email: 'head@srinan.ac.th',
      name: 'หัวหน้างาน',
      title: 'หัวหน้างานสื่อฯ',
      role: 'head',
      headUnit: 'media_head',
      department: 'ศูนย์สื่อฯ',
    },
  ];

  // Valid @srinan.ac.th emails (case-insensitive, trimmed)
  assert.equal(isAllowedEmail('student123@srinan.ac.th'), true);
  assert.equal(isAllowedEmail('  STAFF@SRINAN.AC.TH  '), true);
  assert.equal(resolveEffectiveRole('student123@srinan.ac.th', accounts).role, 'user');
  assert.equal(resolveEffectiveRole('STAFF@SRINAN.AC.TH', accounts).role, 'staff');
  assert.equal(resolveEffectiveRole('head@srinan.ac.th', accounts).headUnit, 'media_head');

  // Strictly block ALL @gmail.com and external/malformed emails (zero exceptions)
  assert.equal(isAllowedEmail('alongkot.sut@gmail.com'), false);
  assert.equal(isAllowedEmail('outsider@gmail.com'), false);
  assert.equal(isAllowedEmail('user@srinan.ac.th.evil.com'), false);
  assert.equal(isAllowedEmail('@srinan.ac.th'), false);
  assert.equal(isAllowedEmail('bad user@srinan.ac.th'), false);
  assert.equal(isAllowedEmail(''), false);
  assert.equal(isAllowedEmail(null), false);
  assert.equal(isAllowedEmail(undefined), false);
});

test('normalizeFirestoreRole trims, lowercases, and validates Firestore role values', () => {
  assert.equal(normalizeFirestoreRole('admin'), 'admin');
  assert.equal(normalizeFirestoreRole('  ADMIN  '), 'admin');
  assert.equal(normalizeFirestoreRole('Head '), 'head');
  assert.equal(normalizeFirestoreRole(' STAFF'), 'staff');
  assert.equal(normalizeFirestoreRole('user'), 'user');
  assert.equal(normalizeFirestoreRole('superadmin'), null);
  assert.equal(normalizeFirestoreRole(''), null);
  assert.equal(normalizeFirestoreRole(null), null);
  assert.equal(normalizeFirestoreRole(undefined), null);
  assert.equal(normalizeFirestoreRole(123), null);
});

test('isSafeImageUrl allows https URLs and compact raster data URLs while blocking unsafe schemes', () => {
  assert.equal(isSafeImageUrl('https://cdn.srinan.ac.th/banner.jpg'), true);
  assert.equal(isSafeImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isSafeImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeImageUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);

  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('http://insecure.example.com/a.jpg'), false);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4='), false);
  assert.equal(isSafeImageUrl(''), false);
  assert.equal(isSafeImageUrl(null), false);
});

test('deduplicateAuthorizedAccounts enforces strictly 1 email = 1 role', () => {
  const deduped = deduplicateAuthorizedAccounts([
    {
      id: '1',
      email: 'Staff.A@SRINAN.AC.TH ',
      name: 'เจ้าหน้าที่ ก',
      title: 'เจ้าหน้าที่',
      role: 'staff',
      headUnit: 'av_head',
      department: 'ศูนย์สื่อฯ',
    },
    {
      id: '2',
      email: 'staff.a@srinan.ac.th',
      name: 'ซ้ำอีเมลเดิม',
      title: 'หัวหน้า',
      role: 'head',
      headUnit: 'media_head',
      department: 'ศูนย์สื่อฯ',
    },
    {
      id: '3',
      email: 'head.av@srinan.ac.th',
      name: 'หัวหน้างานโสตฯ',
      title: 'หัวหน้างาน',
      role: 'head',
      headUnit: 'av_head',
      department: 'งานโสตฯ',
    },
  ]);

  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].email, 'staff.a@srinan.ac.th');
  assert.equal(deduped[0].role, 'staff');
  assert.equal(deduped[0].headUnit, undefined);
  assert.equal(deduped[1].role, 'head');
  assert.equal(deduped[1].headUnit, 'av_head');
});

test('resolveUserAccessFromDoc reads standard 4 roles and headDepartment strictly from users/{emailKey}', () => {
  assert.equal(normalizeEmailKey('  Admin.Test@SRINAN.AC.TH  '), 'admin.test@srinan.ac.th');

  // Pre-assigned admin doc
  const adminRes = resolveUserAccessFromDoc({
    email: 'Admin@SRINAN.AC.TH',
    userDoc: { role: '  ADMIN ' },
  });
  assert.equal(adminRes.role, 'admin');
  assert.equal(adminRes.headDepartment, undefined);

  // Head doc with separate headDepartment field
  const headAvRes = resolveUserAccessFromDoc({
    email: 'head.av@srinan.ac.th',
    userDoc: { role: 'head', headDepartment: 'av_head' },
  });
  assert.equal(headAvRes.role, 'head');
  assert.equal(headAvRes.headDepartment, 'av_head');

  // Head doc with Thai subRole fallback
  assert.equal(normalizeHeadDepartment('หัวหน้างานโสตทัศนศึกษา'), 'av_head');
  assert.equal(normalizeHeadDepartment('หัวหน้างานศูนย์พัฒนาสื่อฯ'), 'media_head');

  const headMediaRes = resolveUserAccessFromDoc({
    email: 'head.media@srinan.ac.th',
    userDoc: { role: 'head', subRole: 'media_head' },
  });
  assert.equal(headMediaRes.role, 'head');
  assert.equal(headMediaRes.headDepartment, 'media_head');

  // Missing doc defaults to 'user'
  const newRes = resolveUserAccessFromDoc({
    email: 'student@srinan.ac.th',
    userDoc: null,
  });
  assert.equal(newRes.role, 'user');

  // External email is always downgraded to 'user'
  const externalRes = resolveUserAccessFromDoc({
    email: 'outsider@gmail.com',
    userDoc: { role: 'admin' },
  });
  assert.equal(externalRes.role, 'user');
});

test('parseThaiDateToIso and parseTypedTime24h support flexible direct typing alongside calendar selection', () => {
  // Buddhist Era & AD with /, -, ., and ISO
  assert.equal(parseThaiDateToIso('17/12/2569'), '2026-12-17');
  assert.equal(parseThaiDateToIso('5/1/2569'), '2026-01-05');
  assert.equal(parseThaiDateToIso('17-12-2569'), '2026-12-17');
  assert.equal(parseThaiDateToIso('17.12.2569'), '2026-12-17');
  assert.equal(parseThaiDateToIso('17/12/2026'), '2026-12-17');
  assert.equal(parseThaiDateToIso('2026-12-17'), '2026-12-17');
  assert.equal(parseThaiDateToIso('31/02/2569'), null);

  // 24-hour typed times
  assert.deepEqual(parseTypedTime24h('08:30'), { hour: '08', minute: '30' });
  assert.deepEqual(parseTypedTime24h('8:05'), { hour: '08', minute: '05' });
  assert.deepEqual(parseTypedTime24h('16.45 น.'), { hour: '16', minute: '45' });
  assert.deepEqual(parseTypedTime24h('1330'), { hour: '13', minute: '30' });
  assert.equal(parseTypedTime24h('25:00'), null);
  assert.equal(parseTypedTime24h('12:75'), null);
});

test('signature helpers validate data URLs, map Tailwind sizes, and fall back to printed name when unsigned', () => {
  const validSig = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal(isSafeSignatureDataUrl(validSig), true);
  assert.equal(isSafeSignatureDataUrl('https://example.com/sig.png'), false);
  assert.equal(isSafeSignatureDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);

  assert.equal(normalizeSignatureSize('lg'), 'lg');
  assert.equal(normalizeSignatureSize('unknown'), 'md');
  assert.equal(getSignatureSizeClasses('xs').includes('max-h-7'), true);
  assert.equal(getSignatureSizeClasses('xl').includes('max-h-16'), true);

  // Acted without signature -> prints full name inside signature slot
  const noSigState = resolveSignatureRenderState({
    hasActed: true,
    signerName: 'ครูสมศรี ใจดี',
    actorEmail: 'somsri@srinan.ac.th',
    currentUserEmail: 'other@srinan.ac.th',
  });
  assert.equal(noSigState.mode, 'name');
  assert.equal(noSigState.printedName, 'ครูสมศรี ใจดี');

  // Acted with snapshot signature -> renders image with chosen size
  const snapSigState = resolveSignatureRenderState({
    hasActed: true,
    snapUrl: validSig,
    snapSize: 'lg',
    signerName: 'ครูสมศรี ใจดี',
    actorEmail: 'somsri@srinan.ac.th',
    currentUserEmail: 'other@srinan.ac.th',
  });
  assert.equal(snapSigState.mode, 'image');
  assert.equal(snapSigState.signatureUrl, validSig);
  assert.equal(snapSigState.signatureSize, 'lg');

  // Current user is the actor and uploaded a new signature later -> live signature updates preview
  const liveActorState = resolveSignatureRenderState({
    hasActed: true,
    signerName: 'ครูสมศรี ใจดี',
    actorEmail: 'somsri@srinan.ac.th',
    currentUserEmail: 'SOMSRI@srinan.ac.th',
    currentUserSignatureUrl: validSig,
    currentUserSignatureSize: 'sm',
  });
  assert.equal(liveActorState.mode, 'image');
  assert.equal(liveActorState.signatureSize, 'sm');

  // Not yet reviewed/approved -> stays pending dots
  const pendingState = resolveSignatureRenderState({
    hasActed: false,
    signerName: 'เจ้าหน้าที่เริ่มต้น',
  });
  assert.equal(pendingState.mode, 'pending');
});

test('resolveSavedRequesterInfo and resolveDepartmentSelection auto-fill from saved profile or latest request only', () => {
  assert.deepEqual(resolveDepartmentSelection('คณิตศาสตร์'), {
    departmentSelect: 'คณิตศาสตร์',
    customDepartment: '',
  });
  assert.deepEqual(resolveDepartmentSelection('กลุ่มบริหารทั่วไป'), {
    departmentSelect: '__other__',
    customDepartment: 'กลุ่มบริหารทั่วไป',
  });
  assert.deepEqual(resolveDepartmentSelection(''), {
    departmentSelect: '',
    customDepartment: '',
  });

  const olderReq: StudioRequest = {
    id: 'st-old',
    docNumber: 'ศน.ศส.02-69/001',
    academicYear: '2569',
    type: 'studio',
    status: 'approved',
    createdAt: '2026-12-01T09:00',
    createdByEmail: 'teacher01@srinan.ac.th',
    requester: {
      type: 'teacher',
      fullName: 'ครูเก่า',
      phone: '0810000001',
      position: 'ครู',
      department: 'ภาษาไทย',
    },
    activityName: 'เก่า',
    attendeeCount: 2,
    startDateTime: '2026-12-02T09:00',
    endDateTime: '2026-12-02T11:00',
    coordinatorName: 'ครูเก่า',
    coordinatorPhone: '0810000001',
  };

  const newerReq: StudioRequest = {
    ...olderReq,
    id: 'st-new',
    docNumber: 'ศน.ศส.02-69/005',
    createdAt: '2026-12-10T14:00',
    requester: {
      type: 'teacher',
      fullName: 'ครูสมหญิง แก้วใส',
      phone: '0891234567',
      position: 'ครูชำนาญการ',
      department: 'วิทยาศาสตร์และเทคโนโลยี',
    },
  };

  // First-time user with zero prior requests -> stays blank (null)
  assert.equal(
    resolveSavedRequesterInfo({
      profileRequester: null,
      requests: [olderReq, newerReq],
      currentUserEmail: 'brandnew@srinan.ac.th',
    }),
    null
  );

  // User with prior requests -> falls back to their newest submitted requester info
  const fromHistory = resolveSavedRequesterInfo({
    profileRequester: null,
    requests: [olderReq, newerReq],
    currentUserEmail: 'TEACHER01@SRINAN.AC.TH',
  });
  assert.equal(fromHistory?.fullName, 'ครูสมหญิง แก้วใส');
  assert.equal(fromHistory?.phone, '0891234567');

  // Saved profile requester takes priority over older history
  const fromProfile = resolveSavedRequesterInfo({
    profileRequester: {
      type: 'student',
      fullName: 'น.ส.มานี มีใจ',
      phone: '0822223333',
      grade: 'ม.5/1',
      studentNumber: '12',
      studentId: '12345',
      subject: 'การสื่อสาร',
    },
    requests: [newerReq],
    currentUserEmail: 'teacher01@srinan.ac.th',
  });
  assert.equal(fromProfile?.type, 'student');
  assert.equal(fromProfile?.fullName, 'น.ส.มานี มีใจ');
});

test('equipment category resolution, equipmentGroup routing, and role-based signatory sync work seamlessly', () => {
  const customCategories = resolveEquipmentCategories({
    equipmentCategories: [
      { id: 'c1', name: 'กล้องไลฟ์สด', headUnit: 'media_head' },
      { id: 'c2', name: 'ชุดเครื่องเสียงสนาม', headUnit: 'av_head' },
    ],
  });

  assert.equal(customCategories.length, 2);
  assert.equal(getCategoryHeadUnit('กล้องไลฟ์สด', customCategories), 'media_head');
  assert.equal(getCategoryHeadUnit('ชุดเครื่องเสียงสนาม', customCategories), 'av_head');
  assert.equal(getEquipmentGroupLabel('media_head'), 'กลุ่มอุปกรณ์งานสื่อ');
  assert.equal(getEquipmentGroupLabel('av_head'), 'กลุ่มอุปกรณ์งานโสต');

  const customInventory: EquipmentItem[] = [
    {
      id: 'eq-m1',
      code: 'M-01',
      name: 'กล้องสตรีม',
      category: 'กล้องไลฟ์สด',
      totalQty: 2,
      availableQty: 2,
      unit: 'ชุด',
      status: 'active',
    },
    {
      id: 'eq-a1',
      code: 'A-01',
      name: 'มิกเซอร์เสียง',
      category: 'ชุดเครื่องเสียงสนาม',
      totalQty: 1,
      availableQty: 1,
      unit: 'เครื่อง',
      status: 'active',
    },
  ];

  assert.equal(
    inferEquipmentGroupFromItems([{ equipmentId: 'eq-a1' }], customInventory, customCategories),
    'av_head'
  );

  const avEqRequest: EquipmentRequest = {
    id: 'eq-av-1',
    docNumber: 'ศน.ศส.01-69/101',
    academicYear: '2569',
    type: 'equipment',
    equipmentGroup: 'av_head',
    status: 'pending_head',
    createdAt: '2026-12-17T09:00',
    createdByEmail: 'teacher@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูสมชาย', phone: '081' },
    purpose: 'งานประชุมผู้ปกครอง',
    location: 'หอประชุม',
    borrowDateTime: '2026-12-18T08:00',
    returnDateTime: '2026-12-18T16:00',
    durationDays: 1,
    items: [
      {
        equipmentId: 'eq-a1',
        equipmentCode: 'A-01',
        equipmentName: 'มิกเซอร์เสียง',
        unit: 'เครื่อง',
        quantity: 1,
        note: '',
      },
    ],
    acceptedTerms: true,
  };

  assert.equal(resolveEquipmentRequestHeadUnit(avEqRequest, customInventory, customCategories), 'av_head');

  // Head alert routing respects equipmentGroup
  const avAlerts = buildImportantAlerts([avEqRequest], 'head', new Date('2026-12-17T10:00:00'), 'head.av@srinan.ac.th', 'av_head');
  assert.equal(avAlerts.some((a) => a.severity === 'info'), true);
  const mediaAlerts = buildImportantAlerts([avEqRequest], 'head', new Date('2026-12-17T10:00:00'), 'head.media@srinan.ac.th', 'media_head');
  assert.equal(mediaAlerts.some((a) => a.severity === 'info'), false);

  // Role-based signatory sync and lookup
  const roleUsers = [
    {
      email: 'staff@srinan.ac.th',
      displayName: 'นายวิทยา โสตศิลป์',
      title: 'นักวิชาการโสตทัศนศึกษา',
      role: 'staff' as const,
    },
    {
      email: 'media.head@srinan.ac.th',
      displayName: 'นางสาวณัฐธิดา สื่อดี',
      title: 'หัวหน้างานศูนย์พัฒนาสื่อ นวัตกรรมฯ',
      role: 'head' as const,
      headDepartment: 'media_head' as const,
    },
    {
      email: 'av.head@srinan.ac.th',
      displayName: 'นายอนุชา ใจเที่ยง',
      title: 'หัวหน้างานโสตทัศนศึกษา',
      role: 'head' as const,
      headDepartment: 'av_head' as const,
    },
  ];

  const synced = syncSignatoriesFromUsers(roleUsers, {
    staffOfficerName: '',
    staffOfficerTitle: 'ค่าเดิม',
    mediaHeadName: '',
    mediaHeadTitle: 'ค่าเดิม',
    avHeadName: '',
    avHeadTitle: 'ค่าเดิม',
  });
  assert.equal(synced.staffOfficerName, 'นายวิทยา โสตศิลป์');
  assert.equal(synced.staffOfficerTitle, 'นักวิชาการโสตทัศนศึกษา');
  assert.equal(synced.mediaHeadName, 'นางสาวณัฐธิดา สื่อดี');
  assert.equal(synced.avHeadName, 'นายอนุชา ใจเที่ยง');

  const resolvedAvHead = resolveRoleSignatory({
    targetRole: 'head',
    unit: 'av_head',
    users: roleUsers,
    settings: synced,
    actingUser: {
      email: 'admin@srinan.ac.th',
      name: 'ผู้ดูแลระบบ',
      title: 'Admin',
      actualRole: 'admin',
    },
  });
  assert.equal(resolvedAvHead.name, 'นายอนุชา ใจเที่ยง');
  assert.equal(resolvedAvHead.title, 'หัวหน้างานโสตทัศนศึกษา');
});

test('hidden equipment and multi-room studio visibility, conflict scoping, and live status work correctly', () => {
  const hiddenEq: EquipmentItem = {
    ...sampleInventory[0],
    id: 'eq-hidden',
    code: 'HID-01',
    name: 'กล้องสำรอง (ซ่อน)',
    isHidden: true,
  };
  assert.equal(isEquipmentVisibleForBorrow(sampleInventory[0]), true);
  assert.equal(isEquipmentVisibleForBorrow(hiddenEq), false);
  const hiddenResult = validateEquipmentSelection(
    [{ equipmentId: 'eq-hidden', quantity: 1 }],
    [...sampleInventory, hiddenEq]
  );
  assert.equal(hiddenResult.valid, false);
  assert.equal(hiddenResult.error?.includes('ถูกซ่อน'), true);

  const visibleRoom: StudioRoom = {
    id: 'studio-1',
    code: 'ST-01',
    name: 'ห้องสตูดิโอหลัก',
    capacity: 15,
    status: 'active',
    isHidden: false,
  };
  const hiddenRoom: StudioRoom = {
    id: 'studio-2',
    code: 'ST-02',
    name: 'ห้องสตูดิโอ 2',
    capacity: 10,
    status: 'active',
    isHidden: true,
  };
  assert.equal(isStudioRoomVisibleForBooking(visibleRoom), true);
  assert.equal(isStudioRoomVisibleForBooking(hiddenRoom), false);

  const multiRoomBookings: StudioRequest[] = [
    {
      id: 'b-room1',
      docNumber: 'ศน.ศส.02-69/101',
      academicYear: '2569',
      type: 'studio',
      status: 'approved',
      createdAt: '2026-12-17T08:00',
      createdByEmail: 't1@srinan.ac.th',
      requester: { type: 'teacher', fullName: 'ครูเอ', phone: '081' },
      studioId: 'studio-1',
      studioName: 'ห้องสตูดิโอหลัก',
      activityName: 'บันทึกเทปห้อง 1',
      attendeeCount: 5,
      startDateTime: '2026-12-18T09:00',
      endDateTime: '2026-12-18T11:00',
      coordinatorName: 'ครูเอ',
      coordinatorPhone: '081',
    },
    {
      id: 'b-legacy',
      docNumber: 'ศน.ศส.02-69/100',
      academicYear: '2569',
      type: 'studio',
      status: 'approved',
      createdAt: '2026-12-17T07:00',
      createdByEmail: 't2@srinan.ac.th',
      requester: { type: 'teacher', fullName: 'ครูบี', phone: '082' },
      activityName: 'บันทึกเทปเดิม (ไม่มี studioId)',
      attendeeCount: 4,
      startDateTime: '2026-12-18T13:00',
      endDateTime: '2026-12-18T15:00',
      coordinatorName: 'ครูบี',
      coordinatorPhone: '082',
    },
  ];

  // Booking studio-2 at the same time as studio-1 should NOT conflict
  assert.equal(
    findStudioConflict(
      multiRoomBookings,
      '2026-12-18T09:30',
      '2026-12-18T10:30',
      undefined,
      'studio-2',
      false
    ),
    null
  );
  // Booking studio-1 at the same time DOES conflict
  assert.equal(
    findStudioConflict(
      multiRoomBookings,
      '2026-12-18T09:30',
      '2026-12-18T10:30',
      undefined,
      'studio-1',
      true
    )?.id,
    'b-room1'
  );
  // Primary room detects legacy booking (without studioId), while secondary room does not
  assert.equal(
    findMultiSlotStudioConflicts(
      multiRoomBookings,
      [{ startDateTime: '2026-12-18T13:30', endDateTime: '2026-12-18T14:30' }],
      undefined,
      'studio-1',
      true
    )?.conflictRequest?.id,
    'b-legacy'
  );
  assert.equal(
    findMultiSlotStudioConflicts(
      multiRoomBookings,
      [{ startDateTime: '2026-12-18T13:30', endDateTime: '2026-12-18T14:30' }],
      undefined,
      'studio-2',
      false
    ),
    null
  );

  // Live status per room at 2026-12-18T09:30
  const checkNow = new Date('2026-12-18T09:30:00');
  const room1Status = getStudioLiveStatusForRoom(multiRoomBookings, 'studio-1', true, checkNow);
  assert.equal(room1Status.inUseNow, true);
  assert.equal(room1Status.activeBooking?.id, 'b-room1');
  assert.equal(room1Status.upcomingToday.length, 1);
  assert.equal(room1Status.upcomingToday[0].request.id, 'b-legacy');

  const room2Status = getStudioLiveStatusForRoom(multiRoomBookings, 'studio-2', false, checkNow);
  assert.equal(room2Status.inUseNow, false);
  assert.equal(room2Status.upcomingToday.length, 0);
});

test('filterEquipmentForPicker scopes by approval group, availability toggle, category pills, and search', () => {
  const categories = [
    { id: 'c1', name: 'กล้องถ่ายภาพและวิดีโอ', headUnit: 'media_head' as const },
    { id: 'c2', name: 'อุปกรณ์บันทึกและสำรองข้อมูล', headUnit: 'media_head' as const },
    { id: 'c3', name: 'ระบบเสียง', headUnit: 'av_head' as const },
  ];
  const pickerInventory: EquipmentItem[] = [
    {
      id: 'p1',
      code: 'ศส.001',
      name: 'กล้อง Sony Alpha A7 IV',
      category: 'กล้องถ่ายภาพและวิดีโอ',
      totalQty: 3,
      availableQty: 2,
      unit: 'ชุด',
      status: 'active',
    },
    {
      id: 'p2',
      code: 'ศส.002',
      name: 'Memory Card 128GB',
      category: 'อุปกรณ์บันทึกและสำรองข้อมูล',
      totalQty: 5,
      availableQty: 0,
      unit: 'แผ่น',
      status: 'active',
    },
    {
      id: 'p3',
      code: 'ศส.003',
      name: 'กล้องซ่อนในระบบ',
      category: 'กล้องถ่ายภาพและวิดีโอ',
      totalQty: 1,
      availableQty: 1,
      unit: 'ชุด',
      status: 'active',
      isHidden: true,
    },
    {
      id: 'p4',
      code: 'โสต.001',
      name: 'ไมโครโฟนไร้สาย',
      category: 'ระบบเสียง',
      totalQty: 4,
      availableQty: 4,
      unit: 'ชุด',
      status: 'active',
    },
  ];

  // Media group with availableOnly: true hides p2 (0 qty), p3 (hidden), p4 (av_head)
  const mediaAvailOnly = filterEquipmentForPicker({
    inventory: pickerInventory,
    equipmentGroup: 'media_head',
    configuredCategories: categories,
    availableOnly: true,
    selectedCategory: 'all',
    searchQuery: '',
  });
  assert.equal(mediaAvailOnly.filteredItems.length, 1);
  assert.equal(mediaAvailOnly.filteredItems[0].id, 'p1');
  assert.deepEqual(mediaAvailOnly.categories, [
    { name: 'กล้องถ่ายภาพและวิดีโอ', count: 1 },
    { name: 'อุปกรณ์บันทึกและสำรองข้อมูล', count: 0 },
  ]);

  // Turning off availableOnly reveals p2 (0 qty) inside media_head
  const mediaAll = filterEquipmentForPicker({
    inventory: pickerInventory,
    equipmentGroup: 'media_head',
    configuredCategories: categories,
    availableOnly: false,
    selectedCategory: 'all',
    searchQuery: 'Memory',
  });
  assert.equal(mediaAll.filteredItems.length, 1);
  assert.equal(mediaAll.filteredItems[0].id, 'p2');

  // Search by equipment code works case-insensitively
  const searchByCode = filterEquipmentForPicker({
    inventory: pickerInventory,
    equipmentGroup: 'media_head',
    configuredCategories: categories,
    availableOnly: true,
    selectedCategory: 'all',
    searchQuery: 'ศส.001',
  });
  assert.equal(searchByCode.filteredItems.length, 1);
  assert.equal(searchByCode.filteredItems[0].id, 'p1');

  // AV group scopes strictly to av_head items
  const avResult = filterEquipmentForPicker({
    inventory: pickerInventory,
    equipmentGroup: 'av_head',
    configuredCategories: categories,
    availableOnly: true,
    selectedCategory: 'ระบบเสียง',
    searchQuery: '',
  });
  assert.equal(avResult.filteredItems.length, 1);
  assert.equal(avResult.filteredItems[0].id, 'p4');
});

test('resolveQuickPresets provides default presets when unsaved and honors explicit empty config', () => {
  const defaults = resolveQuickPresets(undefined);
  assert.equal(defaults.length, FALLBACK_QUICK_PRESETS.length);
  assert.ok(defaults.some((p) => p.equipmentGroup === 'media_head'));
  assert.ok(defaults.some((p) => p.equipmentGroup === 'av_head'));

  const explicitlyCleared = resolveQuickPresets({ quickPresets: [] });
  assert.equal(explicitlyCleared.length, 0);

  assert.equal(getAllowedTabsForRole('head').includes('settings'), true);
});

test('resolveQuickPresetAutoPick picks available stock, skips unavailable/hidden, clamps qty, and reports missing slots', () => {
  const categories = [
    { id: 'c1', name: 'กล้องถ่ายภาพและวิดีโอ', headUnit: 'media_head' as const },
    { id: 'c2', name: 'อุปกรณ์เสริมถ่ายทำ', headUnit: 'media_head' as const },
    { id: 'c3', name: 'อุปกรณ์บันทึกเสียง', headUnit: 'av_head' as const },
  ];
  const inv: EquipmentItem[] = [
    {
      id: 'cam-1',
      code: 'ศส.001',
      name: 'กล้องถ่ายภาพ Sony A6400',
      category: 'กล้องถ่ายภาพและวิดีโอ',
      totalQty: 2,
      availableQty: 0, // Out of stock
      unit: 'ชุด',
      status: 'active',
    },
    {
      id: 'cam-2',
      code: 'ศส.002',
      name: 'กล้องถ่ายภาพ Canon EOS R50',
      category: 'กล้องถ่ายภาพและวิดีโอ',
      totalQty: 2,
      availableQty: 2, // Available!
      unit: 'ชุด',
      status: 'active',
    },
    {
      id: 'sd-64',
      code: 'ศส.010',
      name: 'Memory Card SD 64GB SanDisk',
      category: 'อุปกรณ์เสริมถ่ายทำ',
      totalQty: 5,
      availableQty: 3,
      unit: 'แผ่น',
      status: 'active',
    },
    {
      id: 'tripod-hidden',
      code: 'ศส.020',
      name: 'ขาตั้งกล้อง Manfrotto',
      category: 'อุปกรณ์เสริมถ่ายทำ',
      totalQty: 2,
      availableQty: 2,
      unit: 'อัน',
      status: 'active',
      isHidden: true,
    },
    {
      id: 'av-mic',
      code: 'โสต.005',
      name: 'ไมค์ลอยไร้สาย Shure',
      category: 'อุปกรณ์บันทึกเสียง',
      totalQty: 4,
      availableQty: 1,
      unit: 'ตัว',
      status: 'active',
    },
  ];

  const videoPreset: QuickPreset = {
    id: 'p-video',
    name: 'ชุดถ่ายวิดีโอ',
    equipmentGroup: 'media_head',
    enabled: true,
    slots: [
      { id: 's1', label: 'กล้องถ่ายภาพ', category: 'กล้องถ่ายภาพและวิดีโอ', keyword: 'กล้อง/Camera', quantity: 1 },
      { id: 's2', label: 'Memory 64GB', category: 'อุปกรณ์เสริมถ่ายทำ', keyword: 'Memory 64GB/Memory', quantity: 1 },
      { id: 's3', label: 'ขาตั้งกล้อง', category: 'อุปกรณ์เสริมถ่ายทำ', keyword: 'ขาตั้ง/Tripod', quantity: 1 },
    ],
  };

  // Skips out-of-stock cam-1, picks cam-2 and sd-64, reports tripod as missing because it is hidden
  const res = resolveQuickPresetAutoPick({
    preset: videoPreset,
    inventory: inv,
    configuredCategories: categories,
  });
  assert.equal(res.matchedLines.length, 2);
  assert.equal(res.matchedLines[0].item.id, 'cam-2');
  assert.equal(res.matchedLines[1].item.id, 'sd-64');
  assert.deepEqual(res.missingLabels, ['ขาตั้งกล้อง']);

  // Calling again when cam-2 and sd-64 are already selected does not duplicate them
  const resAgain = resolveQuickPresetAutoPick({
    preset: videoPreset,
    inventory: inv,
    configuredCategories: categories,
    alreadySelectedIds: ['cam-2', 'sd-64'],
  });
  assert.equal(resAgain.matchedLines.length, 0);
  assert.deepEqual(resAgain.skippedAlreadySelected, ['กล้องถ่ายภาพ', 'Memory 64GB']);
  assert.deepEqual(resAgain.missingLabels, ['ขาตั้งกล้อง']);

  // Pinned equipmentId clamps quantity to availableQty (requested 2, available 1)
  const avPinnedPreset: QuickPreset = {
    id: 'p-av-pinned',
    name: 'ชุดไมค์เจาะจง',
    equipmentGroup: 'av_head',
    enabled: true,
    slots: [{ id: 's-mic', label: 'ไมค์ลอย', equipmentId: 'av-mic', quantity: 2 }],
  };
  const avRes = resolveQuickPresetAutoPick({
    preset: avPinnedPreset,
    inventory: inv,
    configuredCategories: categories,
  });
  assert.equal(avRes.matchedLines.length, 1);
  assert.equal(avRes.matchedLines[0].item.id, 'av-mic');
  assert.equal(avRes.matchedLines[0].quantity, 1);
});

test('computeTopUsersAnalytics ranks teachers and students separately with accurate totals and rates', () => {
  const sampleRequests: ServiceRequest[] = [
    {
      id: 't1-1',
      docNumber: 'ศน.ศส.01-69/001',
      academicYear: '2569',
      type: 'equipment',
      status: 'returned',
      createdAt: '2026-06-01T08:00',
      createdByEmail: 'teacher1@srinan.ac.th',
      requester: {
        type: 'teacher',
        fullName: 'ครูสมศรี ใจดี',
        phone: '081',
        position: 'ครูชำนาญการ',
        department: 'วิทยาศาสตร์และเทคโนโลยี',
      },
      purpose: 'ถ่ายทำสื่อการสอน',
      location: 'ห้องวิทย์ 1',
      borrowDateTime: '2026-06-02T08:30',
      returnDateTime: '2026-06-04T16:00',
      durationDays: 3,
      items: [
        { equipmentId: 'eq1', equipmentCode: 'ศส.01', equipmentName: 'กล้อง', unit: 'ชุด', quantity: 2, note: '' },
      ],
      acceptedTerms: true,
      returnInfo: { staffCheckedAt: '2026-06-04T15:00' }, // On time
    },
    {
      id: 't1-2',
      docNumber: 'ศน.ศส.02-69/001',
      academicYear: '2569',
      type: 'studio',
      status: 'approved',
      createdAt: '2026-06-05T08:00',
      createdByEmail: 'teacher1@srinan.ac.th',
      requester: {
        type: 'teacher',
        fullName: 'ครูสมศรี ใจดี',
        phone: '081',
        position: 'ครูชำนาญการ',
        department: 'วิทยาศาสตร์และเทคโนโลยี',
      },
      activityName: 'อัดคลิปติว O-NET',
      attendeeCount: 15,
      startDateTime: '2026-06-06T09:00',
      endDateTime: '2026-06-06T11:00',
      coordinatorName: 'ครูสมศรี ใจดี',
      coordinatorPhone: '081',
    },
    {
      id: 't2-1',
      docNumber: 'ศน.ศส.01-69/002',
      academicYear: '2569',
      type: 'equipment',
      status: 'rejected',
      createdAt: '2026-06-07T08:00',
      createdByEmail: 'teacher2@srinan.ac.th',
      requester: {
        type: 'teacher',
        fullName: 'ครูวิชัย เก่งกล้า',
        phone: '082',
        position: 'ครู',
        department: 'ภาษาไทย',
      },
      purpose: 'ประชุม',
      location: 'หอประชุม',
      borrowDateTime: '2026-06-08T08:30',
      returnDateTime: '2026-06-08T16:00',
      durationDays: 1,
      items: [
        { equipmentId: 'eq2', equipmentCode: 'โสต.01', equipmentName: 'ไมค์', unit: 'ตัว', quantity: 3, note: '' },
      ],
      acceptedTerms: true,
    },
    {
      id: 's1-1',
      docNumber: 'ศน.ศส.01-69/003',
      academicYear: '2569',
      type: 'equipment',
      status: 'returned',
      createdAt: '2026-06-10T08:00',
      createdByEmail: 'stu1@srinan.ac.th',
      requester: {
        type: 'student',
        fullName: 'น.ส.กานดา มานะ',
        phone: '083',
        grade: 'ม.5/1',
        studentNumber: '12',
        studentId: '54321',
        subject: 'คอมพิวเตอร์',
      },
      purpose: 'ถ่ายหนังสั้น',
      location: 'สนามโรงเรียน',
      borrowDateTime: '2026-06-11T08:30',
      returnDateTime: '2026-06-12T16:00',
      durationDays: 2,
      items: [
        { equipmentId: 'eq1', equipmentCode: 'ศส.01', equipmentName: 'กล้อง', unit: 'ชุด', quantity: 1, note: '' },
      ],
      acceptedTerms: true,
      returnInfo: { staffCheckedAt: '2026-06-13T10:00' }, // Late return
    },
  ];

  const summary = computeTopUsersAnalytics(sampleRequests);
  assert.equal(summary.uniqueTeacherCount, 2);
  assert.equal(summary.uniqueStudentCount, 1);
  assert.equal(summary.topTeachers[0].fullName, 'ครูสมศรี ใจดี');
  assert.equal(summary.topTeachers[0].totalRequests, 2);
  assert.equal(summary.topTeachers[0].equipmentRequests, 1);
  assert.equal(summary.topTeachers[0].studioRequests, 1);
  assert.equal(summary.topTeachers[0].totalBorrowedUnits, 2);

  assert.equal(summary.topStudents[0].fullName, 'น.ส.กานดา มานะ');
  assert.equal(summary.topStudents[0].departmentOrGrade, 'ม.5/1');
  assert.equal(summary.topStudents[0].totalRequests, 1);

  assert.equal(summary.approvalRatePct, 75); // 3 approved/returned out of 4 decided
  assert.equal(summary.onTimeReturnRatePct, 50); // 1 on-time out of 2 returned
  assert.equal(summary.totalStudioAttendees, 15);
  assert.equal(summary.totalBorrowedUnits, 3); // 2 + 1 (rejected 3 excluded)
  assert.equal(summary.avgBorrowDays, 2.5); // (3 + 2) / 2
});

test('toLocalDateTimeIso formats local date and 24-hour time accurately without UTC drift', () => {
  const localDate = new Date(2026, 11, 18, 9, 5, 0);
  const iso = toLocalDateTimeIso(localDate);
  assert.equal(iso, '2026-12-18T09:05');
  assert.equal(formatThaiDateTime(iso), '18/12/2569 09:05 น.');
});

test('filterPrivilegedUsers keeps only admin, head, and staff roles (hiding regular user accounts)', () => {
  assert.equal(isPrivilegedRole('admin'), true);
  assert.equal(isPrivilegedRole(' HEAD '), true);
  assert.equal(isPrivilegedRole('Staff'), true);
  assert.equal(isPrivilegedRole('user'), false);
  assert.equal(isPrivilegedRole('USER'), false);
  assert.equal(isPrivilegedRole(''), false);
  assert.equal(isPrivilegedRole(undefined), false);

  const mixedUsers = [
    { email: 'admin@srinan.ac.th', role: 'admin' },
    { email: 'head@srinan.ac.th', role: 'Head' },
    { email: 'staff@srinan.ac.th', role: ' staff ' },
    { email: 'teacher1@srinan.ac.th', role: 'user' },
    { email: 'student1@srinan.ac.th', role: 'USER' },
    { email: 'unknown@srinan.ac.th', role: undefined },
  ];
  const filtered = filterPrivilegedUsers(mixedUsers);
  assert.deepEqual(
    filtered.map((u) => u.email),
    ['admin@srinan.ac.th', 'head@srinan.ac.th', 'staff@srinan.ac.th']
  );

  // Regular user with no Firestore users doc still resolves cleanly to role: 'user'
  const fallbackAccess = resolveUserAccessFromDoc({
    email: 'student99@srinan.ac.th',
    userDoc: null,
  });
  assert.equal(fallbackAccess.role, 'user');
  assert.equal(fallbackAccess.headDepartment, undefined);
});

test('filterRequestsVisibleForRole scopes user to own requests, head to assigned unit + own, and admin to all', () => {
  const categories = [
    { id: 'c1', name: 'กล้องถ่ายภาพและวิดีโอ', headUnit: 'media_head' as const },
    { id: 'c2', name: 'ระบบเสียง', headUnit: 'av_head' as const },
  ];
  const reqMediaOwn: EquipmentRequest = {
    id: 'r-media-own',
    docNumber: 'ศน.ศส.01-69/001',
    academicYear: '2569',
    type: 'equipment',
    equipmentGroup: 'media_head',
    status: 'pending_head',
    createdAt: '2026-12-10T09:00',
    createdByEmail: 'teacher1@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูเอ', phone: '081' },
    purpose: 'ถ่ายภาพกิจกรรม',
    location: 'หอประชุม',
    borrowDateTime: '2026-12-11T08:30',
    returnDateTime: '2026-12-11T16:00',
    durationDays: 1,
    items: [
      { equipmentId: 'eq-1', equipmentCode: 'CAM-01', equipmentName: 'กล้อง', unit: 'ชุด', quantity: 1, note: '' },
    ],
    acceptedTerms: true,
  };
  const reqAvOther: EquipmentRequest = {
    ...reqMediaOwn,
    id: 'r-av-other',
    docNumber: 'ศน.ศส.01-69/002',
    equipmentGroup: 'av_head',
    createdAt: '2026-12-11T09:00',
    createdByEmail: 'teacher2@srinan.ac.th',
    purpose: 'ยืมเครื่องเสียง',
  };
  const reqStudioMedia: StudioRequest = {
    id: 'r-studio-media',
    docNumber: 'ศน.ศส.02-69/001',
    academicYear: '2569',
    type: 'studio',
    status: 'pending_head',
    createdAt: '2026-12-12T09:00',
    createdByEmail: 'teacher2@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูบี', phone: '082' },
    activityName: 'บันทึกเทปสอน',
    attendeeCount: 5,
    startDateTime: '2026-12-15T09:00',
    endDateTime: '2026-12-15T11:00',
    coordinatorName: 'ครูบี',
    coordinatorPhone: '082',
  };
  const reqAvHeadOwnMedia: EquipmentRequest = {
    ...reqMediaOwn,
    id: 'r-avhead-own-media',
    docNumber: 'ศน.ศส.01-69/003',
    equipmentGroup: 'media_head',
    createdAt: '2026-12-13T09:00',
    createdByEmail: 'head.av@srinan.ac.th',
  };
  const allReqs: ServiceRequest[] = [reqMediaOwn, reqAvOther, reqStudioMedia, reqAvHeadOwnMedia];

  // Regular user sees ONLY own requests
  const userVisible = filterRequestsVisibleForRole({
    requests: allReqs,
    role: 'user',
    headUnit: 'media_head',
    currentUserEmail: 'teacher1@srinan.ac.th',
    inventory: sampleInventory,
    categories,
  });
  assert.deepEqual(userVisible.map((r) => r.id), ['r-media-own']);

  // Media head sees media equipment + media studio (excludes AV-only request)
  const mediaHeadVisible = filterRequestsVisibleForRole({
    requests: allReqs,
    role: 'head',
    headUnit: 'media_head',
    currentUserEmail: 'head.media@srinan.ac.th',
    inventory: sampleInventory,
    categories,
  });
  assert.deepEqual(mediaHeadVisible.map((r) => r.id), [
    'r-media-own',
    'r-studio-media',
    'r-avhead-own-media',
  ]);

  // AV head sees AV equipment + own submitted request (excludes other users' media/studio)
  const avHeadVisible = filterRequestsVisibleForRole({
    requests: allReqs,
    role: 'head',
    headUnit: 'av_head',
    currentUserEmail: 'head.av@srinan.ac.th',
    inventory: sampleInventory,
    categories,
  });
  assert.deepEqual(avHeadVisible.map((r) => r.id), ['r-av-other', 'r-avhead-own-media']);

  // Admin sees ALL requests
  const adminVisible = filterRequestsVisibleForRole({
    requests: allReqs,
    role: 'admin',
    headUnit: 'media_head',
    currentUserEmail: 'admin@srinan.ac.th',
    inventory: sampleInventory,
    categories,
  });
  assert.equal(adminVisible.length, 4);

  // Dashboard recent 5 requests: user gets own only, other roles keep all
  const userRecent = getRecentRequestsForRole({
    requests: allReqs,
    role: 'user',
    currentUserEmail: 'teacher1@srinan.ac.th',
    limit: 5,
  });
  assert.deepEqual(userRecent.map((r) => r.id), ['r-media-own']);

  const headRecent = getRecentRequestsForRole({
    requests: allReqs,
    role: 'head',
    currentUserEmail: 'head.av@srinan.ac.th',
    limit: 5,
  });
  assert.equal(headRecent.length, 4);
  assert.equal(headRecent[0].id, 'r-avhead-own-media');
});

test('resolveDocumentSignatoryTitles and resolveRoleSignatory prioritize PDF signatory titles from settings', () => {
  const pdfSettings = {
    staffOfficerName: 'นายสมชาย โสตศิลป์',
    staffOfficerTitle: 'นักวิชาการโสตทัศนศึกษาชำนาญการ',
    mediaHeadName: 'นางสาวณัฐธิดา สื่อดี',
    mediaHeadTitle: 'หัวหน้าศูนย์พัฒนาสื่อ นวัตกรรมและเทคโนโลยีทางการศึกษา',
    avHeadName: 'นายอนุชา ใจเที่ยง',
    avHeadTitle: 'หัวหน้างานโสตทัศนศึกษา โรงเรียนศรีน่าน',
  };

  const approvedAvRequest: EquipmentRequest = {
    id: 'r-pdf-1',
    docNumber: 'ศน.ศส.01-69/099',
    academicYear: '2569',
    type: 'equipment',
    equipmentGroup: 'av_head',
    status: 'returned',
    createdAt: '2026-12-10T09:00',
    createdByEmail: 'teacher1@srinan.ac.th',
    requester: { type: 'teacher', fullName: 'ครูเอ', phone: '081' },
    purpose: 'จัดกิจกรรม',
    location: 'หอประชุม',
    borrowDateTime: '2026-12-11T08:30',
    returnDateTime: '2026-12-11T16:00',
    durationDays: 1,
    items: [
      { equipmentId: 'eq-1', equipmentCode: 'AV-01', equipmentName: 'ไมค์', unit: 'ชุด', quantity: 1, note: '' },
    ],
    acceptedTerms: true,
    staffReview: {
      reviewedBy: 'นายสมชาย โสตศิลป์',
      reviewedByTitle: 'ตำแหน่งเก่าจากผู้ใช้',
      reviewedAt: '2026-12-10T10:00',
      assignedHeadUnit: 'av_head',
      decision: 'forwarded',
      note: '',
    },
    headApproval: {
      approvedBy: 'นายอนุชา ใจเที่ยง',
      approverTitle: 'ตำแหน่งเก่าหัวหน้า',
      approvedAt: '2026-12-10T11:00',
      headUnit: 'av_head',
      decision: 'approved',
      comment: '',
    },
    returnInfo: {
      staffCheckedBy: 'นายสมชาย โสตศิลป์',
      staffCheckedByTitle: 'ตำแหน่งเก่าตรวจคืน',
      staffCheckedAt: '2026-12-11T15:30',
      headAcknowledgedBy: 'นายอนุชา ใจเที่ยง',
      headAcknowledgedTitle: 'ตำแหน่งเก่ารับทราบ',
      headAcknowledgedAt: '2026-12-11T16:00',
    },
  };

  const docTitles = resolveDocumentSignatoryTitles({
    request: approvedAvRequest,
    settings: pdfSettings,
  });
  assert.equal(docTitles.staffTitle, 'นักวิชาการโสตทัศนศึกษาชำนาญการ');
  assert.equal(docTitles.headTitle, 'หัวหน้างานโสตทัศนศึกษา โรงเรียนศรีน่าน');
  assert.equal(docTitles.returnStaffTitle, 'นักวิชาการโสตทัศนศึกษาชำนาญการ');
  assert.equal(docTitles.returnHeadTitle, 'หัวหน้างานโสตทัศนศึกษา โรงเรียนศรีน่าน');

  // resolveRoleSignatory also uses PDF signatory title from settings even if user doc has a different title
  const resolvedStaff = resolveRoleSignatory({
    targetRole: 'staff',
    users: [
      {
        email: 'staff@srinan.ac.th',
        displayName: 'นายสมชาย โสตศิลป์',
        title: 'เจ้าหน้าที่สื่อและโสตฯ',
        role: 'staff',
      },
    ],
    settings: pdfSettings,
    actingUser: {
      email: 'staff@srinan.ac.th',
      name: 'นายสมชาย โสตศิลป์',
      title: 'เจ้าหน้าที่สื่อและโสตฯ',
      actualRole: 'staff',
    },
  });
  assert.equal(resolvedStaff.title, 'นักวิชาการโสตทัศนศึกษาชำนาญการ');
});


