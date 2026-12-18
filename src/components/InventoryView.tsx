import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  History,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  UserCheck,
  Users,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import type {
  EquipmentItem,
  EquipmentRequest,
  ServiceRequest,
  StudioRequest,
  StudioRoom,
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
  getStudioLiveStatusForRoom,
  getStudioSlots,
  isEquipmentOverdue,
  isRequestCompletedOrPast,
  paginateItems,
  resolveEquipmentCategories,
} from '../utils/workflow';
import { STUDIOS_RULE_SNIPPET } from '../services/firestoreService';
import { PaginationBar } from './PaginationBar';

interface InventoryViewProps {
  inventory: EquipmentItem[];
  studios: StudioRoom[];
  requests: ServiceRequest[];
  settings?: SystemSettings;
  canManage?: boolean;
  studiosRuleWarning?: boolean;
  onAddEquipment: (item: Omit<EquipmentItem, 'id'>) => void | Promise<void>;
  onUpdateEquipment: (id: string, patch: Partial<EquipmentItem>) => void | Promise<void>;
  onDeleteEquipment: (id: string) => void | Promise<void>;
  onAddStudio: (room: Omit<StudioRoom, 'id'>) => void | Promise<void>;
  onUpdateStudio: (id: string, patch: Partial<StudioRoom>) => void | Promise<void>;
  onDeleteStudio: (id: string) => void | Promise<void>;
  onPrintRequest: (request: ServiceRequest) => void;
}

type VisibilityFilter = 'all' | 'visible' | 'hidden';

