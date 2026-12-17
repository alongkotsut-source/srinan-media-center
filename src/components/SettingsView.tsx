import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Star,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { AuthorizedAccount, HeadUnit, SystemSettings, UserRole } from '../types';
import {
  deduplicateAuthorizedAccounts,
  getHeadUnitLabel,
  getRoleLabel,
  isSafeImageUrl,
  validateAcademicYear,
  validateSchoolEmail,
} from '../utils/workflow';
import { SchoolCrest } from './SchoolCrest';
import defaultHeroStudioImage from '../assets/images/hero_media_studio_1797521108304.jpg';

interface SettingsViewProps {
  settings: SystemSettings;
  currentUserEmail: string;
  onSaveSettings: (next: SystemSettings) => boolean | void | Promise<boolean | void>;
  onSyncAccountRole: (
    nextSettings: SystemSettings,
    account: AuthorizedAccount
  ) => boolean | void | Promise<boolean | void>;
  onRemoveAccountRole: (
    nextSettings: SystemSettings,
    removedEmail: string
  ) => boolean | void | Promise<boolean | void>;
  onClearAllOperationalData: () => void | Promise<void>;
  isClearingData?: boolean;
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

export function SettingsView({
  settings,
  currentUserEmail,
  onSaveSettings,
  onSyncAccountRole,
  onRemoveAccountRole,
  onClearAllOperationalData,
  isClearingData = false,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<SystemSettings>(settings);
  const [newYearInput, setNewYearInput] = useState('');
  const [yearError, setYearError] = useState('');
  const [confirmClearStep, setConfirmClearStep] = useState(false);

  // Logo upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState('');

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

  const [savedNotice, setSavedNotice] = useState(false);

  const normalizedCurrentAdminEmail = currentUserEmail.trim().toLowerCase();

  const flashSaved = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  // --- Academic Year handlers ---
  const handleAddAcademicYear = async () => {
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
    const ok = await onSaveSettings(updated);
    if (ok !== false) {
      setNewYearInput('');
      flashSaved();
    } else {
      setDraft(settings);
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

  // --- Logo upload handlers ---
  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLogoError('กรุณาเลือกไฟล์รูปภาพ (PNG, JPG, WebP หรือ SVG)');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setLogoError('ขนาดไฟล์โลโก้ต้องไม่เกิน 1.5 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const updated: SystemSettings = { ...draft, logoDataUrl: dataUrl };
      setDraft(updated);
      setLogoError('');
      const ok = await onSaveSettings(updated);
      if (ok !== false) {
        flashSaved();
      } else {
        setDraft(settings);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = async () => {
    const updated: SystemSettings = { ...draft, logoDataUrl: '' };
    setDraft(updated);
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

  // --- Authorized Account / Staff & Role Email handlers (strict 1 email = 1 role + instant Firestore sync) ---
  const handleAddAccount = async () => {
    const emailClean = accEmail.trim().toLowerCase();
    if (!accName.trim()) {
      setAccError('กรุณากรอกชื่อ-นามสกุล');
      return;
    }
    if (!validateSchoolEmail(emailClean)) {
      setAccError('กรุณากรอกอีเมลสถาบันที่ลงท้ายด้วย @srinan.ac.th เท่านั้น');
      return;
    }
    if (draft.authorizedAccounts.some((a) => a.email.trim().toLowerCase() === emailClean)) {
      setAccError(
        `อีเมล ${emailClean} มีอยู่ในรายการแล้ว (1 บัญชีมีได้เพียง 1 สิทธิ์ กรุณาแก้ไขสิทธิ์จากแถวเดิมในตารางด้านล่าง)`
      );
      return;
    }
    if (emailClean === normalizedCurrentAdminEmail && accRole !== 'admin') {
      setAccError('ไม่สามารถลดสิทธิ์ผู้ดูแลระบบของบัญชีที่คุณกำลังใช้งานอยู่ได้');
      return;
    }

    const created: AuthorizedAccount = {
      id: `acc-${Date.now()}`,
      name: accName.trim(),
      title: accTitle.trim() || getRoleLabel(accRole),
      email: emailClean,
      role: accRole,
      headUnit: accRole === 'head' ? accHeadUnit : undefined,
      department: 'ศูนย์พัฒนาสื่อ นวัตกรรมฯ',
    };

    const updated: SystemSettings = {
      ...draft,
      authorizedAccounts: deduplicateAuthorizedAccounts([created, ...draft.authorizedAccounts]),
    };
    setDraft(updated);
    setAccError('');
    setSyncingAccountEmail(emailClean);
    try {
      const ok = await onSyncAccountRole(updated, created);
      if (ok !== false) {
        setAccName('');
        setAccTitle('');
        setAccEmail('');
        flashSaved();
      } else {
        setDraft(settings);
      }
    } finally {
      setSyncingAccountEmail('');
    }
  };

  const handleUpdateAccountRole = async (
    id: string,
    nextRole: UserRole,
    nextHeadUnit?: HeadUnit
  ) => {
    const target = draft.authorizedAccounts.find((acc) => acc.id === id);
    if (!target) return;
    const cleanEmail = target.email.trim().toLowerCase();
    if (cleanEmail === normalizedCurrentAdminEmail && nextRole !== 'admin') {
      setAccError('ไม่สามารถลดสิทธิ์ผู้ดูแลระบบของบัญชีที่คุณกำลังใช้งานอยู่ได้');
      return;
    }

    const updatedAccount: AuthorizedAccount = {
      ...target,
      email: cleanEmail,
      role: nextRole,
      headUnit: nextRole === 'head' ? nextHeadUnit || target.headUnit || 'media_head' : undefined,
    };

    const updated: SystemSettings = {
      ...draft,
      authorizedAccounts: deduplicateAuthorizedAccounts(
        draft.authorizedAccounts.map((acc) => (acc.id === id ? updatedAccount : acc))
      ),
    };
    setDraft(updated);
    setAccError('');
    setSyncingAccountEmail(cleanEmail);
    try {
      const ok = await onSyncAccountRole(updated, updatedAccount);
      if (ok !== false) {
        flashSaved();
      } else {
        setDraft(settings);
      }
    } finally {
      setSyncingAccountEmail('');
    }
  };

  const handleRemoveAccount = async (id: string) => {
    const target = draft.authorizedAccounts.find((acc) => acc.id === id);
    if (!target) return;
    const cleanEmail = target.email.trim().toLowerCase();
    if (cleanEmail === normalizedCurrentAdminEmail) {
      setAccError('ไม่สามารถลบบัญชีผู้ดูแลระบบที่คุณกำลังใช้งานอยู่ได้');
      return;
    }

    const updated: SystemSettings = {
      ...draft,
      authorizedAccounts: draft.authorizedAccounts.filter((acc) => acc.id !== id),
    };
    setDraft(updated);
    setAccError('');
    setSyncingAccountEmail(cleanEmail);
    try {
      const ok = await onRemoveAccountRole(updated, cleanEmail);
      if (ok !== false) {
        flashSaved();
      } else {
        setDraft(settings);
      }
    } finally {
      setSyncingAccountEmail('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSaveSettings(draft);
    if (ok !== false) {
      flashSaved();
    } else {
      setDraft(settings);
    }
  };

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
          กำหนดปีการศึกษา อัปโหลดโลโก้เว็บไซต์ จัดการอีเมลสิทธิ์เจ้าหน้าที่/ผู้ใช้งาน เวลาทำการ และข้อความบนเอกสารราชการ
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
              className="px-4 py-2 text-sm font-medium bg-[#1D63B8] hover:bg-[#164E94] text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มปีการศึกษา</span>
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
          {/* 2A. School Logo */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <div className="flex items-center gap-4 shrink-0">
              <div className="p-2 rounded-xl border border-slate-200 bg-slate-50">
                <SchoolCrest className="w-16 h-16" logoUrl={draft.logoDataUrl} />
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <div className="font-semibold text-[#0F294A]">โลโก้เว็บไซต์และหัวเอกสาร</div>
                <div>แสดงบนแถบเมนู หน้าแรก และเอกสาร PDF</div>
              </div>
            </div>

            <div className="flex-1 space-y-2.5">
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
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-medium bg-[#1D63B8] hover:bg-[#164E94] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>เลือกไฟล์โลโก้ใหม่</span>
                </button>
                {draft.logoDataUrl && (
                  <button
                    type="button"
                    onClick={handleResetLogo}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                  >
                    กลับไปใช้ตราสัญลักษณ์เริ่มต้น
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                รองรับไฟล์ PNG, JPG, WebP หรือ SVG (แนะนำอัตราส่วน 1:1 ขนาดไม่เกิน 1.5 MB)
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
                    className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-60 text-white rounded-xl inline-flex items-center gap-2 cursor-pointer"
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
                      className="px-4 py-2 text-xs font-semibold bg-[#1D63B8] hover:bg-[#164E94] text-white rounded-lg whitespace-nowrap cursor-pointer"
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
                เมื่อเพิ่ม แก้ไข หรือลบสิทธิ์ ระบบจะอัปเดตสิทธิ์จริงไปยังฐานข้อมูลผู้ใช้งานทันที
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums shrink-0">
            ทั้งหมด {draft.authorizedAccounts.length} บัญชี
          </span>
        </div>

        <div className="p-6 space-y-5">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-semibold text-[#0F294A]">
              เพิ่มรายชื่อและกำหนดสิทธิ์ตามอีเมล @srinan.ac.th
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
                  <option value="user">ผู้ใช้งานทั่วไป (ครู/นักเรียน)</option>
                </select>
              </div>
            </div>

            {accRole === 'head' && (
              <div className="max-w-xs">
                <label htmlFor="acc-head-unit" className="block text-xs font-medium text-slate-700 mb-1">
                  สายอนุมัติหัวหน้างาน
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
              className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>เพิ่มรายชื่อและสิทธิ์เข้าใช้งาน</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">ชื่อ-นามสกุลและตำแหน่ง</th>
                  <th className="py-2.5 px-3 font-semibold">อีเมลล็อกอิน</th>
                  <th className="py-2.5 px-3 font-semibold">สิทธิ์การใช้งาน</th>
                  <th className="py-2.5 px-3 font-semibold text-right">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {draft.authorizedAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-slate-500">
                      ยังไม่มีรายการกำหนดสิทธิ์ตามอีเมล (บัญชีที่ไม่ได้กำหนดไว้จะมีสิทธิ์เป็นผู้ใช้งานทั่วไปโดยอัตโนมัติ)
                    </td>
                  </tr>
                ) : (
                  draft.authorizedAccounts.map((acc) => {
                    const cleanEmail = acc.email.trim().toLowerCase();
                    const isSelfAdmin = cleanEmail === normalizedCurrentAdminEmail;
                    const isRowSyncing = syncingAccountEmail === cleanEmail;
                    return (
                      <tr key={acc.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">
                            {acc.name}
                            {isSelfAdmin && (
                              <span className="ml-1.5 text-[11px] font-medium text-[#1D63B8]">
                                (บัญชีของคุณ)
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500">
                            {acc.title}
                            {acc.role === 'head' && acc.headUnit
                              ? ` · ${getHeadUnitLabel(acc.headUnit)}`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#0F294A] whitespace-nowrap">
                          {cleanEmail}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label={`เปลี่ยนสิทธิ์ของ ${acc.name}`}
                              value={acc.role}
                              disabled={isSelfAdmin || isRowSyncing}
                              onChange={(e) =>
                                handleUpdateAccountRole(acc.id, e.target.value as UserRole)
                              }
                              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:opacity-60"
                            >
                              <option value="user">ผู้ใช้งานทั่วไป (User)</option>
                              <option value="staff">เจ้าหน้าที่สื่อและโสตฯ (Staff)</option>
                              <option value="head">หัวหน้างานฯ (Head)</option>
                              <option value="admin">ผู้ดูแลระบบ (Admin)</option>
                            </select>

                            {acc.role === 'head' && (
                              <select
                                aria-label={`เลือกสายอนุมัติของ ${acc.name}`}
                                value={acc.headUnit || 'media_head'}
                                disabled={isRowSyncing}
                                onChange={(e) =>
                                  handleUpdateAccountRole(
                                    acc.id,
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
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveAccount(acc.id)}
                            disabled={isSelfAdmin || isRowSyncing}
                            aria-label={`ลบบัญชี ${acc.name}`}
                            title={
                              isSelfAdmin
                                ? 'ไม่สามารถลบบัญชีผู้ดูแลระบบที่กำลังใช้งานอยู่ได้'
                                : 'ลบสิทธิ์บัญชีนี้'
                            }
                            className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 4: Working Hours & After-Hours Alert */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100 flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#1D63B8] shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              4. กำหนดเวลาทำการและข้อความแจ้งเตือนนอกเวลาทำการ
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

        {/* Section 5: Terms & Notice */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#F4F6FA] border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              5. ข้อความเงื่อนไขและหมายเหตุบนแบบฟอร์ม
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

        {/* Section 6: Default Signatories on PDF */}
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#F4F6FA] border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              6. รายชื่อและตำแหน่งผู้อนุมัติเริ่มต้นบนเอกสารราชการ PDF
            </h2>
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
            className="px-5 py-2.5 text-sm font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-xl inline-flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <Save className="w-4 h-4" />
            <span>บันทึกการตั้งค่าลง Firestore</span>
          </button>
        </div>
      </form>

      {/* Section 7: Database Cleanup (Admin Only) */}
      <section className="bg-white border border-red-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-red-50/70 border-b border-red-100 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <h2 className="font-display text-base font-semibold text-red-900">
            7. ล้างข้อมูลในฐานข้อมูล Cloud Firestore (เริ่มต้นฐานข้อมูลใหม่)
          </h2>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            ใช้สำหรับลบข้อมูลคำร้องทั้งหมด (<span className="font-mono text-xs">requests</span>),
            รายการอุปกรณ์ทั้งหมด (<span className="font-mono text-xs">equipment</span>) และรีเซ็ตค่าตั้งต้น
            (<span className="font-mono text-xs">settings/system</span>) ใน Cloud Firestore เพื่อเริ่มต้นใช้งานจริง
            โดยจะไม่ลบบัญชีผู้ใช้และสิทธิ์ใน <span className="font-mono text-xs">users</span>
          </p>

          {!confirmClearStep ? (
            <button
              type="button"
              onClick={() => setConfirmClearStep(true)}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>ล้างข้อมูลคำร้อง อุปกรณ์ และค่าตั้งต้นใน Firestore</span>
            </button>
          ) : (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-3"
            >
              <div className="text-xs sm:text-sm font-semibold text-red-900">
                ยืนยันการล้างข้อมูลทั้งหมดใน Firestore? การดำเนินการนี้ไม่สามารถย้อนกลับได้
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isClearingData}
                  onClick={async () => {
                    await onClearAllOperationalData();
                    setConfirmClearStep(false);
                  }}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-xl inline-flex items-center gap-2 cursor-pointer"
                >
                  {isClearingData ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  <span>
                    {isClearingData ? 'กำลังล้างข้อมูลใน Firestore...' : 'ยืนยันล้างข้อมูลทั้งหมด'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isClearingData}
                  onClick={() => setConfirmClearStep(false)}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
