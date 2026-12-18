import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Package,
  ShieldCheck,
  Video,
} from 'lucide-react';
import type { EquipmentItem, ServiceRequest, SystemSettings } from '../types';
import { isSafeImageUrl } from '../utils/workflow';
import { SchoolCrest } from './SchoolCrest';

import heroStudioImage from '../assets/images/hero_media_studio_1797521108304.jpg';
const HERO_STUDIO_IMAGE = heroStudioImage;

interface LandingViewProps {
  settings: SystemSettings;
  inventory: EquipmentItem[];
  requests: ServiceRequest[];
  isSigningIn?: boolean;
  authError?: string;
  rememberMe?: boolean;
  onToggleRememberMe?: (checked: boolean) => void;
  onGoogleSignIn: () => void;
  onEnterPreview?: () => void;
}

export function GoogleMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LandingView({
  settings,
  inventory,
  requests,
  isSigningIn = false,
  authError = '',
  rememberMe = true,
  onToggleRememberMe,
  onGoogleSignIn,
  onEnterPreview,
}: LandingViewProps) {
  const customHeroUrl =
    settings.landingHeroImageUrl && isSafeImageUrl(settings.landingHeroImageUrl)
      ? settings.landingHeroImageUrl.trim()
      : '';
  const heroImageSrc = customHeroUrl || HERO_STUDIO_IMAGE;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [heroImageSrc]);

  const visibleInventory = inventory.filter((item) => !item.isHidden);
  const totalUnits = visibleInventory.reduce((sum, item) => sum + item.totalQty, 0);
  const availableUnits = visibleInventory.reduce((sum, item) => sum + item.availableQty, 0);
  const readyPct = totalUnits > 0 ? Math.round((availableUnits / totalUnits) * 100) : 100;
  const activeAcademicRequests = requests.filter(
    (r) => r.academicYear === settings.activeAcademicYear
  ).length;
  const hasLiveStats = totalUnits > 0;

  return (
    <div className="min-h-screen bg-[#F5F8FA] text-[#181C32] flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/75">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-base font-display font-bold text-[#131540] whitespace-nowrap shrink-0"
          >
            <SchoolCrest className="w-8 h-8 shrink-0" logoUrl={settings.logoDataUrl} />
            <span>{settings.schoolName}</span>
          </a>

          {/* Zone 2: Clean Single-line Nav Links */}
          <nav
            aria-label="เมนูลัดหน้าแรก"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#services"
              className="hover:text-[#131540] transition-colors whitespace-nowrap shrink-0"
            >
              บริการหลัก
            </a>
            <a
              href="#workflow"
              className="hover:text-[#131540] transition-colors whitespace-nowrap shrink-0"
            >
              ขั้นตอนการใช้งาน
            </a>
            <a
              href="#hours"
              className="hover:text-[#131540] transition-colors whitespace-nowrap shrink-0"
            >
              เวลาทำการ
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onGoogleSignIn}
              data-testid="landing-nav-login-button"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#131540] hover:bg-[#1E2258] disabled:opacity-70 rounded-xl hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              {isSigningIn ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <GoogleMark className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" />
              )}
              <span>{isSigningIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบด้วย Google'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Copy & Google Sign-In CTA */}
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6 animate-view-enter">
              <div className="space-y-3">
                <div className="text-xs sm:text-sm font-semibold text-[#009EF7]">
                  {settings.centerName} · ปีการศึกษา {settings.activeAcademicYear}
                </div>
                <h1
                  className="font-display font-bold text-[#131540] tracking-tight leading-[1.18]"
                  style={{ fontSize: 'clamp(2rem, 3.4vw, 3rem)', textWrap: 'balance' }}
                >
                  ระบบยืมอุปกรณ์สื่อฯ และจองห้องสตูดิโอออนไลน์
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  ตรวจสอบสถานะอุปกรณ์และคิวห้องสตูดิโอแบบเรียลไทม์ ยื่นแบบฟอร์ม ศน.ศส.01 และ
                  ศน.ศส.02 ติดตามผลการอนุมัติ พร้อมพิมพ์เอกสารราชการ PDF สำหรับครูและนักเรียน
                  {settings.schoolName}
                </p>
              </div>

              {/* Primary Google Email Sign-In CTA */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={onGoogleSignIn}
                  data-testid="landing-google-login-button"
                  className="px-6 py-3.5 bg-white hover:bg-slate-50 disabled:opacity-70 text-[#131540] border border-slate-200 hover:border-slate-300 rounded-2xl shadow-sm hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-3 whitespace-nowrap cursor-pointer"
                >
                  {isSigningIn ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#009EF7] shrink-0" />
                  ) : (
                    <GoogleMark className="w-5 h-5 shrink-0" />
                  )}
                  <span>
                    {isSigningIn
                      ? 'กำลังเชื่อมต่อบัญชี Google...'
                      : 'เข้าสู่ระบบด้วยอีเมล Google (@srinan.ac.th)'}
                  </span>
                  {!isSigningIn && <ArrowRight className="w-4 h-4 text-[#009EF7] shrink-0" />}
                </button>
              </div>

              {onToggleRememberMe && (
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-600 cursor-pointer select-none w-fit">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => onToggleRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#009EF7] focus:ring-[#009EF7] cursor-pointer"
                  />
                  <span>จดจำการลงชื่อเข้าใช้ในอุปกรณ์นี้</span>
                </label>
              )}

              {authError && (
                <div
                  role="alert"
                  data-testid="landing-auth-error"
                  className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-300 text-xs sm:text-sm font-medium text-red-700 max-w-xl leading-relaxed shadow-2xs"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#009EF7] shrink-0" />
                  <span>ยืนยันตัวตนผ่าน Google Workspace โรงเรียน (@srinan.ac.th)</span>
                </span>
                {onEnterPreview && (
                  <button
                    type="button"
                    onClick={onEnterPreview}
                    data-testid="landing-preview-dashboard-button"
                    className="font-semibold text-[#131540] hover:text-[#009EF7] underline underline-offset-4 cursor-pointer"
                  >
                    ดูตารางคิวและแดชบอร์ดก่อนเข้าสู่ระบบ
                  </button>
                )}
              </div>
            </div>

            {/* Right Visual Showcase with Measured Contrast Scrim */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="lg:col-span-6 flex"
            >
              <div className="relative w-full min-h-[360px] sm:min-h-[390px] lg:min-h-[420px] rounded-2xl overflow-hidden shadow-lg border border-slate-200/80 bg-[#131540] flex flex-col justify-end">
                {!imgFailed ? (
                  <img
                    src={heroImageSrc}
                    alt="ห้องสตูดิโอและศูนย์พัฒนาสื่อ นวัตกรรม เทคโนโลยีทางการศึกษา โรงเรียนสตรีศรีน่าน"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-br from-[#131540] via-[#1E2258] to-[#009EF7]/40 flex items-center justify-center"
                  >
                    <Video className="w-16 h-16 text-white/25" />
                  </div>
                )}

                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#131540]/95 via-[#131540]/50 to-transparent"
                />

                <div className="relative z-10 p-5 sm:p-7 text-white space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
                    <div>
                      <div className="text-xs font-medium text-sky-300">
                        สถานะความพร้อมให้บริการวันนี้
                      </div>
                      <div className="font-display text-base sm:text-xl font-bold mt-0.5 leading-snug">
                        ศูนย์พัฒนาสื่อฯ และห้องสตูดิโอ
                      </div>
                    </div>
                    <div className="text-left sm:text-right tabular-nums shrink-0">
                      <div className="font-display text-xl sm:text-2xl font-bold text-white">
                        {hasLiveStats ? `${availableUnits} / ${totalUnits}` : 'เปิดให้บริการ'}
                      </div>
                      <div className="text-xs text-slate-300">
                        {hasLiveStats ? 'ชิ้นพร้อมยืมในคลัง' : 'ยื่นคำร้องและเช็กคิวออนไลน์'}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-200 tabular-nums">
                      <span>
                        {hasLiveStats
                          ? 'ความพร้อมของคลังอุปกรณ์สื่อเทคโนโลยี'
                          : 'ระบบอนุมัติและจัดการคิวออนไลน์ (ศน.ศส.01 – 02)'}
                      </span>
                      <span className="font-semibold text-white">
                        {hasLiveStats ? `${readyPct}%` : `ปี ${settings.activeAcademicYear}`}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#F1416C] to-[#009EF7]"
                        style={{ width: `${hasLiveStats ? readyPct : 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-200 tabular-nums">
                    <span>
                      {hasLiveStats
                        ? `อุปกรณ์ในระบบ ${visibleInventory.length} หมวดรายการ`
                        : 'รองรับยืมอุปกรณ์และจองห้องสตูดิโอ'}
                    </span>
                    <span className="hidden sm:inline text-white/40" aria-hidden="true">·</span>
                    <span>
                      {hasLiveStats
                        ? `คำร้องปี ${settings.activeAcademicYear}: ${activeAcademicRequests} รายการ`
                        : 'เอกสาร PDF ราชการอัตโนมัติ'}
                    </span>
                    <span className="hidden sm:inline text-white/40" aria-hidden="true">·</span>
                    <span>
                      เปิดบริการ {settings.workingHoursStart} – {settings.workingHoursEnd} น.
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Asymmetric Bento Capabilities Section */}
        <motion.section
          id="services"
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-12 lg:pb-16 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#131540]">
                บริการหลักของศูนย์พัฒนาสื่อฯ
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                ออกแบบให้สอดคล้องกับขั้นตอนการเบิกยืมและจองใช้ห้องตามระเบียบโรงเรียนสตรีศรีน่าน
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Featured Dark Navy Bento Card (#131540) */}
            <div className="lg:col-span-5 relative overflow-hidden bg-[#131540] text-white rounded-2xl shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all duration-150 p-7 flex flex-col justify-between gap-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-[#009EF7]/20 blur-2xl"
              />
              <div className="relative space-y-3">
                <div className="w-11 h-11 rounded-xl bg-white/10 text-[#36B5FF] flex items-center justify-center">
                  <Package className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  01. ยืม-คืนอุปกรณ์สื่อเทคโนโลยี (ศน.ศส.01)
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  เลือกยืมกล้องบันทึกภาพ ไมโครโฟนไร้สาย ชุดไฟสตูดิโอ แท็บเล็ต และโปรเจกเตอร์
                  พร้อมระบบตัดสต็อกและแจ้งเตือนกำหนดคืนอัตโนมัติ
                </p>
              </div>
              <div className="relative pt-3 border-t border-white/10 text-xs text-slate-300">
                ตรวจสอบสถานะอุปกรณ์และแจ้งคืนผ่านระบบออนไลน์
              </div>
            </div>

            {/* Right Bento Pair (White rounded-2xl shadow-sm) */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="bg-white border border-slate-100 rounded-2xl shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all duration-150 p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-[#F1FAFF] text-[#009EF7] flex items-center justify-center">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#131540]">
                    02. จองห้องสตูดิโอและตารางคิว (ศน.ศส.02)
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    เช็กปฏิทินวันว่างและวันหยุดนักขัตฤกษ์ของไทย จองช่วงเวลาหลายวันในคำร้องเดียว
                    พร้อมระบบป้องกันเวลาชนกันอัตโนมัติ
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  แจ้งเตือนอัตโนมัติเมื่อขอใช้นอกเวลาทำการ
                </div>
              </div>

              <div className="bg-white border border-slate-100 rounded-2xl shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all duration-150 p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-rose-50 text-[#F1416C] flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#131540]">
                    03. อนุมัติออนไลน์และเอกสาร PDF มาตรฐาน
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    ติดตามสถานะการตรวจสอบจากเจ้าหน้าที่และหัวหน้างานได้ทุกขั้นตอน
                    พร้อมสั่งพิมพ์แบบฟอร์มราชการขนาด A4 พร้อมลงนามได้ทันที
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  แยกฐานข้อมูลชัดเจนตามปีการศึกษา
                </div>
              </div>
            </div>
          </div>
        </motion.section>

        {/* 3-Step Usage Flow */}
        <motion.section
          id="workflow"
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.08 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-14"
        >
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#131540]">
                  ขั้นตอนเริ่มต้นใช้งาน 3 ขั้นตอน
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  สะดวกรวดเร็วด้วยบัญชี Google Workspace ของโรงเรียน
                </p>
              </div>
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onGoogleSignIn}
                className="px-4 py-2.5 bg-[#131540] hover:bg-[#1E2258] disabled:opacity-70 text-white text-xs sm:text-sm font-semibold rounded-xl hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <GoogleMark className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" />
                <span>เริ่มใช้งานตอนนี้</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6">
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#009EF7] tabular-nums">ขั้นตอนที่ 01</div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#131540]">
                  เข้าสู่ระบบด้วยอีเมล Google
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  ใช้อีเมล @srinan.ac.th เพื่อระบุตัวตนและรับสิทธิ์การใช้งานตามตำแหน่งหน้าที่โดยอัตโนมัติ
                </p>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#009EF7] tabular-nums">ขั้นตอนที่ 02</div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#131540]">
                  กรอกคำร้องยืมอุปกรณ์หรือจองห้อง
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  เลือกอุปกรณ์หรือวัน-เวลาที่ว่างจากปฏิทิน ยืนยันเงื่อนไข และส่งคำร้องออนไลน์ได้ทันที
                </p>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#009EF7] tabular-nums">ขั้นตอนที่ 03</div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#131540]">
                  รอผลอนุมัติและรับบริการตามนัด
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  รับการแจ้งเตือนสถานะเฉพาะบัญชีของคุณ พิมพ์ใบคำร้อง PDF และแจ้งคืนอุปกรณ์ผ่านระบบ
                </p>
              </div>
            </div>
          </div>
        </motion.section>
      </main>

      {/* Quiet Institutional Footer */}
      <footer id="hours" className="bg-white border-t border-slate-200/80">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolCrest className="w-7 h-7 shrink-0" logoUrl={settings.logoDataUrl} />
            <div className="min-w-0">
              <div className="font-display font-semibold text-[#131540] truncate">
                {settings.centerName}
              </div>
              <div className="truncate">{settings.schoolName}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <Clock className="w-3.5 h-3.5 text-[#009EF7]" />
              <span>
                เวลาทำการ จันทร์–ศุกร์ {settings.workingHoursStart} – {settings.workingHoursEnd} น.
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>บัญชีโรงเรียน @srinan.ac.th</span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