export function InventoryView({
  inventory,
  studios,
  requests,
  settings,
  canManage = true,
  studiosRuleWarning = false,
  onAddEquipment,
  onUpdateEquipment,
  onDeleteEquipment,
  onAddStudio,
  onUpdateStudio,
  onDeleteStudio,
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
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Equipment Form State
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState(
    () => configuredCategories[0]?.name || 'กล้องถ่ายภาพและวิดีโอ'
  );
  const [totalQty, setTotalQty] = useState(2);
  const [unit, setUnit] = useState('ชุด');
  const [addStatus, setAddStatus] = useState<'active' | 'maintenance'>('active');
  const [addIsHidden, setAddIsHidden] = useState(false);
  const [formError, setFormError] = useState('');

  // Edit Equipment Modal State
  const [editingEquipment, setEditingEquipment] = useState<EquipmentItem | null>(null);
  const [editEqCode, setEditEqCode] = useState('');
  const [editEqName, setEditEqName] = useState('');
  const [editEqCategory, setEditEqCategory] = useState('');
  const [editEqTotalQty, setEditEqTotalQty] = useState(1);
  const [editEqAvailableQty, setEditEqAvailableQty] = useState(1);
  const [editEqUnit, setEditEqUnit] = useState('ชุด');
  const [editEqStatus, setEditEqStatus] = useState<'active' | 'maintenance'>('active');
  const [editEqIsHidden, setEditEqIsHidden] = useState(false);
  const [editEqError, setEditEqError] = useState('');

  // Studio Room Search, Filter & Modal State
  const [studioSearch, setStudioSearch] = useState('');
  const [studioVisibilityFilter, setStudioVisibilityFilter] = useState<VisibilityFilter>('all');
  const [studioModalMode, setStudioModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingStudioId, setEditingStudioId] = useState<string | null>(null);
  const [studioCode, setStudioCode] = useState('');
  const [studioName, setStudioName] = useState('');
  const [studioLocation, setStudioLocation] = useState('');
  const [studioCapacity, setStudioCapacity] = useState(20);
  const [studioDescription, setStudioDescription] = useState('');
  const [studioStatus, setStudioStatus] = useState<'active' | 'maintenance'>('active');
  const [studioIsHidden, setStudioIsHidden] = useState(false);
  const [studioFormError, setStudioFormError] = useState('');
  const [copiedRule, setCopiedRule] = useState(false);

  // Confirm Delete Modal
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'equipment' | 'studio';
    id: string;
    label: string;
  } | null>(null);

  // History modal for selected equipment (with pagination)
  const [historyItem, setHistoryItem] = useState<EquipmentItem | null>(null);
  const [modalHistoryPage, setModalHistoryPage] = useState(1);
  const [modalHistoryPageSize, setModalHistoryPageSize] = useState(5);

  // Equipment inventory pagination
  const [eqPage, setEqPage] = useState(1);
  const [eqPageSize, setEqPageSize] = useState(10);

  // Full Equipment Borrow History tab filters & pagination
  const [eqHistorySearch, setEqHistorySearch] = useState('');
  const [eqHistoryStatusFilter, setEqHistoryStatusFilter] = useState<
    'all' | 'pending' | 'borrowed' | 'overdue' | 'returned' | 'rejected'
  >('all');
  const [eqHistoryPage, setEqHistoryPage] = useState(1);
  const [eqHistoryPageSize, setEqHistoryPageSize] = useState(5);

  // Studio rooms directory pagination
  const [studioRoomsPage, setStudioRoomsPage] = useState(1);
  const [studioRoomsPageSize, setStudioRoomsPageSize] = useState(5);

  // Studio history pagination
  const [studioPage, setStudioPage] = useState(1);
  const [studioPageSize, setStudioPageSize] = useState(10);

  const now = useMemo(() => new Date(), []);

  const hiddenEquipmentCount = useMemo(
    () => inventory.filter((item) => Boolean(item.isHidden)).length,
    [inventory]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (visibilityFilter === 'visible' && item.isHidden) return false;
      if (visibilityFilter === 'hidden' && !item.isHidden) return false;
      if (q && !`${item.code} ${item.name} ${item.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [inventory, search, categoryFilter, visibilityFilter]);

  const paginatedEquipment = useMemo(
    () => paginateItems(filtered, eqPage, eqPageSize),
    [filtered, eqPage, eqPageSize]
  );

  const hiddenStudioCount = useMemo(
    () => studios.filter((room) => Boolean(room.isHidden)).length,
    [studios]
  );

  const filteredStudios = useMemo(() => {
    const q = studioSearch.trim().toLowerCase();
    return studios.filter((room) => {
      if (studioVisibilityFilter === 'visible' && room.isHidden) return false;
      if (studioVisibilityFilter === 'hidden' && !room.isHidden) return false;
      if (
        q &&
        !`${room.code} ${room.name} ${room.location ?? ''} ${room.description ?? ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [studios, studioSearch, studioVisibilityFilter]);

  const paginatedStudioRooms = useMemo(
    () => paginateItems(filteredStudios, studioRoomsPage, studioRoomsPageSize),
    [filteredStudios, studioRoomsPage, studioRoomsPageSize]
  );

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

  const handleCreateEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    if (!code.trim() || !name.trim()) {
      setFormError('กรุณากรอกรหัสอุปกรณ์และชื่ออุปกรณ์ให้ครบถ้วน');
      return;
    }
    const cleanQty = Math.max(1, totalQty);
    await Promise.resolve(
      onAddEquipment({
        code: code.trim(),
        name: name.trim(),
        category,
        totalQty: cleanQty,
        availableQty: cleanQty,
        unit: unit.trim() || 'ชุด',
        status: addStatus,
        isHidden: addIsHidden,
      })
    );
    setCode('');
    setName('');
    setTotalQty(2);
    setUnit('ชุด');
    setAddStatus('active');
    setAddIsHidden(false);
    setFormError('');
    setShowAddForm(false);
  };

  const openEditEquipmentModal = (item: EquipmentItem) => {
    setEditingEquipment(item);
    setEditEqCode(item.code);
    setEditEqName(item.name);
    setEditEqCategory(item.category);
    setEditEqTotalQty(item.totalQty);
    setEditEqAvailableQty(item.availableQty);
    setEditEqUnit(item.unit);
    setEditEqStatus(item.status);
    setEditEqIsHidden(Boolean(item.isHidden));
    setEditEqError('');
  };

  const handleSaveEditEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !editingEquipment) return;
    if (!editEqCode.trim() || !editEqName.trim()) {
      setEditEqError('กรุณากรอกรหัสอุปกรณ์และชื่ออุปกรณ์ให้ครบถ้วน');
      return;
    }
    const cleanTotal = Math.max(1, editEqTotalQty);
    const cleanAvail = Math.max(0, Math.min(cleanTotal, editEqAvailableQty));
    await Promise.resolve(
      onUpdateEquipment(editingEquipment.id, {
        code: editEqCode.trim(),
        name: editEqName.trim(),
        category: editEqCategory || configuredCategories[0]?.name || editingEquipment.category,
        totalQty: cleanTotal,
        availableQty: cleanAvail,
        unit: editEqUnit.trim() || 'ชุด',
        status: editEqStatus,
        isHidden: editEqIsHidden,
      })
    );
    setEditingEquipment(null);
  };

  const openAddStudioModal = () => {
    const nextIndex = studios.length + 1;
    setStudioModalMode('add');
    setEditingStudioId(null);
    setStudioCode(`ST-${String(nextIndex).padStart(2, '0')}`);
    setStudioName('');
    setStudioLocation('');
    setStudioCapacity(20);
    setStudioDescription('');
    setStudioStatus('active');
    setStudioIsHidden(false);
    setStudioFormError('');
  };

  const openEditStudioModal = (room: StudioRoom) => {
    setStudioModalMode('edit');
    setEditingStudioId(room.id);
    setStudioCode(room.code || '');
    setStudioName(room.name);
    setStudioLocation(room.location || '');
    setStudioCapacity(room.capacity || 20);
    setStudioDescription(room.description || '');
    setStudioStatus(room.status);
    setStudioIsHidden(Boolean(room.isHidden));
    setStudioFormError('');
  };

  const handleSaveStudioModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !studioModalMode) return;
    if (!studioName.trim()) {
      setStudioFormError('กรุณากรอกชื่อห้องสตูดิโอ');
      return;
    }
    const cleanCapacity = Math.max(1, studioCapacity || 1);
    const payload: Omit<StudioRoom, 'id'> = {
      code: studioCode.trim() || 'ST-01',
      name: studioName.trim(),
      location: studioLocation.trim(),
      capacity: cleanCapacity,
      description: studioDescription.trim(),
      status: studioStatus,
      isHidden: studioIsHidden,
    };

    if (studioModalMode === 'add') {
      await Promise.resolve(onAddStudio(payload));
    } else if (editingStudioId) {
      await Promise.resolve(onUpdateStudio(editingStudioId, payload));
    }
    setStudioModalMode(null);
    setEditingStudioId(null);
  };

  const handleCreateDefaultStudio = async () => {
    if (!canManage) return;
    await Promise.resolve(
      onAddStudio({
        code: 'ST-01',
        name: 'ห้องสตูดิโอ ศูนย์พัฒนาสื่อฯ',
        location: 'ศูนย์พัฒนาสื่อ นวัตกรรมฯ โรงเรียนสตรีศรีน่าน',
        capacity: 20,
        description: 'ห้องถ่ายทำวิดีโอ ไลฟ์สด และบันทึกเสียงมาตรฐาน',
        status: 'active',
        isHidden: false,
      })
    );
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete || !canManage) return;
    if (confirmDelete.kind === 'equipment') {
      await Promise.resolve(onDeleteEquipment(confirmDelete.id));
    } else {
      await Promise.resolve(onDeleteStudio(confirmDelete.id));
    }
    setConfirmDelete(null);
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
            เพิ่ม ลบ แก้ไขข้อมูล ซ่อนหรือแสดงรายการอุปกรณ์และห้องสตูดิโอ พร้อมตรวจสอบสถานะและประวัติการใช้งานทั้งหมด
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
              data-testid="tab-studio-management"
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
              <span className="relative z-10">
                ห้องสตูดิโอ ({studios.length > 0 ? studios.length : studioHistory.length})
              </span>
            </button>
          </div>

          {canManage && subTab === 'equipment' && (
            <button
              type="button"
              data-testid="toggle-add-equipment-button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-xl hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4 text-[#36B5FF]" />
              <span>{showAddForm ? 'ปิดฟอร์ม' : 'เพิ่มอุปกรณ์ใหม่'}</span>
            </button>
          )}

          {canManage && subTab === 'studio' && (
            <button
              type="button"
              data-testid="open-add-studio-button"
              onClick={openAddStudioModal}
              className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-xl hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97] transition-all duration-150 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4 text-[#36B5FF]" />
              <span>เพิ่มห้องสตูดิโอใหม่</span>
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
              {canManage && showAddForm && (
                <motion.form
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  onSubmit={handleCreateEquipment}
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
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
                    <div>
                      <label htmlFor="inv-status" className="block text-xs font-medium text-slate-700 mb-1">
                        สถานะเริ่มต้น
                      </label>
                      <select
                        id="inv-status"
                        value={addStatus}
                        onChange={(e) => setAddStatus(e.target.value as 'active' | 'maintenance')}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="active">พร้อมใช้งาน</option>
                        <option value="maintenance">อยู่ระหว่างซ่อมบำรุง</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={addIsHidden}
                        onChange={(e) => setAddIsHidden(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-[#1D63B8] focus:ring-[#1D63B8]"
                      />
                      <span>ซ่อนจากหน้าขอยืมอุปกรณ์ไว้ก่อน (บันทึกเข้าคลังโดยยังไม่แสดงให้ผู้ขอยืมเห็น)</span>
                    </label>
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
            <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="ค้นหาอุปกรณ์"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setEqPage(1);
                  }}
                  placeholder="ค้นหารหัสหรือชื่ออุปกรณ์..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="กรองตามหมวดหมู่"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setEqPage(1);
                  }}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
                >
                  <option value="all">ทุกหมวดหมู่</option>
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="กรองการแสดงผลอุปกรณ์"
                  value={visibilityFilter}
                  onChange={(e) => {
                    setVisibilityFilter(e.target.value as VisibilityFilter);
                    setEqPage(1);
                  }}
                  className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
                >
                  <option value="all">
                    ทั้งหมด ({inventory.length})
                  </option>
                  <option value="visible">
                    กำลังแสดง ({inventory.length - hiddenEquipmentCount})
                  </option>
                  <option value="hidden">
                    ซ่อนอยู่ ({hiddenEquipmentCount})
                  </option>
                </select>
              </div>
            </div>

            {/* Equipment Inventory Table with CRUD + Hide/Show */}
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
                    {paginatedEquipment.items.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                          ไม่พบรายการอุปกรณ์ตามเงื่อนไขที่ค้นหา
                        </td>
                      </tr>
                    ) : (
                      paginatedEquipment.items.map((item) => {
                        const currentBorrowers = getCurrentEquipmentBorrowers(item.id, requests, now);
                        const totalHistoryCount = getEquipmentBorrowHistory(
                          item.id,
                          requests,
                          now
                        ).length;
                        const itemGroup = getCategoryHeadUnit(item.category, configuredCategories);
                        const isHidden = Boolean(item.isHidden);

                        return (
                          <tr
                            key={item.id}
                            data-testid={`equipment-row-${item.id}`}
                            className={`transition-colors duration-150 ${
                              isHidden
                                ? 'bg-slate-50/80 opacity-75 hover:opacity-100'
                                : 'hover:bg-slate-50/70'
                            }`}
                          >
                            <td className="py-3 px-4 font-semibold text-[#0F294A] tabular-nums whitespace-nowrap align-top">
                              {item.code}
                            </td>
                            <td className="py-3 px-4 align-top">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-slate-900">{item.name}</span>
                                {isHidden && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200 text-slate-700 border border-slate-300">
                                    <EyeOff className="w-3 h-3" />
                                    ซ่อนอยู่
                                  </span>
                                )}
                              </div>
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
                            <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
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
                                {canManage && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditEquipmentModal(item)}
                                      aria-label={`แก้ไขอุปกรณ์ ${item.name}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#131540] bg-white hover:bg-slate-100 border border-slate-200 rounded-md hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5 text-[#1D63B8]" />
                                      <span>แก้ไข</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateEquipment(item.id, { isHidden: !isHidden })
                                      }
                                      aria-label={
                                        isHidden ? `แสดงอุปกรณ์ ${item.name}` : `ซ่อนอุปกรณ์ ${item.name}`
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-md hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 cursor-pointer ${
                                        isHidden
                                          ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                          : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-200'
                                      }`}
                                    >
                                      {isHidden ? (
                                        <>
                                          <Eye className="w-3.5 h-3.5" />
                                          <span>แสดง</span>
                                        </>
                                      ) : (
                                        <>
                                          <EyeOff className="w-3.5 h-3.5" />
                                          <span>ซ่อน</span>
                                        </>
                                      )}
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
                                      onClick={() =>
                                        setConfirmDelete({
                                          kind: 'equipment',
                                          id: item.id,
                                          label: `${item.code} · ${item.name}`,
                                        })
                                      }
                                      aria-label={`ลบอุปกรณ์ ${item.name}`}
                                      className="inline-flex items-center p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors duration-150 cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {filtered.length > 0 && (
                <div className="p-4 border-t border-slate-100 bg-[#FAFCFE]">
                  <PaginationBar
                    label="แบ่งหน้าคลังอุปกรณ์"
                    currentPage={paginatedEquipment.currentPage}
                    totalPages={paginatedEquipment.totalPages}
                    totalItems={paginatedEquipment.totalItems}
                    startIndex={paginatedEquipment.startIndex}
                    endIndex={paginatedEquipment.endIndex}
                    pageSize={eqPageSize}
                    pageSizeOptions={[5, 10, 20, 50, 100]}
                    onPageChange={setEqPage}
                    onPageSizeChange={(nextSize) => {
                      setEqPageSize(nextSize);
                      setEqPage(1);
                    }}
                  />
                </div>
              )}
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
          /* Studio Room Management, Live Status & Usage History Tab */
          <motion.div
            key="studio"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="space-y-5"
          >
            {studiosRuleWarning && (
              <div
                role="alert"
                className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2.5 text-xs text-amber-950"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        Firestore Rules ในโปรเจกต์ยังไม่ได้เปิดสิทธิ์คอลเลกชัน studios
                      </div>
                      <p className="text-amber-800 mt-0.5">
                        หากต้องการเพิ่ม แก้ไข ลบ หรือซ่อน/แสดงห้องสตูดิโอแบบถาวรบน Cloud Firestore กรุณาคัดลอกกฎด้านล่างไปวางใน Firebase Console &gt; Firestore Database &gt; Rules แล้วกด Publish
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(STUDIOS_RULE_SNIPPET);
                      setCopiedRule(true);
                      window.setTimeout(() => setCopiedRule(false), 2000);
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedRule ? 'คัดลอกแล้ว' : 'คัดลอก Rule'}</span>
                  </button>
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-900 text-sky-100 text-[11px] overflow-x-auto">
                  {STUDIOS_RULE_SNIPPET}
                </pre>
              </div>
            )}

            {/* Studio Rooms Directory + CRUD / Hide-Show Controls */}
            {studios.length > 0 ? (
              <div className="space-y-4">
                <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      aria-label="ค้นหาห้องสตูดิโอ"
                      value={studioSearch}
                      onChange={(e) => {
                        setStudioSearch(e.target.value);
                        setStudioRoomsPage(1);
                      }}
                      placeholder="ค้นหารหัส ชื่อ หรือสถานที่ตั้งห้องสตูดิโอ..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
                    />
                  </div>
                  <select
                    aria-label="กรองการแสดงผลห้องสตูดิโอ"
                    value={studioVisibilityFilter}
                    onChange={(e) => {
                      setStudioVisibilityFilter(e.target.value as VisibilityFilter);
                      setStudioRoomsPage(1);
                    }}
                    className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-[#F5F8FA] focus:outline-none focus:ring-2 focus:ring-[#009EF7]"
                  >
                    <option value="all">ทุกห้อง ({studios.length})</option>
                    <option value="visible">
                      กำลังแสดง ({studios.length - hiddenStudioCount})
                    </option>
                    <option value="hidden">ซ่อนอยู่ ({hiddenStudioCount})</option>
                  </select>
                </div>

                {paginatedStudioRooms.items.length === 0 ? (
                  <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-10 text-center text-sm text-slate-500">
                    ไม่พบห้องสตูดิโอตามเงื่อนไขที่เลือก
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4">
                      {paginatedStudioRooms.items.map((room) => {
                        const isPrimaryRoom = studios[0]?.id === room.id;
                      const roomLive = getStudioLiveStatusForRoom(
                        requests,
                        room.id,
                        isPrimaryRoom,
                        now
                      );
                      const isHidden = Boolean(room.isHidden);
                      const isMaintenance = room.status === 'maintenance';

                      return (
                        <section
                          key={room.id}
                          data-testid={`studio-room-card-${room.id}`}
                          className={`bg-white border rounded-2xl shadow-sm overflow-hidden transition-all ${
                            isHidden
                              ? 'border-slate-300/90 bg-slate-50/70 opacity-80 hover:opacity-100'
                              : 'border-slate-100'
                          }`}
                        >
                          <div className="px-6 py-4 bg-white border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-[#131540] text-white tabular-nums">
                                  {room.code || 'ST'}
                                </span>
                                <h2 className="font-display text-base font-bold text-[#0F294A]">
                                  {room.name}
                                </h2>
                                {isHidden ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-200 text-slate-700 border border-slate-300">
                                    <EyeOff className="w-3 h-3" />
                                    ซ่อนจากหน้าจอง
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-50 text-[#1D63B8] border border-sky-200">
                                    <Eye className="w-3 h-3" />
                                    แสดงให้จอง
                                  </span>
                                )}
                                <span
                                  className={`text-xs font-semibold inline-flex items-center gap-1 ${
                                    isMaintenance
                                      ? 'text-amber-700'
                                      : roomLive.inUseNow
                                      ? 'text-amber-800'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  {isMaintenance ? (
                                    <>
                                      <Wrench className="w-3.5 h-3.5" />
                                      ปิดปรับปรุง
                                    </>
                                  ) : roomLive.inUseNow ? (
                                    <>
                                      <Clock className="w-3.5 h-3.5" />
                                      กำลังถูกใช้งานอยู่
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      ว่างพร้อมใช้งาน
                                    </>
                                  )}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                {room.location && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                    {room.location}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Users className="w-3.5 h-3.5 text-slate-400" />
                                  ความจุสูงสุด {room.capacity} คน
                                </span>
                                {room.description && <span>· {room.description}</span>}
                              </div>
                            </div>

                            {canManage && (
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditStudioModal(room)}
                                  aria-label={`แก้ไขห้อง ${room.name}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#131540] bg-white hover:bg-slate-100 border border-slate-200 rounded-md hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-[#1D63B8]" />
                                  <span>แก้ไข</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateStudio(room.id, { isHidden: !isHidden })
                                  }
                                  aria-label={
                                    isHidden
                                      ? `แสดงห้อง ${room.name}`
                                      : `ซ่อนห้อง ${room.name}`
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-md hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 cursor-pointer ${
                                    isHidden
                                      ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                      : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-200'
                                  }`}
                                >
                                  {isHidden ? (
                                    <>
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>แสดง</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" />
                                      <span>ซ่อน</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateStudio(room.id, {
                                      status: isMaintenance ? 'active' : 'maintenance',
                                    })
                                  }
                                  aria-label={`เปลี่ยนสถานะห้อง ${room.name}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-md hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 cursor-pointer"
                                >
                                  <Wrench className="w-3.5 h-3.5" />
                                  <span>{isMaintenance ? 'เปิดใช้งาน' : 'ปิดปรับปรุง'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDelete({
                                      kind: 'studio',
                                      id: room.id,
                                      label: `${room.code} · ${room.name}`,
                                    })
                                  }
                                  aria-label={`ลบห้อง ${room.name}`}
                                  className="inline-flex items-center p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors duration-150 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <div className="text-xs font-semibold text-slate-500 mb-2">
                                สถานะการใช้งานในขณะนี้
                              </div>
                              {isMaintenance ? (
                                <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                                  ห้องสตูดิโอนี้อยู่ระหว่างปิดปรับปรุง / งดให้บริการชั่วคราว
                                </div>
                              ) : roomLive.inUseNow && roomLive.activeBooking && roomLive.activeSlot ? (
                                <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1 text-sm">
                                  <div className="font-semibold text-[#0F294A]">
                                    {roomLive.activeBooking.activityName}
                                  </div>
                                  <div className="text-xs text-slate-700">
                                    ผู้ขอใช้:{' '}
                                    <strong>{roomLive.activeBooking.requester.fullName}</strong> (
                                    {roomLive.activeBooking.docNumber})
                                  </div>
                                  <div className="text-xs text-amber-900 font-medium tabular-nums">
                                    เวลา{' '}
                                    {formatTimeRange(
                                      roomLive.activeSlot.startDateTime,
                                      roomLive.activeSlot.endDateTime
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-900">
                                  ขณะนี้ไม่มีผู้กำลังใช้งาน ห้องสตูดิโอพร้อมเปิดให้บริการ
                                </div>
                              )}
                            </div>

                            <div>
                              <div className="text-xs font-semibold text-slate-500 mb-2">
                                คิวที่อนุมัติแล้วในวันนี้ (ที่กำลังจะมาถึง)
                              </div>
                              {roomLive.upcomingToday.length === 0 ? (
                                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
                                  ไม่มีคิวเพิ่มเติมในช่วงเวลาที่เหลือของวันนี้
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {roomLive.upcomingToday.map(({ request, slot }, i) => (
                                    <div
                                      key={`${request.id}-${i}`}
                                      className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <div className="font-semibold text-[#0F294A] truncate">
                                          {request.activityName}
                                        </div>
                                        <div className="text-slate-600">
                                          ผู้ขอใช้: {request.requester.fullName}
                                        </div>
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
                      );
                    })}
                    </div>

                    <PaginationBar
                      label="แบ่งหน้ารายการห้องสตูดิโอ"
                      currentPage={paginatedStudioRooms.currentPage}
                      totalPages={paginatedStudioRooms.totalPages}
                      totalItems={paginatedStudioRooms.totalItems}
                      startIndex={paginatedStudioRooms.startIndex}
                      endIndex={paginatedStudioRooms.endIndex}
                      pageSize={studioRoomsPageSize}
                      pageSizeOptions={[5, 10, 20, 50]}
                      onPageChange={setStudioRoomsPage}
                      onPageSizeChange={(nextSize) => {
                        setStudioRoomsPageSize(nextSize);
                        setStudioRoomsPage(1);
                      }}
                    />
                  </div>
                )}
              </div>
            ) : (
              /* Fallback Single-Room Live Studio Status Card + Prompt to Add Managed Studio Rooms */
              <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Video className="w-4 h-4 text-[#1D63B8]" />
                    <h2 className="font-display text-base font-semibold text-[#0F294A]">
                      สถานะห้องสตูดิโอ ณ ปัจจุบัน
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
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
                    {canManage && (
                      <button
                        type="button"
                        onClick={handleCreateDefaultStudio}
                        className="px-3 py-1.5 text-xs font-semibold text-[#1D63B8] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg cursor-pointer transition-colors"
                      >
                        + บันทึกห้องสตูดิโอหลักเข้าฐานข้อมูล
                      </button>
                    )}
                  </div>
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
                              <div className="text-slate-600">
                                ผู้ขอใช้: {request.requester.fullName}
                              </div>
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
            )}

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
                      <th className="py-3 px-4 font-semibold">กิจกรรม / ห้องสตูดิโอ</th>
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
                              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums mt-0.5">
                                {req.studioName && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#1D63B8] border border-sky-200 text-[10px] font-semibold">
                                    {req.studioName}
                                  </span>
                                )}
                                <span>
                                  ผู้เข้าร่วม {req.attendeeCount} คน · ผู้ประสานงาน {req.coordinatorName}
                                </span>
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
                <div className="p-4 border-t border-slate-100 bg-[#FAFCFE]">
                  <PaginationBar
                    label="แบ่งหน้าประวัติห้องสตูดิโอ"
                    currentPage={paginatedStudio.currentPage}
                    totalPages={paginatedStudio.totalPages}
                    totalItems={paginatedStudio.totalItems}
                    startIndex={paginatedStudio.startIndex}
                    endIndex={paginatedStudio.endIndex}
                    pageSize={studioPageSize}
                    pageSizeOptions={[5, 10, 20, 50, 100]}
                    onPageChange={setStudioPage}
                    onPageSizeChange={(nextSize) => {
                      setStudioPageSize(nextSize);
                      setStudioPage(1);
                    }}
                  />
                </div>
              )}
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Equipment Modal */}
      <AnimatePresence>
        {editingEquipment && (
          <motion.div
            key="edit-equipment-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-label={`แก้ไขข้อมูลอุปกรณ์ ${editingEquipment.name}`}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <motion.form
              key="edit-equipment-card"
              onSubmit={handleSaveEditEquipment}
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden"
            >
              <div className="px-6 py-4 bg-[#131540] text-white flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-sky-200">แก้ไขรายการอุปกรณ์ในคลัง</div>
                  <h2 className="font-display text-base font-bold mt-0.5 truncate">
                    {editingEquipment.code} · {editingEquipment.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingEquipment(null)}
                  aria-label="ปิดหน้าต่างแก้ไขอุปกรณ์"
                  className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                {editEqError && (
                  <p role="alert" className="text-xs text-red-600 font-medium">
                    {editEqError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="edit-eq-code" className="block text-xs font-medium text-slate-700 mb-1">
                      รหัสอุปกรณ์ <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="edit-eq-code"
                      type="text"
                      value={editEqCode}
                      onChange={(e) => setEditEqCode(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-eq-cat" className="block text-xs font-medium text-slate-700 mb-1">
                      หมวดหมู่
                    </label>
                    <select
                      id="edit-eq-cat"
                      value={editEqCategory}
                      onChange={(e) => setEditEqCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {configuredCategories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name} ({getEquipmentGroupLabel(c.headUnit)})
                        </option>
                      ))}
                      {!configuredCategories.some((c) => c.name === editEqCategory) && editEqCategory && (
                        <option value={editEqCategory}>{editEqCategory}</option>
                      )}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="edit-eq-name" className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่ออุปกรณ์ <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="edit-eq-name"
                      type="text"
                      value={editEqName}
                      onChange={(e) => setEditEqName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-eq-total" className="block text-xs font-medium text-slate-700 mb-1">
                      จำนวนทั้งหมด
                    </label>
                    <input
                      id="edit-eq-total"
                      type="number"
                      min={1}
                      value={editEqTotalQty}
                      onChange={(e) => {
                        const nextTotal = Math.max(1, Number.parseInt(e.target.value || '1', 10));
                        setEditEqTotalQty(nextTotal);
                        if (editEqAvailableQty > nextTotal) {
                          setEditEqAvailableQty(nextTotal);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-eq-avail" className="block text-xs font-medium text-slate-700 mb-1">
                      จำนวนคงเหลือพร้อมยืม
                    </label>
                    <input
                      id="edit-eq-avail"
                      type="number"
                      min={0}
                      max={editEqTotalQty}
                      value={editEqAvailableQty}
                      onChange={(e) =>
                        setEditEqAvailableQty(
                          Math.max(0, Math.min(editEqTotalQty, Number.parseInt(e.target.value || '0', 10)))
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-eq-unit" className="block text-xs font-medium text-slate-700 mb-1">
                      หน่วยนับ
                    </label>
                    <input
                      id="edit-eq-unit"
                      type="text"
                      value={editEqUnit}
                      onChange={(e) => setEditEqUnit(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-eq-status" className="block text-xs font-medium text-slate-700 mb-1">
                      สถานะอุปกรณ์
                    </label>
                    <select
                      id="edit-eq-status"
                      value={editEqStatus}
                      onChange={(e) => setEditEqStatus(e.target.value as 'active' | 'maintenance')}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="active">พร้อมใช้งาน</option>
                      <option value="maintenance">อยู่ระหว่างซ่อมบำรุง</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editEqIsHidden}
                    onChange={(e) => setEditEqIsHidden(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#1D63B8] focus:ring-[#1D63B8]"
                  />
                  <span>ซ่อนรายการนี้จากแบบฟอร์มขอยืมอุปกรณ์ (แสดงเฉพาะผู้ดูแลและเจ้าหน้าที่)</span>
                </label>
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEquipment(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>บันทึกการแก้ไข</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add / Edit Studio Room Modal */}
      <AnimatePresence>
        {studioModalMode && (
          <motion.div
            key="studio-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-label={studioModalMode === 'add' ? 'เพิ่มห้องสตูดิโอใหม่' : 'แก้ไขข้อมูลห้องสตูดิโอ'}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <motion.form
              key="studio-modal-card"
              onSubmit={handleSaveStudioModal}
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden"
            >
              <div className="px-6 py-4 bg-[#131540] text-white flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-sky-200">จัดการห้องสตูดิโอศูนย์พัฒนาสื่อฯ</div>
                  <h2 className="font-display text-base font-bold mt-0.5">
                    {studioModalMode === 'add' ? 'เพิ่มห้องสตูดิโอใหม่' : 'แก้ไขข้อมูลห้องสตูดิโอ'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setStudioModalMode(null)}
                  aria-label="ปิดหน้าต่างจัดการห้องสตูดิโอ"
                  className="p-1.5 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                {studioFormError && (
                  <p role="alert" className="text-xs text-red-600 font-medium">
                    {studioFormError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="st-code" className="block text-xs font-medium text-slate-700 mb-1">
                      รหัสห้อง
                    </label>
                    <input
                      id="st-code"
                      type="text"
                      value={studioCode}
                      onChange={(e) => setStudioCode(e.target.value)}
                      placeholder="เช่น ST-01"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="st-capacity" className="block text-xs font-medium text-slate-700 mb-1">
                      ความจุสูงสุด (คน) <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="st-capacity"
                      type="number"
                      min={1}
                      value={studioCapacity}
                      onChange={(e) =>
                        setStudioCapacity(Math.max(1, Number.parseInt(e.target.value || '1', 10)))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="st-name" className="block text-xs font-medium text-slate-700 mb-1">
                      ชื่อห้องสตูดิโอ <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="st-name"
                      type="text"
                      value={studioName}
                      onChange={(e) => setStudioName(e.target.value)}
                      placeholder="เช่น ห้องสตูดิโอ 1 (ถ่ายทำวิดีโอและไลฟ์สด)"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="st-location" className="block text-xs font-medium text-slate-700 mb-1">
                      สถานที่ตั้ง / อาคาร
                    </label>
                    <input
                      id="st-location"
                      type="text"
                      value={studioLocation}
                      onChange={(e) => setStudioLocation(e.target.value)}
                      placeholder="เช่น อาคารศูนย์สื่อฯ ชั้น 2"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="st-status" className="block text-xs font-medium text-slate-700 mb-1">
                      สถานะห้อง
                    </label>
                    <select
                      id="st-status"
                      value={studioStatus}
                      onChange={(e) => setStudioStatus(e.target.value as 'active' | 'maintenance')}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="active">ว่าง / เปิดให้บริการ</option>
                      <option value="maintenance">ปิดปรับปรุง / งดให้บริการ</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="st-desc" className="block text-xs font-medium text-slate-700 mb-1">
                      รายละเอียดเพิ่มเติม
                    </label>
                    <input
                      id="st-desc"
                      type="text"
                      value={studioDescription}
                      onChange={(e) => setStudioDescription(e.target.value)}
                      placeholder="เช่น มีฉากเขียว Green Screen ชุดไฟสตูดิโอ และระบบบันทึกเสียง"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={studioIsHidden}
                    onChange={(e) => setStudioIsHidden(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#1D63B8] focus:ring-[#1D63B8]"
                  />
                  <span>ซ่อนห้องนี้จากหน้าขอใช้ห้องสตูดิโอ (แสดงเฉพาะผู้ดูแลและเจ้าหน้าที่)</span>
                </label>
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStudioModalMode(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#131540] hover:bg-[#1E2258] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{studioModalMode === 'add' ? 'เพิ่มห้องสตูดิโอ' : 'บันทึกการแก้ไข'}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Delete Modal */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            key="confirm-delete-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            role="dialog"
            aria-modal="true"
            aria-label="ยืนยันการลบข้อมูล"
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <motion.div
              key="confirm-delete-card"
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#131540]">
                    {confirmDelete.kind === 'equipment'
                      ? 'ยืนยันการลบรายการอุปกรณ์'
                      : 'ยืนยันการลบห้องสตูดิโอ'}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    คุณต้องการลบ <strong>{confirmDelete.label}</strong> ออกจากระบบใช่หรือไม่? การลบไม่สามารถย้อนกลับได้ (หากต้องการเก็บข้อมูลไว้แนะนำให้ใช้ปุ่ม &ldquo;ซ่อน&rdquo; แทน)
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                >
                  ยืนยันการลบ
                </button>
              </div>
            </motion.div>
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
