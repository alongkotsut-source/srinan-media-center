import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FolderCog,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  EquipmentCategoryConfig,
  EquipmentItem,
  HeadUnit,
  QuickPreset,
  SystemSettings,
  UserRole,
} from '../types';
import {
  PUBLIC_SETTINGS_RULE_SNIPPET,
  type FirestoreUserProfile,
} from '../services/firestoreService';
import {
  EQUIPMENT_GROUP_LABELS,
  filterPrivilegedUsers,
  getEquipmentGroupLabel,
  getHeadUnitLabel,
  getRoleLabel,
  isPrivilegedRole,
  isSafeImageUrl,
  normalizeEmailKey,
  resolveEquipmentCategories,
  resolveQuickPresets,
  syncSignatoriesFromUsers,
  validateAcademicYear,
  validateSchoolEmail,
} from '../utils/workflow';
import { QuickPresetsManager } from './QuickPresetsManager';
import { SchoolCrest } from './SchoolCrest';
import defaultHeroStudioImage from '../assets/images/hero_media_studio_1797521108304.jpg';

interface SettingsViewProps {
  settings: SystemSettings;
  role?: UserRole;
  headUnit?: HeadUnit;
  inventory?: EquipmentItem[];
  currentUserEmail: string;
  usersList: FirestoreUserProfile[];
  usersLoadError?: string;
  publicSyncWarning?: string;
  quickPresetsRuleWarning?: boolean;
  checkingPublicAccess?: boolean;
  onRecheckPublicAccess?: () => void;
  onSaveSettings: (next: SystemSettings) => boolean | void | Promise<boolean | void>;
  onSaveQuickPresets?: (nextPresets: QuickPreset[]) => Promise<boolean>;
  onRenameEquipmentCategory?: (oldName: string, newName: string) => void | Promise<void>;
  onUpsertUserRole: (params: {
    email: string;
    displayName: string;
    title?: string;
    department?: string;
    role: UserRole;
    headDepartment?: HeadUnit;
  }) => boolean | void | Promise<boolean | void>;
  onDeleteUserRole: (email: string) => boolean | void | Promise<boolean | void>;
}

/**
 * Compresses an uploaded image file via HTMLCanvasElement into a compact JPEG data URL
 * so it fits well inside Firestore's 1 MiB document size budget.
 */
