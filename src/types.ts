export type UserRole = 'user' | 'staff' | 'head' | 'admin';

export type HeadUnit = 'media_head' | 'av_head';

export type RequesterType = 'teacher' | 'student';

export type RequestType = 'equipment' | 'studio';

export type RequestStatus =
  | 'pending_staff'
  | 'pending_head'
  | 'borrowed'
  | 'return_pending_staff'
  | 'return_pending_head'
  | 'returned'
  | 'approved'
  | 'rejected';

export type ReturnCondition = 'complete' | 'incomplete';

export type NavTab =
  | 'dashboard'
  | 'form-01'
  | 'form-02'
  | 'requests'
  | 'inventory'
  | 'analytics'
  | 'settings';

export type SignatureSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface UserProfile {
  email: string;
  name: string;
  role: UserRole;
  headUnit?: HeadUnit;
  title: string;
  department: string;
  signatureDataUrl?: string;
  signatureSize?: SignatureSize;
  savedRequesterInfo?: RequesterInfo;
}

export interface AuthorizedAccount {
  id: string;
  email: string;
  name: string;
  title: string;
  role: UserRole;
  headUnit?: HeadUnit;
  department: string;
}

export interface EquipmentCategoryConfig {
  id: string;
  name: string;
  headUnit: HeadUnit;
}

export interface QuickPresetSlot {
  id: string;
  label: string;
  category?: string;
  keyword?: string;
  equipmentId?: string;
  quantity: number;
}

export interface QuickPreset {
  id: string;
  name: string;
  description?: string;
  equipmentGroup: HeadUnit;
  enabled: boolean;
  slots: QuickPresetSlot[];
}

export interface EquipmentItem {
  id: string;
  code: string;
  name: string;
  category: string;
  totalQty: number;
  availableQty: number;
  unit: string;
  status: 'active' | 'maintenance';
  isHidden?: boolean;
}

export interface StudioRoom {
  id: string;
  code: string;
  name: string;
  location?: string;
  capacity: number;
  description?: string;
  status: 'active' | 'maintenance';
  isHidden?: boolean;
}

export interface RequestedEquipmentLine {
  equipmentId: string;
  equipmentCode: string;
  equipmentName: string;
  unit: string;
  quantity: number;
  note: string;
}

export interface RequesterInfo {
  type: RequesterType;
  fullName: string;
  phone: string;
  // Teacher fields
  position?: string;
  department?: string;
  // Student fields
  grade?: string;
  studentNumber?: string;
  studentId?: string;
  advisorName?: string;
  subject?: string;
}

export interface TimeSlot {
  startDateTime: string; // YYYY-MM-DDTHH:mm
  endDateTime: string; // YYYY-MM-DDTHH:mm
}

export interface StaffReviewInfo {
  reviewedBy: string;
  reviewedByEmail?: string;
  reviewedByTitle?: string;
  reviewedAt: string;
  decision: 'forwarded' | 'rejected';
  assignedHeadUnit?: HeadUnit;
  note: string;
  signatureDataUrl?: string;
  signatureSize?: SignatureSize;
}

export interface HeadApprovalInfo {
  approvedBy: string;
  approvedByEmail?: string;
  approverTitle: string;
  headUnit: HeadUnit;
  approvedAt: string;
  decision: 'approved' | 'rejected';
  comment: string;
  signatureDataUrl?: string;
  signatureSize?: SignatureSize;
}

export interface ReturnWorkflowInfo {
  initiatedAt?: string;
  staffCheckedBy?: string;
  staffCheckedByEmail?: string;
  staffCheckedByTitle?: string;
  staffCheckedAt?: string;
  condition?: ReturnCondition;
  staffNote?: string;
  staffSignatureDataUrl?: string;
  staffSignatureSize?: SignatureSize;
  headAcknowledgedBy?: string;
  headAcknowledgedByEmail?: string;
  headAcknowledgedTitle?: string;
  headAcknowledgedAt?: string;
  headSignatureDataUrl?: string;
  headSignatureSize?: SignatureSize;
}

export interface BaseRequest {
  id: string;
  docNumber: string;
  academicYear: string; // e.g. '2569', '2568'
  type: RequestType;
  status: RequestStatus;
  createdAt: string;
  createdByEmail: string;
  requester: RequesterInfo;
  requesterSignatureUrl?: string;
  requesterSignatureSize?: SignatureSize;
  staffReview?: StaffReviewInfo;
  headApproval?: HeadApprovalInfo;
}

export interface EquipmentRequest extends BaseRequest {
  type: 'equipment';
  equipmentGroup?: HeadUnit;
  purpose: string;
  location: string;
  borrowDateTime: string; // ISO local datetime string YYYY-MM-DDTHH:mm
  returnDateTime: string; // ISO local datetime string YYYY-MM-DDTHH:mm
  durationDays: number;
  items: RequestedEquipmentLine[];
  acceptedTerms: boolean;
  returnInfo?: ReturnWorkflowInfo;
}

export interface StudioRequest extends BaseRequest {
  type: 'studio';
  studioId?: string;
  studioName?: string;
  activityName: string;
  attendeeCount: number;
  subject?: string;
  startDateTime: string; // YYYY-MM-DDTHH:mm (primary/first slot)
  endDateTime: string; // YYYY-MM-DDTHH:mm (primary/first slot)
  timeSlots?: TimeSlot[]; // supports multiple days / time ranges
  coordinatorName: string;
  coordinatorPhone: string;
}

export type ServiceRequest = EquipmentRequest | StudioRequest;

export interface PublicBrandingSettings {
  schoolName: string;
  centerName: string;
  logoDataUrl?: string;
  landingHeroImageUrl?: string;
  activeAcademicYear: string;
  workingHoursStart: string;
  workingHoursEnd: string;
}

export interface SystemSettings {
  schoolName: string;
  centerName: string;
  logoDataUrl?: string;
  landingHeroImageUrl?: string;
  activeAcademicYear: string;
  academicYears: string[];
  equipmentCategories?: EquipmentCategoryConfig[];
  quickPresets?: QuickPreset[];
  workingHoursStart: string; // HH:mm e.g. '08:00'
  workingHoursEnd: string; // HH:mm e.g. '16:30'
  afterHoursWarningText: string;
  equipmentTermsText: string;
  studioNoticeText: string;
  staffOfficerName: string;
  staffOfficerTitle: string;
  mediaHeadName: string;
  mediaHeadTitle: string;
  avHeadName: string;
  avHeadTitle: string;
}
