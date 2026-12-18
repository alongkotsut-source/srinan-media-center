import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  EquipmentCategoryConfig,
  EquipmentItem,
  HeadUnit,
  QuickPreset,
  QuickPresetSlot,
} from '../types';
import { QUICK_PRESETS_HEAD_RULE_SNIPPET } from '../services/firestoreService';
import {
  EQUIPMENT_GROUP_LABELS,
  FALLBACK_QUICK_PRESETS,
  getCategoryHeadUnit,
  getEquipmentGroupLabel,
  resolveQuickPresetAutoPick,
} from '../utils/workflow';

interface QuickPresetsManagerProps {
  presets: QuickPreset[];
  inventory: EquipmentItem[];
  configuredCategories: EquipmentCategoryConfig[];
  sectionNumber?: string;
  defaultGroupFilter?: 'all' | HeadUnit;
  ruleWarning?: boolean;
  onSavePresets: (nextPresets: QuickPreset[]) => Promise<boolean>;
}

interface DraftSlot {
  id: string;
  mode: 'rule' | 'pinned';
  label: string;
  category: string;
  keyword: string;
  equipmentId: string;
  quantity: number;
}

interface PresetDraft {
  id: string;
  isNew: boolean;
  name: string;
  description: string;
  equipmentGroup: HeadUnit;
  enabled: boolean;
  slots: DraftSlot[];
}

function createEmptySlot(defaultCategory = ''): DraftSlot {
  return {
    id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mode: 'rule',
    label: '',
    category: defaultCategory,
    keyword: '',
    equipmentId: '',
    quantity: 1,
  };
}

