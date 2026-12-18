import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Loader2,
  PenTool,
  Save,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { SignatureSize } from '../types';
import {
  getSignatureSizeClasses,
  isSafeSignatureDataUrl,
  normalizeSignatureSize,
  SIGNATURE_SIZE_OPTIONS,
} from '../utils/workflow';

interface SignatureModalProps {
  userName: string;
  userEmail: string;
  initialSignatureUrl?: string;
  initialSignatureSize?: SignatureSize;
  onSave: (params: {
    signatureDataUrl?: string;
    signatureSize: SignatureSize;
  }) => Promise<boolean> | boolean;
  onClose: () => void;
}

/**
 * Resizes and compresses a signature image via HTMLCanvasElement while preserving PNG transparency.
 * Keeps output strictly under 240 KB so Firestore `users` and `requests` documents stay compact.
 */
function processSignatureFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      reject(new Error('รองรับเฉพาะไฟล์ภาพ PNG, JPG หรือ WebP เท่านั้น'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพลายเซ็นได้'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('ข้อมูลไฟล์รูปภาพไม่ถูกต้อง'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('ไม่สามารถประมวลผลไฟล์รูปภาพลายเซ็นได้'));
      img.onload = () => {
        const tryExport = (maxW: number, maxH: number, mime: string, quality?: number): string => {
          const scale = Math.min(1, maxW / img.width, maxH / img.height);
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return '';
          if (mime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
          }
          ctx.drawImage(img, 0, 0, width, height);
          return quality !== undefined ? canvas.toDataURL(mime, quality) : canvas.toDataURL(mime);
        };

        const prefersAlpha = file.type === 'image/png' || file.type === 'image/webp';
        let dataUrl = prefersAlpha
          ? tryExport(600, 220, 'image/png')
          : tryExport(600, 220, 'image/jpeg', 0.88);

        if (dataUrl.length > 220_000 && prefersAlpha) {
          dataUrl = tryExport(480, 180, 'image/webp', 0.85);
        }
        if (dataUrl.length > 220_000) {
          dataUrl = tryExport(440, 160, 'image/jpeg', 0.78);
        }

        if (!dataUrl || !isSafeSignatureDataUrl(dataUrl)) {
          reject(
            new Error('ไฟล์ลายเซ็นมีขนาดใหญ่เกินกำหนด กรุณาใช้ภาพลายเซ็นที่ขนาดเล็กลง')
          );
          return;
        }
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function SignatureModal({
  userName,
  userEmail,
  initialSignatureUrl,
  initialSignatureSize,
  onSave,
  onClose,
}: SignatureModalProps) {
  const [draftUrl, setDraftUrl] = useState<string>(() =>
    isSafeSignatureDataUrl(initialSignatureUrl) ? initialSignatureUrl!.trim() : ''
  );
  const [draftSize, setDraftSize] = useState<SignatureSize>(() =>
    normalizeSignatureSize(initialSignatureSize)
  );
  const [processingFile, setProcessingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving]);

  const activeSizeIndex = Math.max(
    0,
    SIGNATURE_SIZE_OPTIONS.findIndex((o) => o.value === draftSize)
  );
  const activeOption = SIGNATURE_SIZE_OPTIONS[activeSizeIndex] ?? SIGNATURE_SIZE_OPTIONS[2];

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessingFile(true);
    setErrorMsg('');
    try {
      const processed = await processSignatureFile(file);
      setDraftUrl(processed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดไฟล์ลายเซ็นได้');
    } finally {
      setProcessingFile(false);
    }
  };

  const handleStepSize = (delta: -1 | 1) => {
    const nextIdx = Math.min(
      SIGNATURE_SIZE_OPTIONS.length - 1,
      Math.max(0, activeSizeIndex + delta)
    );
    setDraftSize(SIGNATURE_SIZE_OPTIONS[nextIdx].value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || processingFile) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const ok = await onSave({
        signatureDataUrl: draftUrl || undefined,
        signatureSize: draftSize,
      });
      if (ok) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const displayName = userName.trim() || userEmail.split('@')[0] || 'ผู้ใช้งาน';

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="ตั้งค่าลายเซ็นสำหรับพิมพ์เอกสาร"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#131540] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <PenTool className="w-4 h-4 text-[#009EF7]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold truncate">
                ลายเซ็นสำหรับพิมพ์เอกสาร (ทุกบัญชี)
              </h2>
              <p className="text-xs text-slate-300 truncate">{userEmail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="ปิดหน้าต่างตั้งค่าลายเซ็น"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Upload Area */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[#131540]">
                  อัปโหลดรูปลายเซ็นส่วนตัว
                </div>
                <p className="text-xs text-slate-500">
                  แนะนำไฟล์ PNG พื้นหลังโปร่งใส หรือภาพลายเซ็นพื้นขาว (JPG / PNG / WebP)
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileSelected}
                  className="hidden"
                  aria-label="เลือกไฟล์รูปลายเซ็น"
                />
                <button
                  type="button"
                  disabled={processingFile || saving}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#009EF7] hover:bg-[#008BD9] disabled:opacity-60 text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {processingFile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{draftUrl ? 'เปลี่ยนรูปลายเซ็น' : 'อัปโหลดลายเซ็น'}</span>
                </button>

                {draftUrl && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setDraftUrl('')}
                    className="px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ลบลายเซ็น</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Size Controls */}
          <div className="p-4 rounded-xl bg-[#F5F8FA] border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#131540]">
                กำหนดขนาดลายเซ็นให้พอดีกับช่องเอกสาร
              </div>
              <span className="text-xs font-medium text-[#1D63B8]">
                {activeOption.label} ({activeOption.description})
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleStepSize(-1)}
                disabled={activeSizeIndex <= 0}
                aria-label="ลดขนาดลายเซ็น"
                className="p-1.5 bg-white hover:bg-slate-50 disabled:opacity-40 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <input
                type="range"
                min={0}
                max={SIGNATURE_SIZE_OPTIONS.length - 1}
                step={1}
                value={activeSizeIndex}
                onChange={(e) => {
                  const idx = Number.parseInt(e.target.value, 10);
                  const opt = SIGNATURE_SIZE_OPTIONS[idx];
                  if (opt) setDraftSize(opt.value);
                }}
                aria-label="ปรับขนาดลายเซ็น"
                className="flex-1 accent-[#009EF7] cursor-pointer"
              />

              <button
                type="button"
                onClick={() => handleStepSize(1)}
                disabled={activeSizeIndex >= SIGNATURE_SIZE_OPTIONS.length - 1}
                aria-label="เพิ่มขนาดลายเซ็น"
                className="p-1.5 bg-white hover:bg-slate-50 disabled:opacity-40 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {SIGNATURE_SIZE_OPTIONS.map((opt) => {
                const selected = draftSize === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraftSize(opt.value)}
                    className={`px-2 py-1.5 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#131540] text-white border-[#131540]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live A4 Signature Box Mockup Preview */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              ตัวอย่างการแสดงผลในช่องลงชื่อบนเอกสาร A4 จริง
            </div>

            <div className="bg-slate-100 p-4 rounded-xl flex justify-center">
              <div className="w-[210px] bg-white border border-slate-800 p-3 flex flex-col justify-between min-h-[152px] text-[12.5px] text-black shadow-xs">
                <div className="font-bold text-center border-b border-slate-300 pb-1">
                  1. ช่องลงชื่อในเอกสาร
                </div>
                <div className="text-center space-y-1 my-2">
                  <div className="min-h-[56px] flex items-center justify-center overflow-hidden px-1">
                    {draftUrl ? (
                      <img
                        src={draftUrl}
                        alt={`ตัวอย่างลายเซ็น ${displayName}`}
                        referrerPolicy="no-referrer"
                        className={`${getSignatureSizeClasses(draftSize)} w-auto object-contain mx-auto select-none`}
                      />
                    ) : (
                      <span className="font-medium text-slate-900 break-words leading-snug">
                        {displayName}
                      </span>
                    )}
                  </div>
                  <div className="text-[12px]">({displayName})</div>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              {draftUrl
                ? 'ลายเซ็นนี้จะถูกใช้ลงชื่ออัตโนมัติในเอกสาร ศน.ศส.01 และ ศน.ศส.02 ตามขนาดที่กำหนด'
                : 'สถานะปัจจุบัน: ยังไม่ได้อัปโหลดลายเซ็น ระบบจะพิมพ์ชื่อ-นามสกุลลงในช่องลงชื่อแทนให้อัตโนมัติเมื่อพิมพ์เอกสาร'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || processingFile}
            className="px-5 py-2 text-xs sm:text-sm font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-60 text-white rounded-xl inline-flex items-center gap-2 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{saving ? 'กำลังบันทึก...' : 'บันทึกลายเซ็น'}</span>
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}