function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('ไม่สามารถประมวลผลไฟล์รูปภาพนี้ได้'));
      img.onload = () => {
        const MAX_WIDTH = 1280;
        const MAX_HEIGHT = 760;
        let { width, height } = img;
        const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('เบราว์เซอร์ไม่รองรับการบีบอัดรูปภาพ'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 480_000 && quality > 0.45) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 650_000) {
          reject(new Error('ขนาดไฟล์หลังบีบอัดยังใหญ่เกินไป กรุณาเลือกภาพที่ขนาดเล็กลงหรือใช้ลิงก์ URL'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses an uploaded school logo (PNG/JPG/WebP) into a compact 320x320 transparent PNG
 * or JPEG data URL so it always fits well under Firestore's 1 MiB document size budget.
 */
function compressLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์โลโก้ได้'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('ไฟล์โลโก้ไม่ถูกต้อง'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('ไม่สามารถประมวลผลไฟล์โลโก้นี้ได้'));
      img.onload = () => {
        const MAX_DIM = 320;
        const naturalW = img.width || MAX_DIM;
        const naturalH = img.height || MAX_DIM;
        const scale = Math.min(1, MAX_DIM / naturalW, MAX_DIM / naturalH);
        const width = Math.max(1, Math.round(naturalW * scale));
        const height = Math.max(1, Math.round(naturalH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('เบราว์เซอร์ไม่รองรับการประมวลผลโลโก้'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Preserve transparent backgrounds for PNG/WebP/SVG; fall back to WebP/JPEG if large
        const preferPng =
          file.type === 'image/png' ||
          file.type === 'image/webp' ||
          file.type === 'image/svg+xml';
        let dataUrl = preferPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.88);

        if (dataUrl.length > 220_000) {
          dataUrl = canvas.toDataURL('image/webp', 0.85);
        }
        if (dataUrl.length > 260_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > 300_000) {
          reject(new Error('ไฟล์โลโก้หลังบีบอัดยังใหญ่เกินไป กรุณาเลือกไฟล์ที่มีขนาดเล็กลง'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsView({
  settings,
  role = 'admin',
  headUnit = 'media_head',
  inventory = [],
  currentUserEmail,
  usersList,
  usersLoadError = '',
  publicSyncWarning = '',
  quickPresetsRuleWarning = false,
  checkingPublicAccess = false,
  onRecheckPublicAccess,
  onSaveSettings,
  onSaveQuickPresets,
  onRenameEquipmentCategory,
  onUpsertUserRole,
  onDeleteUserRole,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<SystemSettings>(settings);
  const [newYearInput, setNewYearInput] = useState('');
  const [yearError, setYearError] = useState('');

  // Equipment category management state
  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<HeadUnit>('media_head');
  const [catError, setCatError] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingCatGroup, setEditingCatGroup] = useState<HeadUnit>('media_head');

  // Inline user profile edit state (displayName + title)
  const [editingUserEmail, setEditingUserEmail] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserTitle, setEditUserTitle] = useState('');

  // Logo upload & URL state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoUrlInput, setLogoUrlInput] = useState(() =>
    settings.logoDataUrl && !settings.logoDataUrl.startsWith('data:')
      ? settings.logoDataUrl
      : ''
  );
  const [logoError, setLogoError] = useState('');
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [copiedPublicRule, setCopiedPublicRule] = useState(false);

  // Landing Hero Image state (Upload + URL)
  const heroFileInputRef = useRef<HTMLInputElement | null>(null);
  const [heroUrlInput, setHeroUrlInput] = useState(() =>
    settings.landingHeroImageUrl && !settings.landingHeroImageUrl.startsWith('data:')
      ? settings.landingHeroImageUrl
      : ''
  );
  const [heroImageError, setHeroImageError] = useState('');
  const [isProcessingHero, setIsProcessingHero] = useState(false);
  const [heroPreviewFailed, setHeroPreviewFailed] = useState(false);

  useEffect(() => {
    setDraft(settings);
    if (settings.logoDataUrl && !settings.logoDataUrl.startsWith('data:')) {
      setLogoUrlInput(settings.logoDataUrl);
    } else if (!settings.logoDataUrl) {
      setLogoUrlInput('');
    }
    if (settings.landingHeroImageUrl && !settings.landingHeroImageUrl.startsWith('data:')) {
      setHeroUrlInput(settings.landingHeroImageUrl);
    } else if (!settings.landingHeroImageUrl) {
      setHeroUrlInput('');
    }
    setHeroPreviewFailed(false);
  }, [settings]);

  // New authorized account state
  const [accName, setAccName] = useState('');
  const [accTitle, setAccTitle] = useState('');
  const [accEmail, setAccEmail] = useState('');
  const [accRole, setAccRole] = useState<UserRole>('staff');
  const [accHeadUnit, setAccHeadUnit] = useState<HeadUnit>('media_head');
  const [accError, setAccError] = useState('');
  const [syncingAccountEmail, setSyncingAccountEmail] = useState('');
  const [pendingRevokeUser, setPendingRevokeUser] = useState<FirestoreUserProfile | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [addingYear, setAddingYear] = useState(false);

  const [savedNotice, setSavedNotice] = useState(false);

  const normalizedCurrentAdminEmail = currentUserEmail.trim().toLowerCase();
  const privilegedUsers = useMemo(() => filterPrivilegedUsers(usersList), [usersList]);

  const flashSaved = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  // --- Academic Year handlers ---
  const handleAddAcademicYear = async () => {
    if (addingYear) return;
    const cleaned = newYearInput.trim();
    if (!validateAcademicYear(cleaned)) {
      setYearError('กรุณากรอกปีการศึกษาเป็นตัวเลข พ.ศ. 4 หลัก (เช่น 2570)');
      return;
    }
    if (draft.academicYears.includes(cleaned)) {
      setYearError(`มีปีการศึกษา ${cleaned} อยู่ในระบบแล้ว`);
      return;
    }
    const nextYears = [...draft.academicYears, cleaned].sort((a, b) => b.localeCompare(a));
    const updated: SystemSettings = { ...draft, academicYears: nextYears };
    setDraft(updated);
    setYearError('');
    setAddingYear(true);
    try {
      const ok = await onSaveSettings(updated);
      if (ok !== false) {
        setNewYearInput('');
        flashSaved();
      } else {
        setDraft(settings);
      }
    } finally {
      setAddingYear(false);
    }
  };

  const handleSetActiveYear = async (year: string) => {
    const updated: SystemSettings = { ...draft, activeAcademicYear: year };
    setDraft(updated);
    const ok = await onSaveSettings(updated);
    if (ok !== false) {
      flashSaved();
    } else {
      setDraft(settings);
    }
  };

  const handleRemoveAcademicYear = async (year: string) => {
    if (year === draft.activeAcademicYear || draft.academicYears.length <= 1) return;
    const nextYears = draft.academicYears.filter((y) => y !== year);
    const updated: SystemSettings = { ...draft, academicYears: nextYears };
    setDraft(updated);
    const ok = await onSaveSettings(updated);
    if (ok === false) {
      setDraft(settings);
    }
  };

  // --- Logo upload & URL handlers ---
  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) {
      setLogoError('กรุณาเลือกไฟล์รูปภาพ PNG, JPG, WebP หรือ SVG เท่านั้น');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError('ขนาดไฟล์โลโก้ต้นฉบับต้องไม่เกิน 5 MB');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsProcessingLogo(true);
    setLogoError('');
    try {
      const compressedDataUrl = await compressLogoFileToDataUrl(file);
      const updated: SystemSettings = { ...draft, logoDataUrl: compressedDataUrl };
      setDraft(updated);
      setLogoUrlInput('');
      const ok = await onSaveSettings(updated);
      if (ok !== false) {
        flashSaved();
      } else {
        setDraft(settings);
      }
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'ไม่สามารถประมวลผลไฟล์โลโก้ได้');
    } finally {
      setIsProcessingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyLogoUrl = async () => {
    const cleaned = logoUrlInput.trim();
    if (!cleaned) {
      setLogoError('กรุณาวางลิงก์ URL รูปภาพโลโก้ที่ขึ้นต้นด้วย https://');
      return;
    }
    if (!isSafeImageUrl(cleaned) || cleaned.startsWith('data:')) {
      setLogoError('ลิงก์โลโก้ไม่ถูกต้อง กรุณาใช้ลิงก์ URL ที่ขึ้นต้นด้วย https:// เท่านั้น');
      return;
    }
    setLogoError('');
    const updated: SystemSettings = { ...draft, logoDataUrl: cleaned };
    setDraft(updated);
    const ok = await onSaveSettings(updated);
    if (ok !== false) {
      flashSaved();
    } else {
      setDraft(settings);
    }
  };

  const handleResetLogo = async () => {
    const updated: SystemSettings = { ...draft, logoDataUrl: '' };
    setDraft(updated);
    setLogoUrlInput('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setLogoError('');
    const ok = await onSaveSettings(updated);
    if (ok !== false) {
      flashSaved();
    } else {
      setDraft(settings);
    }
  };

  // --- Landing Hero Image handlers (Upload + HTTPS URL) ---
  const handleHeroFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setHeroImageError('กรุณาเลือกไฟล์รูปภาพ PNG, JPG หรือ WebP เท่านั้น');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setHeroImageError('ขนาดไฟล์ต้นฉบับต้องไม่เกิน 10 MB');
      return;
    }
    setIsProcessingHero(true);
    setHeroImageError('');
    try {
      const compressedDataUrl = await compressImageFileToDataUrl(file);
      const updated: SystemSettings = { ...draft, landingHeroImageUrl: compressedDataUrl };
      setDraft(updated);
      setHeroUrlInput('');
      setHeroPreviewFailed(false);
      const ok = await onSaveSettings(updated);
      if (ok !== false) {
        flashSaved();
      } else {
        setDraft(settings);
      }
    } catch (err) {
      setHeroImageError(err instanceof Error ? err.message : 'ไม่สามารถประมวลผลรูปภาพได้');
    } finally {
      setIsProcessingHero(false);
      if (heroFileInputRef.current) heroFileInputRef.current.value = '';
    }
  };

  const handleApplyHeroUrl = async () => {
    const cleaned = heroUrlInput.trim();
    if (!cleaned) {
      setHeroImageError('กรุณาวางลิงก์ URL รูปภาพที่ขึ้นต้นด้วย https://');
      return;
    }
    if (!isSafeImageUrl(cleaned) || cleaned.startsWith('data:')) {
      setHeroImageError('ลิงก์รูปภาพไม่ถูกต้อง กรุณาใช้ลิงก์ URL ที่ขึ้นต้นด้วย https:// เท่านั้น');
      return;
    }
    setHeroImageError('');
    setHeroPreviewFailed(false);
    const updated: SystemSettings = { ...draft, landingHeroImageUrl: cleaned };
    setDraft(updated);
    const ok = await onSaveSettings(updated);
    if (ok !== false) {
      flashSaved();
    } else {
      setDraft(settings);
    }
  };

  const handleResetHeroImage = async () => {
    const updated: SystemSettings = { ...draft, landingHeroImageUrl: '' };
    setDraft(updated);
    setHeroUrlInput('');
    setHeroImageError('');
    setHeroPreviewFailed(false);
    if (heroFileInputRef.current) heroFileInputRef.current.value = '';
    const ok = await onSaveSettings(updated);
    if (ok !== false) {
      flashSaved();
    } else {
      setDraft(settings);
    }
  };

  // --- Direct `doc(db, 'users', emailKey)` Permission Handlers ---
  const handleAddAccount = async () => {
    const emailKey = normalizeEmailKey(accEmail);
    if (!accName.trim()) {
      setAccError('กรุณากรอกชื่อ-นามสกุล');
      return;
    }
    if (!validateSchoolEmail(emailKey)) {
      setAccError('กรุณากรอกอีเมลสถาบันที่ลงท้ายด้วย @srinan.ac.th เท่านั้น');
      return;
    }
    if (!isPrivilegedRole(accRole)) {
      setAccError('กรุณาเลือกสิทธิ์ตำแหน่งในระบบ (เจ้าหน้าที่, หัวหน้างาน หรือผู้ดูแลระบบ)');
      return;
    }
    if (privilegedUsers.some((u) => normalizeEmailKey(u.email) === emailKey)) {
      setAccError(
        `อีเมล ${emailKey} มีสิทธิ์ตำแหน่งอยู่ในระบบแล้ว (1 บัญชีมีได้เพียง 1 สิทธิ์ กรุณาแก้ไขสิทธิ์จากแถวเดิมในตารางด้านล่าง)`
      );
      return;
    }
    if (emailKey === normalizedCurrentAdminEmail && accRole !== 'admin') {
      setAccError('ไม่สามารถลดสิทธิ์ผู้ดูแลระบบของบัญชีที่คุณกำลังใช้งานอยู่ได้');
      return;
    }

    setAccError('');
    setSyncingAccountEmail(emailKey);
    try {
      const ok = await onUpsertUserRole({
        email: emailKey,
        displayName: accName.trim(),
        title: accTitle.trim() || getRoleLabel(accRole),
        department: 'ศูนย์พัฒนาสื่อ นวัตกรรมฯ',
        role: accRole,
        headDepartment: accRole === 'head' ? accHeadUnit : undefined,
      });
      if (ok !== false) {
        setAccName('');
        setAccTitle('');
        setAccEmail('');
        flashSaved();
      }
    } finally {
      setSyncingAccountEmail('');
    }
  };

  const handleUpdateAccountRole = async (
    targetUser: FirestoreUserProfile,
    nextRole: UserRole,
    nextHeadDepartment?: HeadUnit
  ) => {
    const emailKey = normalizeEmailKey(targetUser.email);
    if (!isPrivilegedRole(nextRole)) {
      setAccError('สามารถกำหนดสิทธิ์ได้เฉพาะเจ้าหน้าที่ หัวหน้างาน หรือผู้ดูแลระบบเท่านั้น');
      return;
    }
    if (emailKey === normalizedCurrentAdminEmail && nextRole !== 'admin') {
      setAccError('ไม่สามารถลดสิทธิ์ผู้ดูแลระบบของบัญชีที่คุณกำลังใช้งานอยู่ได้');
      return;
    }

    setAccError('');
    setSyncingAccountEmail(emailKey);
    try {
      const ok = await onUpsertUserRole({
        email: emailKey,
        displayName: targetUser.displayName,
        title: targetUser.title || getRoleLabel(nextRole),
        department: targetUser.department || 'ศูนย์พัฒนาสื่อ นวัตกรรมฯ',
        role: nextRole,
        headDepartment:
          nextRole === 'head'
            ? nextHeadDepartment || targetUser.headDepartment || 'media_head'
            : undefined,
      });
      if (ok !== false) {
        flashSaved();
      }
    } finally {
      setSyncingAccountEmail('');
    }
  };

  const handleRemoveAccount = async (targetUser: FirestoreUserProfile) => {
    const emailKey = normalizeEmailKey(targetUser.email);
    if (emailKey === normalizedCurrentAdminEmail) {
      setAccError('ไม่สามารถถอดสิทธิ์ผู้ดูแลระบบของบัญชีที่คุณกำลังใช้งานอยู่ได้');
      return;
    }

    setAccError('');
    setSyncingAccountEmail(emailKey);
    try {
      const ok = await onDeleteUserRole(emailKey);
      if (ok !== false) {
        flashSaved();
      }
    } finally {
      setSyncingAccountEmail('');
    }
  };

  const handleConfirmRevokeAccount = async () => {
    if (!pendingRevokeUser) return;
    const target = pendingRevokeUser;
    setPendingRevokeUser(null);
    await handleRemoveAccount(target);
  };

  const handleStartEditUser = (userDoc: FirestoreUserProfile) => {
    const emailKey = normalizeEmailKey(userDoc.email);
    setEditingUserEmail(emailKey);
    setEditUserName(userDoc.displayName || '');
    setEditUserTitle(userDoc.title || getRoleLabel(userDoc.role));
    setAccError('');
  };

  const handleSaveEditUser = async (userDoc: FirestoreUserProfile) => {
    const emailKey = normalizeEmailKey(userDoc.email);
    if (!editUserName.trim()) {
      setAccError('กรุณากรอกชื่อ-นามสกุลผู้ใช้งาน');
      return;
    }
    setAccError('');
    setSyncingAccountEmail(emailKey);
    try {
      const ok = await onUpsertUserRole({
        email: emailKey,
        displayName: editUserName.trim(),
        title: editUserTitle.trim() || getRoleLabel(userDoc.role),
        department: userDoc.department || 'ศูนย์พัฒนาสื่อ นวัตกรรมฯ',
        role: userDoc.role,
        headDepartment: userDoc.role === 'head' ? userDoc.headDepartment || 'media_head' : undefined,
      });
      if (ok !== false) {
        setEditingUserEmail(null);
        flashSaved();
      }
    } finally {
      setSyncingAccountEmail('');
    }
  };

  // --- Equipment Categories CRUD handlers ---
  const categories = resolveEquipmentCategories(draft);

  const handleAddCategory = async () => {
    if (savingCategory) return;
    const cleanName = newCatName.trim();
    if (!cleanName) {
      setCatError('กรุณากรอกชื่อหมวดหมู่อุปกรณ์');
      return;
    }
    if (categories.some((c) => c.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      setCatError(`มีหมวดหมู่ "${cleanName}" อยู่ในระบบแล้ว`);
      return;
    }
    const nextCategories: EquipmentCategoryConfig[] = [
      ...categories,
      {
        id: `cat-${Date.now()}`,
        name: cleanName,
        headUnit: newCatGroup,
      },
    ];
    const updated: SystemSettings = { ...draft, equipmentCategories: nextCategories };
    setDraft(updated);
    setCatError('');
    setSavingCategory(true);
    try {
      const ok = await onSaveSettings(updated);
      if (ok !== false) {
        setNewCatName('');
        flashSaved();
      } else {
        setDraft(settings);
      }
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSaveEditCategory = async (targetCat: EquipmentCategoryConfig) => {
    if (savingCategory) return;
    const cleanName = editingCatName.trim();
    if (!cleanName) {
      setCatError('กรุณากรอกชื่อหมวดหมู่อุปกรณ์');
      return;
    }
    if (
      categories.some(
        (c) => c.id !== targetCat.id && c.name.trim().toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      setCatError(`มีหมวดหมู่ "${cleanName}" อยู่ในระบบแล้ว`);
      return;
    }
    const nextCategories = categories.map((c) =>
      c.id === targetCat.id ? { ...c, name: cleanName, headUnit: editingCatGroup } : c
    );
    const updated: SystemSettings = { ...draft, equipmentCategories: nextCategories };
    setDraft(updated);
    setCatError('');
    setSavingCategory(true);
    try {
      const ok = await onSaveSettings(updated);
      if (ok !== false) {
        if (targetCat.name !== cleanName && onRenameEquipmentCategory) {
          await onRenameEquipmentCategory(targetCat.name, cleanName);
        }
        setEditingCatId(null);
        flashSaved();
      } else {
        setDraft(settings);
      }
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    if (savingCategory || categories.length <= 1) return;
    const nextCategories = categories.filter((c) => c.id !== catId);
    const updated: SystemSettings = { ...draft, equipmentCategories: nextCategories };
    setDraft(updated);
    setCatError('');
    setSavingCategory(true);
    try {
      const ok = await onSaveSettings(updated);
      if (ok !== false) {
        if (editingCatId === catId) setEditingCatId(null);
        flashSaved();
      } else {
        setDraft(settings);
      }
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSyncSignatoriesNow = async () => {
    const synced = syncSignatoriesFromUsers(usersList, draft);
    setDraft(synced);
    setSavingSettings(true);
    try {
      const ok = await onSaveSettings(synced);
      if (ok !== false) {
        flashSaved();
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      const ok = await onSaveSettings(draft);
      if (ok !== false) {
        flashSaved();
      } else {
        setDraft(settings);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const resolvedPresets = resolveQuickPresets(draft);

  const handleSavePresetsInternal = async (nextPresets: QuickPreset[]): Promise<boolean> => {
    if (onSaveQuickPresets) {
      const ok = await onSaveQuickPresets(nextPresets);
      if (ok) {
        setDraft((prev) => ({ ...prev, quickPresets: nextPresets }));
        flashSaved();
      }
      return ok;
    }
    const nextSettings: SystemSettings = { ...draft, quickPresets: nextPresets };
    const ok = await Promise.resolve(onSaveSettings(nextSettings));
    if (ok !== false) {
      setDraft(nextSettings);
      flashSaved();
      return true;
    }
    return false;
  };

  // Focused view for Head role: manage Quick Presets without accessing admin-only system settings
  if (role === 'head') {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <div className="text-xs font-semibold text-[#1D63B8]">
            {getHeadUnitLabel(headUnit)} · ตั้งค่าชุดอุปกรณ์สำหรับแบบฟอร์มยืม (ศน.ศส.01)
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F294A] mt-0.5">
            จัดการชุดอุปกรณ์ยอดนิยม (Quick Presets)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            เพิ่ม แก้ไข ลบ หรือเปิด-ปิดชุดอุปกรณ์ยอดนิยม เพื่อให้ครูและนักเรียนกดคลิกเดียวเลือกอุปกรณ์ที่ว่างอัตโนมัติได้รวดเร็ว
          </p>
        </div>

        {savedNotice && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>บันทึกชุดอุปกรณ์ยอดนิยมเรียบร้อยแล้ว</span>
          </div>
        )}

        <QuickPresetsManager
          presets={resolvedPresets}
          inventory={inventory}
          configuredCategories={categories}
          defaultGroupFilter={headUnit}
          ruleWarning={quickPresetsRuleWarning}
          onSavePresets={handleSavePresetsInternal}
        />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <div className="text-xs font-semibold text-[#1D63B8]">
          ผู้ดูแลระบบ · จัดการโครงสร้างข้อมูล สิทธิ์ผู้ใช้ และเอกสาร
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0F294A] mt-0.5">
          ตั้งค่าระบบ ปีการศึกษา โลโก้ และสิทธิ์การเข้าใช้งาน
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          กำหนดปีการศึกษา อัปโหลดโลโก้เว็บไซต์ จัดการอีเมลสิทธิ์เจ้าหน้าที่/ผู้ใช้งาน หมวดหมู่และชุดอุปกรณ์ยอดนิยม เวลาทำการ และข้อความบนเอกสารราชการ
        </p>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>บันทึกการตั้งค่าระบบเรียบร้อยแล้ว</span>
        </div>
      )}

      {/* Section 1: Academic Year Management */}
      <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-[#F0F5FC] border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-4 h-4 text-[#1D63B8] shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              1. จัดการปีการศึกษา (แยกเก็บและแสดงผลข้อมูลรายปี)
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#1D63B8] tabular-nums whitespace-nowrap">
            ปีปัจจุบัน: {draft.activeAcademicYear}
          </span>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 max-w-xs">
              <label
                htmlFor="new-academic-year"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                เพิ่มปีการศึกษาใหม่ (พ.ศ.)
              </label>
              <input
                id="new-academic-year"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={newYearInput}
                onChange={(e) => {
                  setNewYearInput(e.target.value);
                  if (yearError) setYearError('');
                }}
                placeholder="เช่น 2570"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
              />
            </div>
            <button
              type="button"
              onClick={handleAddAcademicYear}
              disabled={addingYear}
              className="px-4 py-2 text-sm font-medium bg-[#1D63B8] hover:bg-[#164E94] disabled:opacity-70 text-white rounded-lg hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer disabled:cursor-not-allowed"
            >
              {addingYear ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{addingYear ? 'กำลังเพิ่ม...' : 'เพิ่มปีการศึกษา'}</span>
            </button>
          </div>

          {yearError && (
            <p role="alert" className="text-xs text-red-600 font-medium">
              {yearError}
            </p>
          )}

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            {draft.academicYears.map((year) => {
              const isCurrent = year === draft.activeAcademicYear;
              return (
                <div
                  key={year}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-display font-semibold text-[#0F294A] tabular-nums">
                      ปีการศึกษา {year}
                    </span>
                    {isCurrent && (
                      <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" />
                        <span>ปีการศึกษาปัจจุบัน (ใช้สร้างคำร้องใหม่)</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => handleSetActiveYear(year)}
                        className="px-3 py-1.5 text-xs font-medium text-[#0F294A] bg-slate-100 hover:bg-sky-50 hover:text-[#1D63B8] rounded-md transition-colors cursor-pointer"
                      >
                        ตั้งเป็นปีปัจจุบัน
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveAcademicYear(year)}
                      disabled={isCurrent || draft.academicYears.length <= 1}
                      aria-label={`ลบปีการศึกษา ${year}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 2: Website Logo & Landing Hero Image */}
      <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-white border-b border-slate-100 flex items-center gap-2.5">
          <ImagePlus className="w-4 h-4 text-[#1D63B8] shrink-0" />
          <h2 className="font-display text-base font-semibold text-[#0F294A]">
            2. โลโก้เว็บไซต์และรูปภาพหน้าแรก (Landing Page)
          </h2>
        </div>

        <div className="p-6 space-y-6">
          {publicSyncWarning && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    หน้าแรกก่อนเข้าสู่ระบบอาจยังไม่แสดงโลโก้/รูปภาพล่าสุดสำหรับผู้ใช้คนอื่น
                  </div>
                  <div className="text-amber-900">{publicSyncWarning}</div>
                </div>
              </div>

              <pre className="bg-white/90 border border-amber-200 rounded-lg p-2.5 font-mono text-[11px] text-slate-800 overflow-x-auto select-all">
                {PUBLIC_SETTINGS_RULE_SNIPPET}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(PUBLIC_SETTINGS_RULE_SNIPPET)
                      .then(() => {
                        setCopiedPublicRule(true);
                        setTimeout(() => setCopiedPublicRule(false), 2500);
                      })
                      .catch(() => {});
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedPublicRule ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>คัดลอกกฎแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>คัดลอกกฎ Firestore</span>
                    </>
                  )}
                </button>
                {onRecheckPublicAccess && (
                  <button
                    type="button"
                    disabled={checkingPublicAccess}
                    onClick={onRecheckPublicAccess}
                    className="px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${checkingPublicAccess ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {checkingPublicAccess ? 'กำลังตรวจสอบ...' : 'ตรวจสอบสิทธิ์อีกครั้ง'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2A. School Logo */}
          <div className="flex flex-col sm:flex-row sm:items-start gap-6">
            <div className="flex items-center gap-4 shrink-0">
              <div className="p-2 rounded-xl border border-slate-200 bg-slate-50">
                <SchoolCrest className="w-16 h-16" logoUrl={draft.logoDataUrl} />
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div className="font-semibold text-[#0F294A]">โลโก้เว็บไซต์และหัวเอกสาร</div>
                <div>แสดงบนแถบเมนู หน้าแรก และเอกสาร PDF</div>
              </div>
            </div>

            <div className="flex-1 space-y-3">
              <input
                ref={fileInputRef}
                id="logo-upload-input"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoFileChange}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isProcessingLogo}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-medium bg-[#1D63B8] hover:bg-[#164E94] disabled:opacity-60 text-white rounded-lg hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isProcessingLogo ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ImagePlus className="w-4 h-4" />
                  )}
                  <span>{isProcessingLogo ? 'กำลังประมวลผลโลโก้...' : 'อัปโหลดไฟล์โลโก้ใหม่'}</span>
                </button>
                {draft.logoDataUrl && (
                  <button
                    type="button"
                    onClick={handleResetLogo}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                  >
                    กลับไปใช้ตราสัญลักษณ์เริ่มต้น
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="logo-url-input"
                    type="url"
                    value={logoUrlInput}
                    onChange={(e) => setLogoUrlInput(e.target.value)}
                    placeholder="หรือวางลิงก์โลโก้ https://..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyLogoUrl}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 whitespace-nowrap cursor-pointer"
                >
                  ใช้ลิงก์โลโก้
                </button>
              </div>

              <p className="text-xs text-slate-500">
                รองรับไฟล์ PNG (โปร่งใส), JPG, WebP หรือ SVG (บีบอัดขนาดอัตโนมัติ) หรือวางลิงก์ https://
              </p>
              {logoError && (
                <p role="alert" className="text-xs text-red-600 font-medium">
                  {logoError}
                </p>
              )}
            </div>
          </div>

          {/* 2B. Landing Page Hero Image (Upload + URL) */}
          <div className="pt-6 border-t border-slate-100 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[#0F294A] flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#1D63B8]" />
                  <span>รูปภาพหลักที่แสดงบนหน้าแรก (Landing Page)</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  อัปโหลดไฟล์ภาพจากเครื่อง (บีบอัดขนาดอัตโนมัติ) หรือวางลิงก์ URL รูปภาพ (https://)
                </p>
              </div>
              {draft.landingHeroImageUrl && (
                <button
                  type="button"
                  onClick={handleResetHeroImage}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ใช้รูปภาพเริ่มต้น</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Live 16:9 Hero Preview */}
              <div className="lg:col-span-5">
                <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden border border-slate-200 bg-[#131540]">
                  {!heroPreviewFailed ? (
                    <img
                      src={
                        draft.landingHeroImageUrl && isSafeImageUrl(draft.landingHeroImageUrl)
                          ? draft.landingHeroImageUrl
                          : defaultHeroStudioImage
                      }
                      alt="ตัวอย่างรูปภาพหน้าแรก"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroPreviewFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-white/70 text-xs gap-1.5 p-4 text-center">
                      <AlertTriangle className="w-5 h-5 text-amber-300" />
                      <span>ไม่สามารถโหลดรูปภาพจากลิงก์นี้ได้</span>
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#131540]/85 via-transparent to-transparent"
                  />
                  <div className="absolute bottom-2.5 left-3 right-3 text-[11px] text-white/90 font-medium truncate">
                    {draft.landingHeroImageUrl
                      ? draft.landingHeroImageUrl.startsWith('data:')
                        ? 'รูปภาพที่อัปโหลดจากเครื่อง'
                        : 'รูปภาพจากลิงก์ URL ที่กำหนดเอง'
                      : 'รูปภาพห้องสตูดิโอเริ่มต้นของระบบ'}
                  </div>
                </div>
              </div>

              {/* Upload & URL Controls */}
              <div className="lg:col-span-7 space-y-4">
                <div className="space-y-2">
                  <input
                    ref={heroFileInputRef}
                    id="landing-hero-upload-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleHeroFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isProcessingHero}
                    onClick={() => heroFileInputRef.current?.click()}
                    className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-60 text-white rounded-xl hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {isProcessingHero ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImagePlus className="w-4 h-4" />
                    )}
                    <span>
                      {isProcessingHero
                        ? 'กำลังปรับขนาดและบันทึกภาพ...'
                        : 'อัปโหลดรูปภาพหน้าแรกจากเครื่อง'}
                    </span>
                  </button>
                  <p className="text-[11px] text-slate-500">
                    รองรับไฟล์ PNG, JPG, WebP (แนะนำภาพแนวนอน 16:9 ระบบย่อและบีบอัดให้อัตโนมัติ)
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="landing-hero-url-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    หรือวางลิงก์ URL รูปภาพภายนอก (https://)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="landing-hero-url-input"
                        type="url"
                        value={heroUrlInput}
                        onChange={(e) => {
                          setHeroUrlInput(e.target.value);
                          if (heroImageError) setHeroImageError('');
                        }}
                        placeholder="https://example.com/studio-banner.jpg"
                        className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyHeroUrl}
                      className="px-4 py-2 text-xs font-semibold bg-[#1D63B8] hover:bg-[#164E94] text-white rounded-lg hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 whitespace-nowrap cursor-pointer"
                    >
                      ใช้รูปภาพจากลิงก์
                    </button>
                  </div>
                </div>

                {heroImageError && (
                  <p role="alert" className="text-xs text-red-600 font-medium">
                    {heroImageError}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Authorized Staff / Users & Role Email Permissions */}
      <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-[#F0F5FC] border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-[#1D63B8] shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F294A]">
                3. จัดการสิทธิ์การใช้งานตามอีเมล (1 บัญชี = 1 สิทธิ์)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                จัดการเฉพาะผู้ดูแลระบบ เจ้าหน้าที่ และหัวหน้างาน (ผู้ใช้งานทั่วไปด้วยอีเมล @srinan.ac.th สามารถเข้าใช้งานได้อัตโนมัติโดยไม่ต้องเพิ่มรายชื่อ)
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums shrink-0">
            ทั้งหมด {privilegedUsers.length} บัญชี
          </span>
        </div>

        <div className="p-6 space-y-5">
          {usersLoadError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{usersLoadError}</span>
            </div>
          )}

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-semibold text-[#0F294A]">
              เพิ่มรายชื่อและกำหนดสิทธิ์ตามอีเมล @srinan.ac.th (บันทึกตรงที่คอลเลกชัน users)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="acc-name" className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อ-นามสกุล
                </label>
                <input
                  id="acc-name"
                  type="text"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="เช่น นายวิทยา สื่อสาร"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="acc-email" className="block text-xs font-medium text-slate-700 mb-1">
                  อีเมลสำหรับล็อกอิน
                </label>
                <input
                  id="acc-email"
                  type="email"
                  value={accEmail}
                  onChange={(e) => setAccEmail(e.target.value)}
                  placeholder="name@srinan.ac.th"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="acc-title" className="block text-xs font-medium text-slate-700 mb-1">
                  ตำแหน่ง
                </label>
                <input
                  id="acc-title"
                  type="text"
                  value={accTitle}
                  onChange={(e) => setAccTitle(e.target.value)}
                  placeholder="เช่น เจ้าหน้าที่โสตฯ"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="acc-role" className="block text-xs font-medium text-slate-700 mb-1">
                  กำหนดสิทธิ์ (บทบาท)
                </label>
                <select
                  id="acc-role"
                  value={accRole}
                  onChange={(e) => setAccRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="staff">เจ้าหน้าที่สื่อและโสตฯ (Staff)</option>
                  <option value="head">หัวหน้างานฯ (Head)</option>
                  <option value="admin">ผู้ดูแลระบบ (Admin)</option>
                </select>
              </div>
            </div>

            {accRole === 'head' && (
              <div className="max-w-xs">
                <label htmlFor="acc-head-unit" className="block text-xs font-medium text-slate-700 mb-1">
                  สายอนุมัติหัวหน้างาน (headDepartment)
                </label>
                <select
                  id="acc-head-unit"
                  value={accHeadUnit}
                  onChange={(e) => setAccHeadUnit(e.target.value as HeadUnit)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="media_head">หัวหน้างานศูนย์พัฒนาสื่อฯ</option>
                  <option value="av_head">หัวหน้างานโสตทัศนศึกษา</option>
                </select>
              </div>
            )}

            {accError && (
              <p role="alert" className="text-xs text-red-600 font-medium">
                {accError}
              </p>
            )}

            <button
              type="button"
              onClick={handleAddAccount}
              disabled={Boolean(syncingAccountEmail)}
              className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-60 text-white rounded-xl hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              {syncingAccountEmail ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UserPlus className="w-3.5 h-3.5" />
              )}
              <span>{syncingAccountEmail ? 'กำลังบันทึก...' : 'เพิ่มรายชื่อและสิทธิ์เข้าใช้งาน'}</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">ชื่อ-นามสกุลและตำแหน่ง</th>
                  <th className="py-2.5 px-3 font-semibold">อีเมลล็อกอิน (Document ID)</th>
                  <th className="py-2.5 px-3 font-semibold">สิทธิ์การใช้งาน</th>
                  <th className="py-2.5 px-3 font-semibold text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {privilegedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-slate-500">
                      ยังไม่มีรายชื่อผู้ดูแลระบบ เจ้าหน้าที่ หรือหัวหน้างานในระบบ (ผู้ใช้งานทั่วไปด้วยอีเมล @srinan.ac.th สามารถเข้าใช้งานได้อัตโนมัติโดยไม่ต้องเพิ่มรายชื่อ)
                    </td>
                  </tr>
                ) : (
                  privilegedUsers.map((userDoc) => {
                    const cleanEmail = normalizeEmailKey(userDoc.email);
                    const isSelfAdmin = cleanEmail === normalizedCurrentAdminEmail;
                    const isRowSyncing = syncingAccountEmail === cleanEmail;
                    const isEditingThisUser = editingUserEmail === cleanEmail;
                    return (
                      <tr key={cleanEmail} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          {isEditingThisUser ? (
                            <div className="space-y-1.5 min-w-[200px]">
                              <input
                                type="text"
                                aria-label={`แก้ไขชื่อ-นามสกุล ${cleanEmail}`}
                                value={editUserName}
                                onChange={(e) => setEditUserName(e.target.value)}
                                placeholder="ชื่อ-นามสกุล"
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
                              />
                              <input
                                type="text"
                                aria-label={`แก้ไขตำแหน่ง ${cleanEmail}`}
                                value={editUserTitle}
                                onChange={(e) => setEditUserTitle(e.target.value)}
                                placeholder="ตำแหน่ง"
                                className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
                              />
                            </div>
                          ) : (
                            <>
                              <div className="font-semibold text-slate-900">
                                {userDoc.displayName}
                                {isSelfAdmin && (
                                  <span className="ml-1.5 text-[11px] font-medium text-[#1D63B8]">
                                    (บัญชีของคุณ)
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-500">
                                {userDoc.title || getRoleLabel(userDoc.role)}
                                {userDoc.role === 'head' && userDoc.headDepartment
                                  ? ` · ${getHeadUnitLabel(userDoc.headDepartment)}`
                                  : ''}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#0F294A] whitespace-nowrap">
                          {cleanEmail}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label={`เปลี่ยนสิทธิ์ของ ${userDoc.displayName}`}
                              value={userDoc.role}
                              disabled={isSelfAdmin || isRowSyncing}
                              onChange={(e) =>
                                handleUpdateAccountRole(userDoc, e.target.value as UserRole)
                              }
                              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:opacity-60"
                            >
                              <option value="staff">เจ้าหน้าที่สื่อและโสตฯ (Staff)</option>
                              <option value="head">หัวหน้างานฯ (Head)</option>
                              <option value="admin">ผู้ดูแลระบบ (Admin)</option>
                            </select>

                            {userDoc.role === 'head' && (
                              <select
                                aria-label={`เลือกสายอนุมัติของ ${userDoc.displayName}`}
                                value={userDoc.headDepartment || 'media_head'}
                                disabled={isRowSyncing}
                                onChange={(e) =>
                                  handleUpdateAccountRole(
                                    userDoc,
                                    'head',
                                    e.target.value as HeadUnit
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:opacity-60"
                              >
                                <option value="media_head">หัวหน้างานศูนย์พัฒนาสื่อฯ</option>
                                <option value="av_head">หัวหน้างานโสตทัศนศึกษา</option>
                              </select>
                            )}

                            {isRowSyncing && (
                              <Loader2 className="w-3.5 h-3.5 text-[#1D63B8] animate-spin" />
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isEditingThisUser ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isRowSyncing}
                                  onClick={() => void handleSaveEditUser(userDoc)}
                                  aria-label={`บันทึกข้อมูล ${cleanEmail}`}
                                  className="px-2.5 py-1 text-[11px] font-semibold bg-[#131540] text-white rounded-md hover:bg-[#1E2258] cursor-pointer"
                                >
                                  บันทึก
                                </button>
                                <button
                                  type="button"
                                  disabled={isRowSyncing}
                                  onClick={() => setEditingUserEmail(null)}
                                  aria-label={`ยกเลิกแก้ไข ${cleanEmail}`}
                                  className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={isRowSyncing}
                                onClick={() => handleStartEditUser(userDoc)}
                                aria-label={`แก้ไขชื่อและตำแหน่ง ${userDoc.displayName}`}
                                title="แก้ไขชื่อ-นามสกุลและตำแหน่ง"
                                className="p-1.5 text-slate-400 hover:text-[#1D63B8] rounded-md cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setPendingRevokeUser(userDoc)}
                              disabled={isSelfAdmin || isRowSyncing}
                              aria-label={`ถอดสิทธิ์ตำแหน่ง ${userDoc.displayName}`}
                              title={
                                isSelfAdmin
                                  ? 'ไม่สามารถถอดสิทธิ์ผู้ดูแลระบบที่กำลังใช้งานอยู่ได้'
                                  : 'ถอดสิทธิ์ตำแหน่งของบัญชีนี้'
                              }
                              className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Section 4: Admin Equipment Categories & Approval Group Mapping */}
      <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-[#F0F5FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FolderCog className="w-4 h-4 text-[#1D63B8] shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F294A]">
                4. จัดการหมวดหมู่ของอุปกรณ์และสายอนุมัติกลุ่มงาน
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                เพิ่ม แก้ไข หรือลบหมวดหมู่อุปกรณ์ พร้อมกำหนดว่าอยู่กลุ่มอุปกรณ์งานสื่อหรือกลุ่มอุปกรณ์งานโสตเพื่อกำหนดหัวหน้าผู้อนุมัติ
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#1D63B8] tabular-nums whitespace-nowrap">
            ทั้งหมด {categories.length} หมวดหมู่
          </span>
        </div>

        <div className="p-6 space-y-5">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-semibold text-[#0F294A]">เพิ่มหมวดหมู่อุปกรณ์ใหม่</div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6">
                <label htmlFor="new-eq-cat-name" className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อหมวดหมู่อุปกรณ์
                </label>
                <input
                  id="new-eq-cat-name"
                  type="text"
                  value={newCatName}
                  onChange={(e) => {
                    setNewCatName(e.target.value);
                    if (catError) setCatError('');
                  }}
                  placeholder="เช่น อุปกรณ์สตรีมมิงและไลฟ์สด"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>
              <div className="sm:col-span-4">
                <label htmlFor="new-eq-cat-group" className="block text-xs font-medium text-slate-700 mb-1">
                  กลุ่มงานที่รับผิดชอบ / สายอนุมัติ
                </label>
                <select
                  id="new-eq-cat-group"
                  value={newCatGroup}
                  onChange={(e) => setNewCatGroup(e.target.value as HeadUnit)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                >
                  <option value="media_head">{EQUIPMENT_GROUP_LABELS.media_head} (หัวหน้างานศูนย์พัฒนาสื่อฯ)</option>
                  <option value="av_head">{EQUIPMENT_GROUP_LABELS.av_head} (หัวหน้างานโสตทัศนศึกษา)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  disabled={savingCategory}
                  onClick={() => void handleAddCategory()}
                  className="w-full px-3 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-60 text-white rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150"
                >
                  {savingCategory ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>เพิ่มหมวดหมู่</span>
                </button>
              </div>
            </div>

            {catError && (
              <p role="alert" className="text-xs text-red-600 font-medium">
                {catError}
              </p>
            )}
          </div>

          <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {categories.map((cat) => {
              const isEditingCat = editingCatId === cat.id;
              return (
                <div
                  key={cat.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-white hover:bg-slate-50/60"
                >
                  {isEditingCat ? (
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        aria-label={`แก้ไขชื่อหมวดหมู่ ${cat.name}`}
                        value={editingCatName}
                        onChange={(e) => setEditingCatName(e.target.value)}
                        className="sm:col-span-6 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      />
                      <select
                        aria-label={`แก้ไขกลุ่มงานของ ${cat.name}`}
                        value={editingCatGroup}
                        onChange={(e) => setEditingCatGroup(e.target.value as HeadUnit)}
                        className="sm:col-span-4 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="media_head">{EQUIPMENT_GROUP_LABELS.media_head}</option>
                        <option value="av_head">{EQUIPMENT_GROUP_LABELS.av_head}</option>
                      </select>
                      <div className="sm:col-span-2 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={savingCategory}
                          onClick={() => void handleSaveEditCategory(cat)}
                          className="px-2.5 py-1.5 text-xs font-semibold bg-[#131540] text-white rounded-md hover:bg-[#1E2258] cursor-pointer"
                        >
                          บันทึก
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                          aria-label="ยกเลิกแก้ไขหมวดหมู่"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        <span className="font-semibold text-sm text-[#0F294A]">{cat.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            cat.headUnit === 'av_head'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-sky-50 text-[#1D63B8] border border-sky-200'
                          }`}
                        >
                          {getEquipmentGroupLabel(cat.headUnit)}
                        </span>
                        <span className="text-slate-500">
                          · ผู้อนุมัติ: {getHeadUnitLabel(cat.headUnit)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 self-end sm:self-auto">
                        <button
                          type="button"
                          disabled={savingCategory}
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.name);
                            setEditingCatGroup(cat.headUnit);
                            setCatError('');
                          }}
                          aria-label={`แก้ไขหมวดหมู่ ${cat.name}`}
                          className="p-1.5 text-slate-400 hover:text-[#1D63B8] rounded-md cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={savingCategory || categories.length <= 1}
                          onClick={() => void handleDeleteCategory(cat.id)}
                          aria-label={`ลบหมวดหมู่ ${cat.name}`}
                          title={
                            categories.length <= 1
                              ? 'ต้องมีหมวดหมู่อุปกรณ์อย่างน้อย 1 หมวดหมู่'
                              : 'ลบหมวดหมู่อุปกรณ์นี้'
                          }
                          className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 4.1: Quick Presets Equipment Kits Management */}
      <QuickPresetsManager
        sectionNumber="4.1"
        presets={resolvedPresets}
        inventory={inventory}
        configuredCategories={categories}
        ruleWarning={quickPresetsRuleWarning}
        onSavePresets={handleSavePresetsInternal}
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 5: Working Hours & After-Hours Alert */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100 flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#1D63B8] shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              5. กำหนดเวลาทำการและข้อความแจ้งเตือนนอกเวลาทำการ
            </h2>
          </div>

          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="set-work-start"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  เวลาเปิดทำการ (24 ชั่วโมง)
                </label>
                <input
                  id="set-work-start"
                  type="time"
                  value={draft.workingHoursStart}
                  onChange={(e) => setDraft({ ...draft, workingHoursStart: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>
              <div>
                <label
                  htmlFor="set-work-end"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  เวลาปิดทำการ (24 ชั่วโมง)
                </label>
                <input
                  id="set-work-end"
                  type="time"
                  value={draft.workingHoursEnd}
                  onChange={(e) => setDraft({ ...draft, workingHoursEnd: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="set-after-hours-text"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                ข้อความแจ้งเตือนเมื่อเลือกวัน-เวลานอกเวลาทำการหรือวันหยุด
              </label>
              <textarea
                id="set-after-hours-text"
                rows={2}
                value={draft.afterHoursWarningText}
                onChange={(e) => setDraft({ ...draft, afterHoursWarningText: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
              />
            </div>
          </div>
        </section>

        {/* Section 6: Terms & Notice */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#F4F6FA] border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              6. ข้อความเงื่อนไขและหมายเหตุบนแบบฟอร์ม
            </h2>
          </div>

          <div className="p-6 space-y-4">
            <div>
              <label
                htmlFor="set-eq-terms"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                เงื่อนไขความรับผิดชอบการยืมอุปกรณ์ (แสดงบนฟอร์ม ศน.ศส.01 และใบพิมพ์ PDF)
              </label>
              <textarea
                id="set-eq-terms"
                rows={4}
                value={draft.equipmentTermsText}
                onChange={(e) => setDraft({ ...draft, equipmentTermsText: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
              />
            </div>

            <div>
              <label
                htmlFor="set-st-notice"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                หมายเหตุการจัดเก็บห้องสตูดิโอคืนสภาพเดิม (แสดงบนฟอร์ม ศน.ศส.02 และใบพิมพ์ PDF)
              </label>
              <textarea
                id="set-st-notice"
                rows={4}
                value={draft.studioNoticeText}
                onChange={(e) => setDraft({ ...draft, studioNoticeText: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
              />
            </div>
          </div>
        </section>

        {/* Section 7: Signatories Linked with User Roles */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#F4F6FA] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F294A]">
                7. รายชื่อและตำแหน่งผู้อนุมัติบนเอกสารราชการ PDF
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                อัปเดตอัตโนมัติตามชื่อ-สกุลและตำแหน่งของบัญชีสิทธิ์ในหัวข้อ 3 (สามารถกดซิงก์หรือแก้ไขเพิ่มเติมได้)
              </p>
            </div>
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handleSyncSignatoriesNow()}
              className="px-3 py-1.5 text-xs font-semibold text-[#1D63B8] bg-white hover:bg-sky-50 border border-sky-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${savingSettings ? 'animate-spin' : ''}`} />
              <span>ดึงจากสิทธิ์ผู้ใช้หัวข้อ 3</span>
            </button>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-staff-name" className="block text-sm font-medium text-slate-700 mb-1">
                ชื่อเจ้าหน้าที่สื่อและโสตฯ
              </label>
              <input
                id="set-staff-name"
                type="text"
                value={draft.staffOfficerName}
                onChange={(e) => setDraft({ ...draft, staffOfficerName: e.target.value })}
                placeholder="กรอกชื่อ-นามสกุลเจ้าหน้าที่สื่อและโสตฯ"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="set-staff-title" className="block text-sm font-medium text-slate-700 mb-1">
                ตำแหน่งเจ้าหน้าที่สื่อและโสตฯ
              </label>
              <input
                id="set-staff-title"
                type="text"
                value={draft.staffOfficerTitle}
                onChange={(e) => setDraft({ ...draft, staffOfficerTitle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="set-media-name" className="block text-sm font-medium text-slate-700 mb-1">
                ชื่อหัวหน้างานศูนย์พัฒนาสื่อฯ
              </label>
              <input
                id="set-media-name"
                type="text"
                value={draft.mediaHeadName}
                onChange={(e) => setDraft({ ...draft, mediaHeadName: e.target.value })}
                placeholder="กรอกชื่อ-นามสกุลหัวหน้างานศูนย์พัฒนาสื่อฯ"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="set-media-title" className="block text-sm font-medium text-slate-700 mb-1">
                ตำแหน่งหัวหน้างานศูนย์พัฒนาสื่อฯ
              </label>
              <input
                id="set-media-title"
                type="text"
                value={draft.mediaHeadTitle}
                onChange={(e) => setDraft({ ...draft, mediaHeadTitle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="set-av-name" className="block text-sm font-medium text-slate-700 mb-1">
                ชื่อหัวหน้างานโสตทัศนศึกษา
              </label>
              <input
                id="set-av-name"
                type="text"
                value={draft.avHeadName}
                onChange={(e) => setDraft({ ...draft, avHeadName: e.target.value })}
                placeholder="กรอกชื่อ-นามสกุลหัวหน้างานโสตทัศนศึกษา"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="set-av-title" className="block text-sm font-medium text-slate-700 mb-1">
                ตำแหน่งหัวหน้างานโสตทัศนศึกษา
              </label>
              <input
                id="set-av-title"
                type="text"
                value={draft.avHeadTitle}
                onChange={(e) => setDraft({ ...draft, avHeadTitle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="px-5 py-2.5 text-sm font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-70 text-white rounded-xl hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-sm"
          >
            {savingSettings ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{savingSettings ? 'กำลังบันทึกการตั้งค่า...' : 'บันทึกการตั้งค่าลง Firestore'}</span>
          </button>
        </div>
      </form>

      {/* Confirmation Modal for Revoking a Privileged Role */}
      <AnimatePresence>
        {pendingRevokeUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => setPendingRevokeUser(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="revoke-role-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden"
            >
              <div className="px-5 py-4 bg-red-50/70 border-b border-red-100 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0 mt-0.5">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="revoke-role-modal-title"
                      className="font-display text-sm font-bold text-slate-900"
                    >
                      ยืนยันการถอดสิทธิ์ตำแหน่ง
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      การดำเนินการนี้จะลบเอกสารสิทธิ์ออกจากคอลเลกชัน users
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingRevokeUser(null)}
                  aria-label="ปิดหน้าต่างยืนยัน"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs leading-relaxed text-slate-700">
                  ต้องการถอดสิทธิ์ตำแหน่งของบัญชีนี้หรือไม่? (บัญชียังสามารถล็อกอินเข้าใช้งานในฐานะผู้ใช้งานทั่วไปได้ตามปกติ)
                </p>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                  <div className="font-semibold text-slate-900">
                    {pendingRevokeUser.displayName}
                  </div>
                  <div className="text-[#0F294A] font-medium">
                    {normalizeEmailKey(pendingRevokeUser.email)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    สิทธิ์ปัจจุบัน: {getRoleLabel(pendingRevokeUser.role)}
                    {pendingRevokeUser.role === 'head' && pendingRevokeUser.headDepartment
                      ? ` · ${getHeadUnitLabel(pendingRevokeUser.headDepartment)}`
                      : ''}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingRevokeUser(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmRevokeAccount()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 active:scale-[0.98] rounded-xl transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ยืนยันถอดสิทธิ์</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
