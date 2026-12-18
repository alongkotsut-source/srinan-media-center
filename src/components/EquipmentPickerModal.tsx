import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Boxes, Check, PackageCheck, Search, X } from 'lucide-react';
import type { EquipmentCategoryConfig, EquipmentItem, HeadUnit } from '../types';
import { filterEquipmentForPicker, getEquipmentGroupLabel } from '../utils/workflow';

interface EquipmentPickerModalProps {
  isOpen: boolean;
  inventory: EquipmentItem[];
  equipmentGroup: HeadUnit;
  configuredCategories: EquipmentCategoryConfig[];
  alreadySelectedIds: string[];
  mode?: 'add' | 'replace';
  replacingItemId?: string;
  onConfirmAdd: (selectedItems: EquipmentItem[]) => void;
  onReplaceItem?: (item: EquipmentItem) => void;
  onClose: () => void;
}

export function EquipmentPickerModal({
  isOpen,
  inventory,
  equipmentGroup,
  configuredCategories,
  alreadySelectedIds,
  mode = 'add',
  replacingItemId,
  onConfirmAdd,
  onReplaceItem,
  onClose,
}: EquipmentPickerModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setSelectedCategory('all');
    setAvailableOnly(true);
    setCheckedIds(mode === 'replace' && replacingItemId ? [replacingItemId] : []);

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 80);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, equipmentGroup, mode, replacingItemId, onClose]);

  const pickerState = useMemo(
    () =>
      filterEquipmentForPicker({
        inventory,
        equipmentGroup,
        configuredCategories,
        availableOnly,
        selectedCategory,
        searchQuery,
      }),
    [
      inventory,
      equipmentGroup,
      configuredCategories,
      availableOnly,
      selectedCategory,
      searchQuery,
    ]
  );

  const alreadySelectedSet = useMemo(() => {
    const set = new Set(alreadySelectedIds);
    if (mode === 'replace' && replacingItemId) {
      set.delete(replacingItemId);
    }
    return set;
  }, [alreadySelectedIds, mode, replacingItemId]);

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds]);

  const toggleItemSelection = (item: EquipmentItem) => {
    if (item.availableQty <= 0) return;
    if (alreadySelectedSet.has(item.id)) return;

    if (mode === 'replace') {
      setCheckedIds([item.id]);
      return;
    }

    setCheckedIds((prev) =>
      prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
    );
  };

  const handleConfirm = () => {
    if (checkedIds.length === 0) return;
    const selectedItems = pickerState.groupItems.filter((item) => checkedSet.has(item.id));
    if (selectedItems.length === 0) return;

    if (mode === 'replace' && onReplaceItem) {
      onReplaceItem(selectedItems[0]);
      onClose();
      return;
    }

    onConfirmAdd(selectedItems);
    onClose();
  };

  const selectedReplaceItem =
    mode === 'replace' && checkedIds[0]
      ? pickerState.groupItems.find((eq) => eq.id === checkedIds[0])
      : undefined;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="equipment-picker-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          role="dialog"
          aria-modal="true"
          aria-label="หน้าต่างเลือกอุปกรณ์จากคลัง"
          data-testid="equipment-picker-modal"
          className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            key="equipment-picker-card"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="bg-white w-full sm:max-w-3xl h-[90vh] sm:h-auto sm:max-h-[86vh] rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 bg-[#131540] text-white flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-sky-200">
                  <Boxes className="w-3.5 h-3.5 shrink-0" />
                  <span>เลือกอุปกรณ์จากคลังระบบ</span>
                  <span className="px-2 py-0.5 rounded-md bg-white/15 text-white font-semibold">
                    {getEquipmentGroupLabel(equipmentGroup)}
                  </span>
                </div>
                <h2 className="font-display text-base sm:text-lg font-bold mt-1">
                  {mode === 'replace'
                    ? 'เปลี่ยนรายการอุปกรณ์ที่เลือก'
                    : 'เลือกอุปกรณ์ที่ต้องการขอยืม (เลือกได้หลายรายการ)'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่างเลือกอุปกรณ์"
                className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search, Availability Toggle & Category Pills */}
            <div className="px-5 sm:px-6 py-3.5 bg-[#F8FAFC] border-b border-slate-200 space-y-3 shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="ค้นหาอุปกรณ์จากชื่อ รหัสครุภัณฑ์ หรือหมวดหมู่"
                    data-testid="equipment-picker-search"
                    placeholder="พิมพ์ค้นหาชื่อรุ่น (เช่น Sony, Memory), รหัสครุภัณฑ์ (ศส.001) หรือหมวดหมู่..."
                    className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="ล้างคำค้นหา"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Availability Toggle */}
                <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 bg-white sm:bg-transparent px-3 py-2 sm:p-0 rounded-xl border border-slate-200 sm:border-0">
                  <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
                    แสดงเฉพาะที่ว่างอยู่
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={availableOnly}
                    aria-label="แสดงเฉพาะที่ว่างอยู่"
                    data-testid="equipment-picker-available-toggle"
                    onClick={() => setAvailableOnly((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#009EF7] ${
                      availableOnly ? 'bg-[#009EF7]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
                        availableOnly ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {!pickerState.hasExactGroupItems && pickerState.groupItems.length > 0 && (
                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                  ยังไม่มีรายการอุปกรณ์ในหมวดหมู่ของ {getEquipmentGroupLabel(equipmentGroup)} โดยตรง จึงแสดงรายการอุปกรณ์ทั้งหมดที่มีในคลังให้เลือกใช้งาน
                </div>
              )}

              {/* Category Filter Pills */}
              <div
                role="tablist"
                aria-label="กรองตามหมวดหมู่อุปกรณ์"
                className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === 'all'}
                  onClick={() => setSelectedCategory('all')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-all duration-150 cursor-pointer shrink-0 ${
                    selectedCategory === 'all'
                      ? 'bg-[#131540] text-white border-[#131540] shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  ทั้งหมด ({pickerState.availabilityScopedItems.length})
                </button>
                {pickerState.categories.map((cat) => {
                  const isActive = selectedCategory === cat.name;
                  return (
                    <button
                      key={cat.name}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedCategory(cat.name)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-all duration-150 cursor-pointer shrink-0 ${
                        isActive
                          ? 'bg-[#009EF7] text-white border-[#009EF7] shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {cat.name} ({cat.count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Equipment List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 bg-white">
              {pickerState.filteredItems.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2">
                  <Boxes className="w-10 h-10 text-slate-300 mx-auto" />
                  <div className="text-sm font-semibold text-slate-700">
                    ไม่พบรายการอุปกรณ์ตามเงื่อนไขที่เลือก
                  </div>
                  <p className="text-xs text-slate-500">
                    {availableOnly
                      ? 'ลองล้างคำค้นหา เปลี่ยนหมวดหมู่ หรือปิดสวิตช์ "แสดงเฉพาะที่ว่างอยู่" เพื่อดูรายการทั้งหมด'
                      : 'ลองล้างคำค้นหา หรือเลือกหมวดหมู่อื่น'}
                  </p>
                  {availableOnly && (
                    <button
                      type="button"
                      onClick={() => setAvailableOnly(false)}
                      className="mt-2 px-3.5 py-1.5 text-xs font-semibold text-[#1D63B8] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg cursor-pointer"
                    >
                      แสดงอุปกรณ์ที่ถูกยืมหมดแล้วด้วย
                    </button>
                  )}
                </div>
              ) : (
                pickerState.filteredItems.map((item) => {
                  const isOutOfStock = item.availableQty <= 0;
                  const isAlreadySelected = alreadySelectedSet.has(item.id);
                  const isChecked = checkedSet.has(item.id);
                  const isDisabled = isOutOfStock || isAlreadySelected;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => toggleItemSelection(item)}
                      data-testid={`picker-item-${item.id}`}
                      aria-pressed={isChecked}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all duration-150 flex items-start sm:items-center justify-between gap-3 ${
                        isOutOfStock
                          ? 'bg-slate-50/90 border-slate-200 opacity-55 cursor-not-allowed'
                          : isAlreadySelected
                          ? 'bg-emerald-50/50 border-emerald-200 cursor-not-allowed'
                          : isChecked
                          ? 'bg-[#F1FAFF] border-[#009EF7] ring-2 ring-[#009EF7]/20 cursor-pointer'
                          : 'bg-white border-slate-200 hover:border-[#009EF7]/60 hover:bg-slate-50/60 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        {/* Selection Indicator */}
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 sm:mt-0 w-5 h-5 ${
                            mode === 'replace' ? 'rounded-full' : 'rounded-md'
                          } border flex items-center justify-center shrink-0 transition-colors ${
                            isAlreadySelected
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : isChecked
                              ? 'bg-[#009EF7] border-[#009EF7] text-white'
                              : isOutOfStock
                              ? 'bg-slate-100 border-slate-300'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {(isChecked || isAlreadySelected) && <Check className="w-3.5 h-3.5" />}
                        </span>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#131540]/8 text-[#131540] border border-[#131540]/15 tabular-nums">
                              {item.code}
                            </span>
                            <span className="text-xs font-medium text-slate-500 truncate">
                              {item.category}
                            </span>
                          </div>
                          <div className="font-semibold text-sm text-[#131540] leading-snug">
                            {item.name}
                          </div>
                        </div>
                      </div>

                      {/* Right Status & Stock Badge */}
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isAlreadySelected ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>เลือกแล้ว</span>
                          </span>
                        ) : isOutOfStock ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 border border-rose-200">
                            ถูกยืมหมดแล้ว
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums border ${
                              item.availableQty <= 1
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            คงเหลือ {item.availableQty}/{item.totalQty} {item.unit}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Sticky Footer */}
            <div className="px-5 sm:px-6 py-3.5 bg-[#F8FAFC] border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-center justify-between sm:justify-start gap-3 text-xs sm:text-sm">
                {mode === 'replace' ? (
                  <span className="text-slate-700 font-medium truncate">
                    {selectedReplaceItem
                      ? `เปลี่ยนเป็น: ${selectedReplaceItem.name}`
                      : 'เลือกอุปกรณ์ 1 รายการที่ต้องการเปลี่ยน'}
                  </span>
                ) : (
                  <>
                    <span
                      data-testid="equipment-picker-selected-count"
                      className="font-semibold text-[#131540] tabular-nums"
                    >
                      {checkedIds.length > 0
                        ? `เลือกไว้ ${checkedIds.length} รายการ`
                        : 'ยังไม่ได้เลือกรายการเพิ่มเติม'}
                    </span>
                    {checkedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCheckedIds([])}
                        className="text-xs font-medium text-slate-500 hover:text-red-600 underline underline-offset-2 cursor-pointer"
                      >
                        ล้างที่เลือก
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={checkedIds.length === 0}
                  onClick={handleConfirm}
                  data-testid="equipment-picker-confirm"
                  className="px-4 py-2 text-xs sm:text-sm font-semibold bg-[#131540] hover:bg-[#1E2258] disabled:opacity-45 disabled:cursor-not-allowed text-white rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#36B5FF]" />
                  <span>
                    {mode === 'replace'
                      ? 'ยืนยันเปลี่ยนอุปกรณ์'
                      : checkedIds.length > 0
                      ? `เพิ่มลงรายการยืม (${checkedIds.length})`
                      : 'เพิ่มลงรายการยืม'}
                  </span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
