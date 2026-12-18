import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Clock,
  History,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import type {
  EquipmentItem,
  EquipmentRequest,
  ServiceRequest,
  StudioRequest,
  SystemSettings,
} from '../types';
import {
  formatThaiDate,
  formatThaiDateTime,
  formatTimeRange,
  getCategoryHeadUnit,
  getCurrentEquipmentBorrowers,
  getEquipmentBorrowHistory,
  getEquipmentGroupLabel,
  getStatusLabel,
  getStudioLiveStatus,
  getStudioSlots,
  isEquipmentOverdue,
  isRequestCompletedOrPast,
  paginateItems,
  resolveEquipmentCategories,
} from '../utils/workflow';
import { PaginationBar } from './PaginationBar';

interface InventoryViewProps {
  inventory: EquipmentItem[];
  requests: ServiceRequest[];
  settings?: SystemSettings;
  onAddEquipment: (item: Omit<EquipmentItem, 'id'>) => void;
  onUpdateEquipment: (id: string, patch: Partial<EquipmentItem>) => void;
  onDeleteEquipment: (id: string) => void;
  onPrintRequest: (request: ServiceRequest) => void;
}

export function InventoryView({
  inventory,
  requests,
  settings,
  onAddEquipment,
  onUpdateEquipment,
  onDeleteEquipment,
  onPrintRequest,
}: InventoryViewProps) {
  const configuredCategories = useMemo(
    () => resolveEquipmentCategories(settings),
    [settings]
  );
  const categoryOptions = useMemo(() => {
    const names = configuredCategories.map((c) => c.name);
    for (const item of inventory) {
      if (item.category && !names.includes(item.category)) {
        names.push(item.category);
      }
    }
    return names;
  }, [configuredCategories, inventory]);

  const [subTab, setSubTab] = useState<'equipment' | 'equipment-history' | 'studio'>('equipment');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState(() => configuredCategories[0]?.name || 'กล้องถ่ายภาพและวิดีโอ');
  const [totalQty, setTotalQty] = useState(2);
  const [unit, setUnit] = useState('ชุด');
  const [formError, setFormError] = useState('');

  // History modal for selected equipment (with pagination)
  const [historyItem, setHistoryItem] = useState<EquipmentItem | null>(null);
  const [modalHistoryPage, setModalHistoryPage] = useState(1);
  const [modalHistoryPageSize, setModalHistoryPageSize] = useState(5);

  // Full Equipment Borrow History tab filters & pagination
  const [eqHistorySearch, setEqHistorySearch] = useState('');
  const [eqHistoryStatusFilter, setEqHistoryStatusFilter] = useState<
    'all' | 'pending' | 'borrowed' | 'overdue' | 'returned' | 'rejected'
  >('all');
  const [eqHistoryPage, setEqHistoryPage] = useState(1);
  const [eqHistoryPageSize, setEqHistoryPageSize] = useState(5);

  // Studio history pagination
  const [studioPage, setStudioPage] = useState(1);
  const [studioPageSize, setStudioPageSize] = useState(10);

  const now = useMemo(() => new Date(), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q && !`${item.code} ${item.name} ${item.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [inventory, search, categoryFilter]);

  const allEquipmentHistory = useMemo(() => {
    return requests
      .filter((r): r is EquipmentRequest => r.type === 'equipment')
      .sort((a, b) => b.borrowDateTime.localeCompare(a.borrowDateTime));
  }, [requests]);

  const filteredEquipmentHistory = useMemo(() => {
    const q = eqHistorySearch.trim().toLowerCase();
    return allEquipmentHistory.filter((req) => {
      const overdue = isEquipmentOverdue(req, now);
      if (eqHistoryStatusFilter === 'pending') {
        if (req.status !== 'pending_staff' && req.status !== 'pending_head') return false;
      } else if (eqHistoryStatusFilter === 'borrowed') {
        if (
          req.status !== 'borrowed' &&
          req.status !== 'return_pending_staff' &&
          req.status !== 'return_pending_head'
        ) {
          return false;
        }
      } else if (eqHistoryStatusFilter === 'overdue') {
        if (!overdue) return false;
      } else if (eqHistoryStatusFilter === 'returned') {
        if (req.status !== 'returned') return false;
      } else if (eqHistoryStatusFilter === 'rejected') {
        if (req.status !== 'rejected') return false;
      }

      if (q) {
        const itemsText = req.items.map((it) => it.equipmentName).join(' ');
        const haystack =
          `${req.docNumber} ${req.requester.fullName} ${req.requester.department ?? ''} ${req.requester.grade ?? ''} ${req.purpose} ${itemsText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allEquipmentHistory, eqHistorySearch, eqHistoryStatusFilter, now]);

  const paginatedEquipmentHistory = useMemo(
    () => paginateItems(filteredEquipmentHistory, eqHistoryPage, eqHistoryPageSize),
    [filteredEquipmentHistory, eqHistoryPage, eqHistoryPageSize]
  );

  const studioLive = useMemo(() => getStudioLiveStatus(requests, now), [requests, now]);

  const studioHistory = useMemo(() => {
    return requests
      .filter((r): r is StudioRequest => r.type === 'studio')
      .sort((a, b) => b.startDateTime.localeCompare(a.startDateTime));
  }, [requests]);

  const paginatedStudio = useMemo(
    () => paginateItems(studioHistory, studioPage, studioPageSize),
    [studioHistory, studioPage, studioPageSize]
  );

  const selectedHistoryRecords = useMemo(() => {
    if (!historyItem) return [];
    return getEquipmentBorrowHistory(historyItem.id, requests, now);
  }, [historyItem, requests, now]);

  const paginatedModalHistory = useMemo(
    () => paginateItems(selectedHistoryRecords, modalHistoryPage, modalHistoryPageSize),
    [selectedHistoryRecords, modalHistoryPage, modalHistoryPageSize]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      setFormError('กรุณากรอกรหัสอุปกรณ์และชื่ออุปกรณ์ให้ครบถ้วน');
      return;
    }
    onAddEquipment({
      code: code.trim(),
      name: name.trim(),
      category,
      totalQty: Math.max(1, totalQty),
      availableQty: Math.max(1, totalQty),
      unit: unit.trim() || 'ชุด',
      status: 'active',
    });
    setCode('');
    setName('');
    setTotalQty(2);
    setUnit('ชุด');
    setFormError('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#1D63B8]">
            สำหรับเจ้าหน้าที่ หัวหน้างาน และผู้ดูแลระบบ
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F294A] mt-0.5">
            คลังอุปกรณ์สื่อฯ และสถานะห้องสตูดิโอ
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            ตรวจสอบสถานะว่างหรือผู้ที่กำลังยืม/ใช้งานปัจจุบัน พร้อมดูประวัติการยืม-คืนและใช้ห้องย้อนหลังทั้งหมด
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div
            role="tablist"
            aria-label="เลือกดูคลังอุปกรณ์ ประวัติการยืมอุปกรณ์ หรือห้องสตูดิโอ"
            className="inline-flex flex-wrap p-1 bg-slate-100 border border-slate-200 rounded-xl gap-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'equipment'}
              onClick={() => setSubTab('equipment')}
              className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                subTab === 'equipment' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subTab === 'equipment' && (
                <motion.span
                  layoutId="inventorySubTab"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 bg-[#131540] rounded-lg shadow-2xs"
                  aria-hidden="true"
                />
              )}
              <Boxes className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">คลังอุปกรณ์ ({inventory.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="tab-equipment-history"
              aria-selected={subTab === 'equipment-history'}
              onClick={() => setSubTab('equipment-history')}
              className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                subTab === 'equipment-history'
                  ? 'text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subTab === 'equipment-history' && (
                <motion.span
                  layoutId="inventorySubTab"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 bg-[#009EF7] rounded-lg shadow-2xs"
                  aria-hidden="true"
                />
              )}
              <History className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">
                ประวัติการยืมอุปกรณ์ ({allEquipmentHistory.length})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'studio'}
              onClick={() => setSubTab('studio')}
              className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                subTab === 'studio' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {subTab === 'studio' && (
                <motion.span
                  layoutId="inventorySubTab"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 bg-[#1D63B8] rounded-lg shadow-2xs"
                  aria-hidden="true"
                />
              )}
              <Video className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">ห้องสตูดิโอ ({studioHistory.length})</span>
            </button>
          </div>

          {subTab === 'equipment' && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-xl hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4 text-[#36B5FF]" />
              <span>{showAddForm ? 'ปิดฟอร์ม' : 'เพิ่มอุปกรณ์ใหม่'}</span>
            </button>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {subTab === 'equipment' ? (
          <motion.div
            key="equipment"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="space-y-6"
          >
            <AnimatePresence initial={false}>
              {showAddForm && (
                <motion.form
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  onSubmit={handleCreate}
                  className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 space-y-4"
                >
              <h2 className="font-display text-base font-semibold text-[#131540]">
                เพิ่มรายการอุปกรณ์เข้าคลัง
              </h2>
              {formError && (
                <p role="alert" className="text-xs text-red-600 font-medium">
                  {formError}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label htmlFor="inv-code" className="block text-xs font-medium text-slate-700 mb-1">
                    รหัสอุปกรณ์
                  </label>
                  <input
                    id="inv-code"
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="เช่น ศส-ก-020"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="inv-name" className="block text-xs font-medium text-slate-700 mb-1">
                    ชื่ออุปกรณ์
                  </label>
                  <input
                    id="inv-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="เช่น กล้องบันทึกภาพ Canon EOS R50"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="inv-cat" className="block text-xs font-medium text-slate-700 mb-1">
                    หมวดหมู่
                  </label>
                  <select
                    id="inv-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {configuredCategories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({getEquipmentGroupLabel(c.headUnit)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="inv-qty" className="block text-xs font-medium text-slate-700 mb-1">
                      จำนวน
                    </label>
                    <input
                      id="inv-qty"
                      type="number"
                      min={1}
                      value={totalQty}
                      onChange={(e) =>
                        setTotalQty(Math.max(1, Number.parseInt(e.target.value || '1', 10)))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-unit" className="block text-xs font-medium text-slate-700 mb-1">
                      หน่วยนับ
                    </label>
                    <input
                      id="inv-unit"
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#1D63B8] hover:bg-[#164E94] text-white rounded-lg hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 cursor-pointer"
                >
                  บันทึกรายการเข้าคลัง
                </button>
              </div>
                </motion.form>
              )}
            </AnimatePresence>

          {/* Filter Row */}
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="ค้นหาอุปกรณ์"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหารหัสหรือชื่ออุปกรณ์..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
              />
            </div>
            <select
              aria-label="กรองตามหมวดหมู่"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
            >
              <option value="all">ทุกหมวดหมู่</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Equipment Inventory Table with Current Borrower & History */}
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F9FAFB] text-slate-600 text-xs border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">รหัสอุปกรณ์</th>
                    <th className="py-3 px-4 font-semibold">ชื่อรายการและหมวดหมู่</th>
                    <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">
                      คงเหลือ / ทั้งหมด
                    </th>
                    <th className="py-3 px-4 font-semibold">สถานะปัจจุบัน / ผู้ยืมปัจจุบัน</th>
                    <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((item) => {
                    const currentBorrowers = getCurrentEquipmentBorrowers(item.id, requests, now);
                    const totalHistoryCount = getEquipmentBorrowHistory(
                      item.id,
                      requests,
                      now
                    ).length;
                    const itemGroup = getCategoryHeadUnit(item.category, configuredCategories);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors duration-150">
                        <td className="py-3 px-4 font-semibold text-[#0F294A] tabular-nums whitespace-nowrap align-top">
                          {item.code}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="font-medium text-slate-900">{item.name}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-xs text-slate-500">{item.category}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                itemGroup === 'av_head'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-sky-50 text-[#1D63B8] border border-sky-200'
                              }`}
                            >
                              {getEquipmentGroupLabel(itemGroup)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap align-top">
                          <span
                            className={`font-semibold ${
                              item.availableQty === 0 ? 'text-red-600' : 'text-[#0F294A]'
                            }`}
                          >
                            {item.availableQty}
                          </span>{' '}
                          <span className="text-slate-500">
                            / {item.totalQty} {item.unit}
                          </span>
                        </td>
                        <td className="py-3 px-4 align-top">
                          {item.status === 'maintenance' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                              <Wrench className="w-3.5 h-3.5" />
                              อยู่ระหว่างซ่อมบำรุง
                            </span>
                          ) : currentBorrowers.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              ว่างพร้อมใช้งานทั้งหมด
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <div className="text-xs font-semibold text-[#1D63B8]">
                                {item.availableQty > 0
                                  ? `ว่าง ${item.availableQty} ${item.unit} · กำลังถูกยืม:`
                                  : 'ถูกยืมครบทุกชิ้น:'}
                              </div>
                              {currentBorrowers.map((b) => (
                                <div
                                  key={b.requestId}
                                  className="text-xs text-slate-700 flex flex-wrap items-center gap-1.5"
                                >
                                  <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="font-medium text-slate-900">
                                    {b.borrowerName}
                                  </span>
                                  <span className="text-slate-500 tabular-nums">
                                    ({b.quantity} {item.unit} · คืน {formatThaiDate(b.returnDateTime)})
                                  </span>
                                  {b.overdue && (
                                    <span className="text-red-600 font-semibold">· เกินกำหนด</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5 align-top">
                          <button
                            type="button"
                            onClick={() => {
                              setHistoryItem(item);
                              setModalHistoryPage(1);
                            }}
                            aria-label={`ดูประวัติการยืม ${item.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1D63B8] bg-sky-50/70 hover:bg-sky-100 border border-sky-200 rounded-md hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>ประวัติ ({totalHistoryCount})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEquipment(item.id, {
                                status: item.status === 'active' ? 'maintenance' : 'active',
                              })
                            }
                            aria-label={`เปลี่ยนสถานะ ${item.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-md hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>{item.status === 'active' ? 'แจ้งซ่อม' : 'เปิดใช้งาน'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEquipment(item.id)}
                            aria-label={`ลบอุปกรณ์ ${item.name}`}
                            className="inline-flex items-center p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors duration-150 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      ) : subTab === 'equipment-history' ? (
        /* Full Paginated Equipment Borrow History Tab */
        <motion.div
          key="equipment-history"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="space-y-4"
        >
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="ค้นหาประวัติการยืมอุปกรณ์"
                value={eqHistorySearch}
                onChange={(e) => {
                  setEqHistorySearch(e.target.value);
                  setEqHistoryPage(1);
                }}
                placeholder="ค้นหาเลขที่เอกสาร ชื่อผู้ยืม หรืออุปกรณ์..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
              />
            </div>

            <select
              aria-label="กรองสถานะประวัติการยืมอุปกรณ์"
              value={eqHistoryStatusFilter}
              onChange={(e) => {
                setEqHistoryStatusFilter(
                  e.target.value as
                    | 'all'
                    | 'pending'
                    | 'borrowed'
                    | 'overdue'
                    | 'returned'
                    | 'rejected'
                );
                setEqHistoryPage(1);
              }}
              className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:outline-none focus:ring-2 focus:ring-[#009EF7] cursor-pointer"
            >
              <option value="all">ทุกสถานะ ({allEquipmentHistory.length})</option>
              <option value="pending">รอตรวจสอบ / รออนุมัติ</option>
              <option value="borrowed">กำลังยืมใช้งาน / รอตรวจรับคืน</option>
              <option value="overdue">เกินกำหนดคืน</option>
              <option value="returned">คืนเรียบร้อยแล้ว</option>
              <option value="rejected">ไม่อนุญาต</option>
            </select>
          </div>

          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#009EF7]" />
                <h2 className="font-display text-base font-semibold text-[#131540]">
                  ประวัติการยืม-คืนอุปกรณ์ทั้งหมด
                </h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                ทั้งหมด {filteredEquipmentHistory.length} รายการ
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F9FAFB] text-slate-600 text-xs border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">เลขที่เอกสาร</th>
                    <th className="py-3 px-4 font-semibold">รายการอุปกรณ์ที่ยืม / วัตถุประสงค์</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">ผู้ยืม</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">ช่วงเวลายืม – คืน</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">สถานะ</th>
                    <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paginatedEquipmentHistory.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                        ไม่พบประวัติการยืมอุปกรณ์ตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  ) : (
                    paginatedEquipmentHistory.items.map((req) => {
                      const overdue = isEquipmentOverdue(req, now);
                      const completedOrPast = !overdue && isRequestCompletedOrPast(req, now);
                      return (
                        <tr
                          key={req.id}
                          data-testid="equipment-history-row"
                          data-completed-past={completedOrPast ? 'true' : 'false'}
                          className={`transition-opacity ${
                            completedOrPast
                              ? 'bg-slate-50/75 opacity-60 hover:opacity-95'
                              : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <div
                              className={`font-semibold tabular-nums ${
                                completedOrPast ? 'text-slate-500' : 'text-[#131540]'
                              }`}
                            >
                              {req.docNumber}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              ปีการศึกษา {req.academicYear}
                            </div>
                          </td>
                          <td className="py-3 px-4 align-top">
                            <div className="space-y-0.5">
                              {req.items.map((it) => (
                                <div
                                  key={it.equipmentId}
                                  className={`text-xs font-medium ${
                                    completedOrPast ? 'text-slate-600' : 'text-slate-900'
                                  }`}
                                >
                                  {it.equipmentName}{' '}
                                  <span className="text-slate-500 tabular-nums">
                                    × {it.quantity} {it.unit}
                                  </span>
                                </div>
                              ))}
                            </div>
                            <div className="text-xs text-slate-500 mt-1 line-clamp-1">
                              {req.purpose}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <div className={completedOrPast ? 'text-slate-600' : 'text-slate-900 font-medium'}>
                              {req.requester.fullName}
                            </div>
                            <div className="text-xs text-slate-500">
                              {req.requester.type === 'teacher'
                                ? req.requester.department || 'ครู/บุคลากร'
                                : `นักเรียน ${req.requester.grade || '-'}`}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 tabular-nums align-top whitespace-nowrap">
                            <div>ยืม: {formatThaiDateTime(req.borrowDateTime)}</div>
                            <div className={overdue ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                              คืน: {formatThaiDateTime(req.returnDateTime)}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <span
                              className={`text-xs font-semibold inline-flex items-center gap-1 ${
                                overdue
                                  ? 'text-red-600'
                                  : completedOrPast
                                  ? 'text-slate-500'
                                  : req.status === 'returned'
                                  ? 'text-emerald-700'
                                  : req.status === 'rejected'
                                  ? 'text-red-600'
                                  : req.status === 'borrowed'
                                  ? 'text-[#009EF7]'
                                  : 'text-amber-700'
                              }`}
                            >
                              {overdue && <AlertTriangle className="w-3.5 h-3.5" />}
                              {overdue ? 'เกินกำหนดคืน' : getStatusLabel(req.status)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                            <button
                              type="button"
                              onClick={() => onPrintRequest(req)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-[#131540] border border-slate-200 rounded-lg bg-white hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredEquipmentHistory.length > 0 && (
              <div className="p-4 border-t border-slate-100 bg-[#FAFCFE]">
                <PaginationBar
                  label="แบ่งหน้าประวัติการยืมอุปกรณ์"
                  currentPage={paginatedEquipmentHistory.currentPage}
                  totalPages={paginatedEquipmentHistory.totalPages}
                  totalItems={paginatedEquipmentHistory.totalItems}
                  startIndex={paginatedEquipmentHistory.startIndex}
                  endIndex={paginatedEquipmentHistory.endIndex}
                  pageSize={eqHistoryPageSize}
                  onPageChange={setEqHistoryPage}
                  onPageSizeChange={(nextSize) => {
                    setEqHistoryPageSize(nextSize);
                    setEqHistoryPage(1);
                  }}
                />
              </div>
            )}
          </section>
        </motion.div>
      ) : (
        /* Studio Room Live Status & Usage History Tab */
        <motion.div
          key="studio"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="space-y-5"
        >
          {/* Live Studio Status Card */}
          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-[#1D63B8]" />
                <h2 className="font-display text-base font-semibold text-[#0F294A]">
                  สถานะห้องสตูดิโอ ณ ปัจจุบัน
                </h2>
              </div>
              <span
                className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                  studioLive.inUseNow ? 'text-amber-800' : 'text-emerald-700'
                }`}
              >
                {studioLive.inUseNow ? (
                  <>
                    <Clock className="w-4 h-4" />
                    กำลังถูกใช้งานอยู่
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    ว่างพร้อมใช้งาน
                  </>
                )}
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-2">
                  การใช้งานในขณะนี้
                </div>
                {studioLive.inUseNow && studioLive.activeBooking && studioLive.activeSlot ? (
                  <div className="p-4 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1.5 text-sm">
                    <div className="font-semibold text-[#0F294A]">
                      {studioLive.activeBooking.activityName}
                    </div>
                    <div className="text-xs text-slate-700">
                      ผู้ขอใช้: <strong>{studioLive.activeBooking.requester.fullName}</strong> (
                      {studioLive.activeBooking.docNumber})
                    </div>
                    <div className="text-xs text-amber-900 font-medium tabular-nums">
                      เวลา{' '}
                      {formatTimeRange(
                        studioLive.activeSlot.startDateTime,
                        studioLive.activeSlot.endDateTime
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-200 text-sm text-emerald-900">
                    ขณะนี้ไม่มีผู้กำลังใช้งานห้องสตูดิโอ ห้องพร้อมเปิดให้บริการ
                  </div>
                )}
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-500 mb-2">
                  คิวที่อนุมัติแล้วในวันนี้ (ที่กำลังจะมาถึง)
                </div>
                {studioLive.upcomingToday.length === 0 ? (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
                    ไม่มีคิวห้องสตูดิโอเพิ่มเติมในช่วงเวลาที่เหลือของวันนี้
                  </div>
                ) : (
                  <div className="space-y-2">
                    {studioLive.upcomingToday.map(({ request, slot }, i) => (
                      <div
                        key={`${request.id}-${i}`}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F294A] truncate">
                            {request.activityName}
                          </div>
                          <div className="text-slate-600">ผู้ขอใช้: {request.requester.fullName}</div>
                        </div>
                        <span className="font-semibold text-[#1D63B8] tabular-nums shrink-0">
                          {formatTimeRange(slot.startDateTime, slot.endDateTime)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Studio History Table */}
          <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 bg-white border-b border-slate-100">
              <h2 className="font-display text-base font-semibold text-[#0F294A]">
                ประวัติการขอใช้และการจองห้องสตูดิโอทั้งหมด
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">เลขที่เอกสาร</th>
                    <th className="py-3 px-4 font-semibold">กิจกรรม / รายการ</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">ผู้ขอใช้</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">วัน-เวลาที่จอง</th>
                    <th className="py-3 px-4 font-semibold whitespace-nowrap">สถานะ</th>
                    <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paginatedStudio.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                        ยังไม่มีประวัติการขอใช้ห้องสตูดิโอ
                      </td>
                    </tr>
                  ) : (
                    paginatedStudio.items.map((req) => {
                      const completedOrPast = isRequestCompletedOrPast(req, now);
                      return (
                        <tr
                          key={req.id}
                          data-completed-past={completedOrPast ? 'true' : 'false'}
                          className={`transition-opacity ${
                            completedOrPast
                              ? 'bg-slate-50/75 opacity-60 hover:opacity-95'
                              : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <div
                              className={`font-semibold tabular-nums ${
                                completedOrPast ? 'text-slate-500' : 'text-[#0F294A]'
                              }`}
                            >
                              {req.docNumber}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              ปีการศึกษา {req.academicYear}
                            </div>
                          </td>
                          <td className="py-3 px-4 align-top">
                            <div
                              className={`font-medium ${
                                completedOrPast ? 'text-slate-600' : 'text-slate-900'
                              }`}
                            >
                              {req.activityName}
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              ผู้เข้าร่วม {req.attendeeCount} คน · ผู้ประสานงาน {req.coordinatorName}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <div className={completedOrPast ? 'text-slate-600' : 'text-slate-900'}>
                              {req.requester.fullName}
                            </div>
                            <div className="text-xs text-slate-500">
                              {req.requester.type === 'teacher'
                                ? req.requester.department || 'ครู/บุคลากร'
                                : `นักเรียน ${req.requester.grade || '-'}`}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 tabular-nums align-top space-y-0.5">
                            {getStudioSlots(req).map((slot, i) => (
                              <div key={i}>
                                {formatThaiDate(slot.startDateTime)}{' '}
                                {formatTimeRange(slot.startDateTime, slot.endDateTime)}
                              </div>
                            ))}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap align-top">
                            <span
                              className={`text-xs font-semibold ${
                                completedOrPast
                                  ? 'text-slate-500'
                                  : req.status === 'approved'
                                  ? 'text-emerald-700'
                                  : req.status === 'rejected'
                                  ? 'text-red-600'
                                  : 'text-amber-700'
                              }`}
                            >
                              {completedOrPast && req.status === 'approved'
                                ? 'เสร็จสิ้นแล้ว'
                                : getStatusLabel(req.status)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                            <button
                              type="button"
                              onClick={() => onPrintRequest(req)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-[#0F294A] border border-slate-200 rounded-md bg-white hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {studioHistory.length > 0 && (
              <PaginationBar
                label="แบ่งหน้าประวัติห้องสตูดิโอ"
                currentPage={paginatedStudio.currentPage}
                totalPages={paginatedStudio.totalPages}
                totalItems={paginatedStudio.totalItems}
                startIndex={paginatedStudio.startIndex}
                endIndex={paginatedStudio.endIndex}
                pageSize={studioPageSize}
                onPageChange={setStudioPage}
                onPageSizeChange={(nextSize) => {
                  setStudioPageSize(nextSize);
                  setStudioPage(1);
                }}
              />
            )}
          </section>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Equipment Borrow History Modal */}
      <AnimatePresence>
        {historyItem && (
          <motion.div
            key="inventory-history-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-label={`ประวัติการยืมอุปกรณ์ ${historyItem.name}`}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <motion.div
              key="inventory-history-card"
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
            >
            <div className="px-6 py-4 bg-[#131540] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="text-xs text-sky-200 tabular-nums">
                  รหัสอุปกรณ์ {historyItem.code} · คงเหลือ {historyItem.availableQty}/
                  {historyItem.totalQty} {historyItem.unit}
                </div>
                <h2 className="font-display text-base font-bold truncate mt-0.5">
                  ประวัติการยืม: {historyItem.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setHistoryItem(null)}
                aria-label="ปิดหน้าต่างประวัติการยืม"
                className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {selectedHistoryRecords.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  ยังไม่มีประวัติการยืมสำหรับอุปกรณ์ชิ้นนี้
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">เลขที่เอกสาร</th>
                        <th className="py-2.5 px-3 font-semibold">ผู้ยืม</th>
                        <th className="py-2.5 px-3 font-semibold text-center">จำนวน</th>
                        <th className="py-2.5 px-3 font-semibold">ช่วงเวลายืม – คืน</th>
                        <th className="py-2.5 px-3 font-semibold">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {paginatedModalHistory.items.map((rec) => (
                        <tr key={rec.requestId} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-semibold text-[#0F294A] tabular-nums whitespace-nowrap">
                            {rec.docNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-900">{rec.borrowerName}</div>
                            <div className="text-slate-500">
                              {rec.departmentOrGrade} · โทร. {rec.phone}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold tabular-nums whitespace-nowrap">
                            {rec.quantity} {historyItem.unit}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 tabular-nums whitespace-nowrap">
                            <div>ยืม: {formatThaiDateTime(rec.borrowDateTime)}</div>
                            <div className={rec.overdue ? 'text-red-600 font-semibold' : ''}>
                              คืน: {formatThaiDateTime(rec.returnDateTime)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`font-semibold inline-flex items-center gap-1 ${
                                rec.overdue
                                  ? 'text-red-600'
                                  : rec.status === 'returned'
                                  ? 'text-emerald-700'
                                  : rec.status === 'rejected'
                                  ? 'text-red-600'
                                  : rec.status === 'borrowed'
                                  ? 'text-[#1D63B8]'
                                  : 'text-amber-700'
                              }`}
                            >
                              {rec.overdue && <AlertTriangle className="w-3.5 h-3.5" />}
                              {rec.overdue ? 'เกินกำหนดคืน' : getStatusLabel(rec.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {selectedHistoryRecords.length > 0 && (
              <div className="px-6 py-3.5 border-t border-slate-100 bg-[#FAFCFE] shrink-0">
                <PaginationBar
                  label="แบ่งหน้าประวัติการยืมของอุปกรณ์"
                  currentPage={paginatedModalHistory.currentPage}
                  totalPages={paginatedModalHistory.totalPages}
                  totalItems={paginatedModalHistory.totalItems}
                  startIndex={paginatedModalHistory.startIndex}
                  endIndex={paginatedModalHistory.endIndex}
                  pageSize={modalHistoryPageSize}
                  onPageChange={setModalHistoryPage}
                  onPageSizeChange={(nextSize) => {
                    setModalHistoryPageSize(nextSize);
                    setModalHistoryPage(1);
                  }}
                />
              </div>
            )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