export function QuickPresetsManager({
  presets,
  inventory,
  configuredCategories,
  sectionNumber,
  defaultGroupFilter = 'all',
  ruleWarning = false,
  onSavePresets,
}: QuickPresetsManagerProps) {
  const [groupFilter, setGroupFilter] = useState<'all' | HeadUnit>(defaultGroupFilter);
  const [saving, setSaving] = useState(false);
  const [editingDraft, setEditingDraft] = useState<PresetDraft | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedRule, setCopiedRule] = useState(false);

  const visibleInventory = useMemo(
    () => inventory.filter((eq) => eq.status === 'active' && !eq.isHidden),
    [inventory]
  );

  const filteredPresets = useMemo(
    () =>
      groupFilter === 'all'
        ? presets
        : presets.filter((p) => p.equipmentGroup === groupFilter),
    [presets, groupFilter]
  );

  const openCreateModal = () => {
    const initialGroup: HeadUnit = groupFilter === 'av_head' ? 'av_head' : 'media_head';
    const firstCat =
      configuredCategories.find((c) => c.headUnit === initialGroup)?.name ||
      configuredCategories[0]?.name ||
      '';
    setFormError('');
    setEditingDraft({
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isNew: true,
      name: '',
      description: '',
      equipmentGroup: initialGroup,
      enabled: true,
      slots: [createEmptySlot(firstCat)],
    });
  };

  const openEditModal = (preset: QuickPreset) => {
    setFormError('');
    setEditingDraft({
      id: preset.id,
      isNew: false,
      name: preset.name,
      description: preset.description || '',
      equipmentGroup: preset.equipmentGroup,
      enabled: preset.enabled,
      slots: preset.slots.map((s) => ({
        id: s.id,
        mode: s.equipmentId ? 'pinned' : 'rule',
        label: s.label,
        category: s.category || '',
        keyword: s.keyword || '',
        equipmentId: s.equipmentId || '',
        quantity: Math.max(1, s.quantity || 1),
      })),
    });
  };

  const handleToggleEnabled = async (presetId: string) => {
    if (saving) return;
    setSaving(true);
    try {
      const next = presets.map((p) =>
        p.id === presetId ? { ...p, enabled: !p.enabled } : p
      );
      await onSavePresets(next);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    if (saving) return;
    setSaving(true);
    try {
      const next = presets.filter((p) => p.id !== presetId);
      const ok = await onSavePresets(next);
      if (ok) {
        setConfirmDeleteId(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const ok = await onSavePresets(FALLBACK_QUICK_PRESETS);
      if (ok) {
        setConfirmReset(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraft || saving) return;

    const cleanName = editingDraft.name.trim();
    if (!cleanName) {
      setFormError('กรุณากรอกชื่อชุดอุปกรณ์ยอดนิยม');
      return;
    }

    const builtSlots: QuickPresetSlot[] = [];
    for (let i = 0; i < editingDraft.slots.length; i += 1) {
      const slot = editingDraft.slots[i];
      const qty = Math.max(1, Math.floor(slot.quantity || 1));
      if (slot.mode === 'pinned') {
        if (!slot.equipmentId) {
          setFormError(`รายการที่ ${i + 1}: กรุณาเลือกอุปกรณ์จากคลัง`);
          return;
        }
        const eq = inventory.find((item) => item.id === slot.equipmentId);
        builtSlots.push({
          id: slot.id,
          label: slot.label.trim() || eq?.name || `รายการที่ ${i + 1}`,
          equipmentId: slot.equipmentId,
          quantity: qty,
        });
      } else {
        const cleanLabel = slot.label.trim();
        const cleanCat = slot.category.trim();
        const cleanKw = slot.keyword.trim();
        if (!cleanLabel) {
          setFormError(`รายการที่ ${i + 1}: กรุณากรอกชื่อรายการที่แสดงในชุด`);
          return;
        }
        if (!cleanCat && !cleanKw) {
          setFormError(`รายการที่ ${i + 1}: กรุณาเลือกหมวดหมู่หรือระบุคำค้นหาอย่างน้อย 1 อย่าง`);
          return;
        }
        builtSlots.push({
          id: slot.id,
          label: cleanLabel,
          category: cleanCat || undefined,
          keyword: cleanKw || undefined,
          quantity: qty,
        });
      }
    }

    if (builtSlots.length === 0) {
      setFormError('กรุณาเพิ่มรายการอุปกรณ์ในชุดอย่างน้อย 1 รายการ');
      return;
    }

    const nextPreset: QuickPreset = {
      id: editingDraft.id,
      name: cleanName,
      description: editingDraft.description.trim() || undefined,
      equipmentGroup: editingDraft.equipmentGroup,
      enabled: editingDraft.enabled,
      slots: builtSlots,
    };

    const nextList = editingDraft.isNew
      ? [...presets, nextPreset]
      : presets.map((p) => (p.id === nextPreset.id ? nextPreset : p));

    setFormError('');
    setSaving(true);
    try {
      const ok = await onSavePresets(nextList);
      if (ok) {
        setEditingDraft(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyRule = () => {
    try {
      void navigator.clipboard.writeText(QUICK_PRESETS_HEAD_RULE_SNIPPET);
      setCopiedRule(true);
      window.setTimeout(() => setCopiedRule(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const modalGroupCategories = useMemo(() => {
    if (!editingDraft) return configuredCategories;
    const exact = configuredCategories.filter((c) => c.headUnit === editingDraft.equipmentGroup);
    return exact.length > 0 ? exact : configuredCategories;
  }, [editingDraft, configuredCategories]);

  const modalGroupInventory = useMemo(() => {
    if (!editingDraft) return visibleInventory;
    const exact = visibleInventory.filter(
      (eq) => getCategoryHeadUnit(eq.category, configuredCategories) === editingDraft.equipmentGroup
    );
    return exact.length > 0 ? exact : visibleInventory;
  }, [editingDraft, visibleInventory, configuredCategories]);

  return (
    <section
      data-testid="quick-presets-settings-section"
      className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden"
    >
      <div className="px-6 py-4 bg-[#F0F5FC] border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Zap className="w-4 h-4 text-[#1D63B8] shrink-0 mt-1" />
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              {sectionNumber ? `${sectionNumber}. ` : ''}จัดการชุดอุปกรณ์ยอดนิยม (Quick Presets)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              ตั้งค่าชุดอุปกรณ์แนะนำสำหรับหน้าแบบฟอร์มยืมอุปกรณ์ (ศน.ศส.01) ให้ผู้ยืมกดคลิกเดียวเลือกชิ้นที่ว่างอัตโนมัติได้
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmReset(true)}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>คืนค่าชุดเริ่มต้น</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={openCreateModal}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 text-[#36B5FF]" />
            <span>เพิ่มชุดอุปกรณ์ใหม่</span>
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {ruleWarning && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-2.5">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">
                  สิทธิ์ Firestore Rules บน Firebase Console ยังไม่อนุญาตให้หัวหน้างาน (Head) บันทึก `quickPresets`
                </div>
                <p className="text-amber-800 leading-relaxed">
                  กรุณาให้ผู้ดูแลระบบคัดลอกกฎด้านล่างไปวางแทนที่บล็อก <code className="font-mono">match /settings/system</code> ใน Firebase Console &gt; Firestore Database &gt; Rules แล้วกด Publish
                </p>
              </div>
            </div>
            <div className="relative">
              <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] overflow-x-auto font-mono">
                {QUICK_PRESETS_HEAD_RULE_SNIPPET}
              </pre>
              <button
                type="button"
                onClick={handleCopyRule}
                className="absolute top-2 right-2 px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedRule ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                <span>{copiedRule ? 'คัดลอกแล้ว' : 'คัดลอกกฎ'}</span>
              </button>
            </div>
          </div>
        )}

        {confirmReset && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
            <span>
              ยืนยันการคืนค่าชุดอุปกรณ์ยอดนิยมทั้งหมดเป็นชุดแนะนำเริ่มต้น ({FALLBACK_QUICK_PRESETS.length} ชุด) หรือไม่?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleResetDefaults()}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                ยืนยันคืนค่าเริ่มต้น
              </button>
            </div>
          </div>
        )}

        {/* Group Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 bg-[#F5F8FA] border border-slate-200/80 rounded-xl">
            {(
              [
                ['all', `ทั้งหมด (${presets.length})`],
                [
                  'media_head',
                  `กลุ่มงานสื่อ (${presets.filter((p) => p.equipmentGroup === 'media_head').length})`,
                ],
                [
                  'av_head',
                  `กลุ่มงานโสต (${presets.filter((p) => p.equipmentGroup === 'av_head').length})`,
                ],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setGroupFilter(val)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  groupFilter === val
                    ? 'bg-[#131540] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#131540]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500">
            บันทึกในเอกสารการตั้งค่าระบบ (<code className="font-mono text-[11px]">settings/system</code>) อัตโนมัติ
          </div>
        </div>

        {/* Presets Grid */}
        {filteredPresets.length === 0 ? (
          <div className="p-8 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 text-center space-y-2">
            <div className="text-sm font-semibold text-slate-700">
              ยังไม่มีชุดอุปกรณ์ยอดนิยมในกลุ่มที่เลือก
            </div>
            <p className="text-xs text-slate-500">
              กด &ldquo;เพิ่มชุดอุปกรณ์ใหม่&rdquo; หรือ &ldquo;คืนค่าชุดเริ่มต้น&rdquo; เพื่อสร้างชุดอุปกรณ์ให้ผู้ยืมใช้งาน
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPresets.map((preset) => {
              const preview = resolveQuickPresetAutoPick({
                preset,
                inventory,
                configuredCategories,
              });
              const isDeleting = confirmDeleteId === preset.id;

              return (
                <div
                  key={preset.id}
                  className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                    preset.enabled
                      ? 'bg-white border-slate-200 hover:border-sky-300'
                      : 'bg-slate-50/70 border-slate-200 opacity-75'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-display text-sm font-bold text-[#131540]">
                            {preset.name}
                          </h3>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                              preset.equipmentGroup === 'av_head'
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : 'bg-sky-50 text-[#1D63B8] border border-sky-200'
                            }`}
                          >
                            {getEquipmentGroupLabel(preset.equipmentGroup)}
                          </span>
                        </div>
                        {preset.description && (
                          <p className="text-xs text-slate-500 mt-1">{preset.description}</p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleToggleEnabled(preset.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors shrink-0 cursor-pointer disabled:opacity-60 ${
                          preset.enabled
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {preset.enabled ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'}
                      </button>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      {preset.slots.map((slot) => {
                        const pinnedEq = slot.equipmentId
                          ? inventory.find((eq) => eq.id === slot.equipmentId)
                          : null;
                        return (
                          <div
                            key={slot.id}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800">{slot.label}</span>
                              <div className="text-[11px] text-slate-500 truncate">
                                {pinnedEq
                                  ? `เจาะจง: [${pinnedEq.code}] ${pinnedEq.name}`
                                  : [
                                      slot.category ? `หมวด: ${slot.category}` : '',
                                      slot.keyword ? `คำค้น: ${slot.keyword}` : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                              </div>
                            </div>
                            <span className="text-[11px] font-bold text-[#131540] bg-white border border-slate-200 px-2 py-0.5 rounded-md tabular-nums shrink-0">
                              ×{slot.quantity}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] tabular-nums">
                      {preview.missingLabels.length === 0 ? (
                        <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          จับคู่คลังจริงพร้อมครบ ({preview.matchedLines.length}/{preset.slots.length})
                        </span>
                      ) : (
                        <span className="text-amber-700 font-medium">
                          พร้อม {preview.matchedLines.length}/{preset.slots.length} (ยังไม่พบ/ไม่ว่าง:{' '}
                          {preview.missingLabels.join(', ')})
                        </span>
                      )}
                    </div>

                    {isDeleting ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 rounded-md cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDeletePreset(preset.id)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                        >
                          ยืนยันลบ
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(preset)}
                          className="px-2.5 py-1 text-xs font-medium text-[#1D63B8] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(preset.id)}
                          aria-label={`ลบชุด ${preset.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Quick Preset Modal */}
      <AnimatePresence>
        {editingDraft && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => !saving && setEditingDraft(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden my-6"
            >
              <div className="px-6 py-4 bg-[#131540] text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Zap className="w-4 h-4 text-[#36B5FF]" />
                  <h3 className="font-display text-base font-bold">
                    {editingDraft.isNew ? 'เพิ่มชุดอุปกรณ์ยอดนิยมใหม่' : 'แก้ไขชุดอุปกรณ์ยอดนิยม'}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditingDraft(null)}
                  className="p-1.5 text-white/75 hover:text-white rounded-lg cursor-pointer"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveDraft} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                {formError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      ชื่อชุดอุปกรณ์ <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={editingDraft.name}
                      onChange={(e) =>
                        setEditingDraft({ ...editingDraft, name: e.target.value })
                      }
                      placeholder="เช่น ชุดถ่ายภาพนิ่งกิจกรรม"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      กลุ่มอุปกรณ์ / สายอนุมัติ <span className="text-red-600">*</span>
                    </label>
                    <select
                      value={editingDraft.equipmentGroup}
                      onChange={(e) =>
                        setEditingDraft({
                          ...editingDraft,
                          equipmentGroup:
                            e.target.value === 'av_head' ? 'av_head' : 'media_head',
                        })
                      }
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    >
                      <option value="media_head">{EQUIPMENT_GROUP_LABELS.media_head}</option>
                      <option value="av_head">{EQUIPMENT_GROUP_LABELS.av_head}</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      คำอธิบายสั้นๆ (ไม่บังคับ)
                    </label>
                    <input
                      type="text"
                      value={editingDraft.description}
                      onChange={(e) =>
                        setEditingDraft({ ...editingDraft, description: e.target.value })
                      }
                      placeholder="อธิบายการใช้งานของชุดนี้เพื่อให้ผู้ยืมเลือกได้ง่ายขึ้น"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D63B8]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editingDraft.enabled}
                    onChange={(e) =>
                      setEditingDraft({ ...editingDraft, enabled: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-slate-300 text-[#009EF7]"
                  />
                  <span>เปิดแสดงชุดนี้ในหน้าแบบฟอร์มยืมอุปกรณ์ (ศน.ศส.01)</span>
                </label>

                {/* Slots List */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#131540]">
                        รายการอุปกรณ์ในชุด (Slots) · {editingDraft.slots.length} รายการ
                      </div>
                      <p className="text-[11px] text-slate-500">
                        เลือกระบุจากหมวดหมู่/คำค้นหา (ระบบจะหยิบชิ้นที่ว่างให้อัตโนมัติ) หรือผูกกับอุปกรณ์เจาะจงจากคลังจริง
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingDraft({
                          ...editingDraft,
                          slots: [
                            ...editingDraft.slots,
                            createEmptySlot(modalGroupCategories[0]?.name || ''),
                          ],
                        })
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-[#1D63B8] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>เพิ่มรายการ</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {editingDraft.slots.map((slot, idx) => (
                      <div
                        key={slot.id}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#131540]">
                            รายการที่ {idx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            <div className="inline-flex p-0.5 bg-white border border-slate-200 rounded-lg text-[11px]">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id
                                        ? { ...s, mode: 'rule', equipmentId: '' }
                                        : s
                                    ),
                                  })
                                }
                                className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                                  slot.mode === 'rule'
                                    ? 'bg-[#131540] text-white'
                                    : 'text-slate-600'
                                }`}
                              >
                                หมวดหมู่/คำค้นหา (อัตโนมัติ)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id ? { ...s, mode: 'pinned' } : s
                                    ),
                                  })
                                }
                                className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                                  slot.mode === 'pinned'
                                    ? 'bg-[#131540] text-white'
                                    : 'text-slate-600'
                                }`}
                              >
                                เจาะจงอุปกรณ์จากคลัง
                              </button>
                            </div>
                            {editingDraft.slots.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.filter((s) => s.id !== slot.id),
                                  })
                                }
                                aria-label={`ลบรายการที่ ${idx + 1}`}
                                className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {slot.mode === 'pinned' ? (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <div className="sm:col-span-6">
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                เลือกอุปกรณ์จากคลังจริง
                              </label>
                              <select
                                value={slot.equipmentId}
                                onChange={(e) => {
                                  const picked = inventory.find((eq) => eq.id === e.target.value);
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id
                                        ? {
                                            ...s,
                                            equipmentId: e.target.value,
                                            label: s.label || picked?.name || '',
                                          }
                                        : s
                                    ),
                                  });
                                }}
                                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                              >
                                <option value="">-- เลือกอุปกรณ์ --</option>
                                {modalGroupInventory.map((eq) => (
                                  <option key={eq.id} value={eq.id}>
                                    [{eq.code}] {eq.name} (ว่าง {eq.availableQty}/{eq.totalQty})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-4">
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                ชื่อแสดงในชุด
                              </label>
                              <input
                                type="text"
                                value={slot.label}
                                onChange={(e) =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id ? { ...s, label: e.target.value } : s
                                    ),
                                  })
                                }
                                placeholder="เช่น กล้อง Sony A6400"
                                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                จำนวน
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={99}
                                value={slot.quantity}
                                onChange={(e) =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id
                                        ? {
                                            ...s,
                                            quantity: Math.max(
                                              1,
                                              Number.parseInt(e.target.value || '1', 10)
                                            ),
                                          }
                                        : s
                                    ),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white tabular-nums"
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <div className="sm:col-span-4">
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                ชื่อแสดงในชุด <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="text"
                                value={slot.label}
                                onChange={(e) =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id ? { ...s, label: e.target.value } : s
                                    ),
                                  })
                                }
                                placeholder="เช่น กล้องถ่ายภาพ"
                                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                หมวดหมู่อุปกรณ์
                              </label>
                              <select
                                value={slot.category}
                                onChange={(e) =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id ? { ...s, category: e.target.value } : s
                                    ),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                              >
                                <option value="">ทุกหมวดในกลุ่ม</option>
                                {configuredCategories.map((cat) => (
                                  <option key={cat.id} value={cat.name}>
                                    {cat.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                คำค้นหา/ชื่อรุ่น (คั่นด้วย /)
                              </label>
                              <input
                                type="text"
                                value={slot.keyword}
                                onChange={(e) =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id ? { ...s, keyword: e.target.value } : s
                                    ),
                                  })
                                }
                                placeholder="เช่น กล้อง/Sony/Canon"
                                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                จำนวน
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={99}
                                value={slot.quantity}
                                onChange={(e) =>
                                  setEditingDraft({
                                    ...editingDraft,
                                    slots: editingDraft.slots.map((s) =>
                                      s.id === slot.id
                                        ? {
                                            ...s,
                                            quantity: Math.max(
                                              1,
                                              Number.parseInt(e.target.value || '1', 10)
                                            ),
                                          }
                                        : s
                                    ),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white tabular-nums"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setEditingDraft(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-60 text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{saving ? 'กำลังบันทึก...' : 'บันทึกชุดอุปกรณ์'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
