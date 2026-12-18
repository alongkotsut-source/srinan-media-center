import { motion } from 'framer-motion';
import { AlertCircle, Loader2, ShieldCheck, X } from 'lucide-react';
import { GoogleMark } from './LandingView';
import { SchoolCrest } from './SchoolCrest';

interface LoginViewProps {
  schoolName: string;
  centerName: string;
  logoUrl?: string;
  isSigningIn: boolean;
  errorMessage: string;
  rememberMe?: boolean;
  onToggleRememberMe?: (checked: boolean) => void;
  onGoogleSignIn: () => void;
  onClose?: () => void;
}

export function LoginView({
  schoolName,
  centerName,
  logoUrl,
  isSigningIn,
  errorMessage,
  rememberMe = true,
  onToggleRememberMe,
  onGoogleSignIn,
  onClose,
}: LoginViewProps) {
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="เข้าสู่ระบบด้วยอีเมล Google (@srinan.ac.th)"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose && !isSigningIn) {
          onClose();
        }
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Modal Header */}
        <div className="px-6 py-5 bg-[#131540] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <SchoolCrest className="w-10 h-10 shrink-0" logoUrl={logoUrl} />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold leading-tight truncate">
                เข้าสู่ระบบด้วยอีเมล Google ของโรงเรียน
              </h2>
              <p className="text-xs text-blue-200/90 truncate mt-0.5">
                {schoolName} · {centerName}
              </p>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={isSigningIn}
              aria-label="ปิดหน้าต่างเข้าสู่ระบบ"
              className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-sky-50/80 border border-sky-200/80 text-xs text-slate-700 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#009EF7] shrink-0 mt-0.5" />
            <span>
              เข้าสู่ระบบด้วยบัญชี Google ของโรงเรียน{' '}
              <strong className="text-[#131540]">@srinan.ac.th</strong>{' '}
              ระบบจะตรวจสอบสิทธิ์ตามบัญชีที่ผู้ดูแลระบบกำหนดไว้โดยอัตโนมัติ
              หากเป็นบัญชีสถาบันทั่วไปจะได้รับสิทธิ์{' '}
              <strong className="text-[#131540]">ผู้ใช้งานทั่วไป (ครู / นักเรียน)</strong>
            </span>
          </div>

          {errorMessage && (
            <div
              role="alert"
              data-testid="modal-auth-error"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-300 text-xs sm:text-sm font-medium text-red-700 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {onToggleRememberMe && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => onToggleRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#009EF7] focus:ring-[#009EF7] cursor-pointer"
              />
              <span>จดจำการลงชื่อเข้าใช้ในอุปกรณ์นี้</span>
            </label>
          )}

          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={isSigningIn}
            data-testid="modal-google-signin-button"
            className="w-full py-3 px-4 bg-[#131540] hover:bg-[#1E2258] disabled:opacity-70 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2.5 cursor-pointer shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
          >
            {isSigningIn ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>กำลังเชื่อมต่อ Google Authentication...</span>
              </>
            ) : (
              <>
                <GoogleMark className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" />
                <span>เข้าสู่ระบบด้วยอีเมล Google (@srinan.ac.th)</span>
              </>
            )}
          </button>

          <p className="text-[11px] text-center text-slate-500">
            เชื่อมต่อและยืนยันตัวตนจริงผ่าน Firebase Authentication &amp; Cloud Firestore
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
