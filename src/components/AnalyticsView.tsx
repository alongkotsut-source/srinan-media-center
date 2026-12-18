import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  GraduationCap,
  Layers,
  Printer,
  Search,
  Trophy,
  Users,
} from 'lucide-react';
import type { EquipmentItem, ServiceRequest } from '../types';
import {
  computeTopUsersAnalytics,
  formatThaiDate,
  formatThaiDateTime,
  formatTimeRange,
  getStatusLabel,
  paginateItems,
  THAI_MONTHS_SHORT,
  type TopUserStat,
} from '../utils/workflow';
import { PaginationBar } from './PaginationBar';

interface AnalyticsViewProps {
  requests: ServiceRequest[];
  inventory: EquipmentItem[];
  selectedAcademicYear: string;
  onPrintRequest: (request: ServiceRequest) => void;
}

const PIE_COLORS = ['#0F294A', '#1D63B8', '#0284C7', '#64748B', '#D97706'];
const STATUS_COLORS = ['#16A34A', '#1D63B8', '#D97706', '#DC2626'];

export function AnalyticsView({
  requests,
  inventory,
  selectedAcademicYear,
  onPrintRequest,
}: AnalyticsViewProps) {
  const [tableTypeFilter, setTableTypeFilter] = useState<'all' | 'equipment' | 'studio'>('all');
  const [tableSearch, setTableSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [topUsersLimit, setTopUsersLimit] = useState<5 | 10 | 0>(5);

  useEffect(() => {
    setCurrentPage(1);
  }, [tableTypeFilter, tableSearch, selectedAcademicYear, pageSize]);

  const detailedAnalytics = useMemo(() => computeTopUsersAnalytics(requests), [requests]);

  // 1. Monthly BarChart Data (Last 6 months or active months in filtered year)
  const monthlyData = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ key: string; label: string; equipment: number; studio: number }> = [];

    if (selectedAcademicYear === 'all' || selectedAcademicYear === String(now.getFullYear() + 543)) {
      for (let i = 5; i >= 0; i -= 1) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = `${THAI_MONTHS_SHORT[d.getMonth()]} ${String((d.getFullYear() + 543) % 100)}`;
        buckets.push({ key, label, equipment: 0, studio: 0 });
      }
      for (const req of requests) {
        const dateStr = req.type === 'equipment' ? req.borrowDateTime : req.startDateTime;
        const key = dateStr.slice(0, 7);
        const bucket = buckets.find((b) => b.key === key);
        if (bucket) {
          if (req.type === 'equipment') bucket.equipment += 1;
          else bucket.studio += 1;
        }
      }
      return buckets;
    }

    // For historical/other academic years, group directly by the months present in that academic year
    const map = new Map<string, { key: string; label: string; equipment: number; studio: number }>();
    for (const req of requests) {
      const dateStr = req.type === 'equipment' ? req.borrowDateTime : req.startDateTime;
      const key = dateStr.slice(0, 7);
      const [yStr, mStr] = key.split('-');
      const y = Number.parseInt(yStr, 10);
      const m = Number.parseInt(mStr, 10) - 1;
      if (Number.isNaN(y) || Number.isNaN(m)) continue;
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: `${THAI_MONTHS_SHORT[m]} ${String((y + 543) % 100)}`,
          equipment: 0,
          studio: 0,
        });
      }
      const entry = map.get(key)!;
      if (req.type === 'equipment') entry.equipment += 1;
      else entry.studio += 1;
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [requests, selectedAcademicYear]);

  // 2. Top 5 Most Borrowed Equipment
  const topEquipmentData = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const req of requests) {
      if (req.type !== 'equipment') continue;
      for (const item of req.items) {
        const prev = counts.get(item.equipmentId);
        const shortName =
          item.equipmentName.length > 26
            ? `${item.equipmentName.slice(0, 26)}…`
            : item.equipmentName;
        counts.set(item.equipmentId, {
          name: shortName,
          count: (prev?.count ?? 0) + item.quantity,
        });
      }
    }

    return [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [requests]);

  // 3. Pie Chart: Requester Breakdown (Teacher vs Student)
  const requesterPieData = useMemo(() => {
    let teachers = 0;
    let students = 0;
    for (const req of requests) {
      if (req.requester.type === 'teacher') teachers += 1;
      else students += 1;
    }
    return [
      { name: 'ครู / บุคลากร', value: teachers },
      { name: 'นักเรียน', value: students },
    ].filter((d) => d.value > 0);
  }, [requests]);

  // 4. Pie Chart: Request Status Summary
  const statusPieData = useMemo(() => {
    let completed = 0;
    let activeLoan = 0;
    let pending = 0;
    let rejected = 0;

    for (const req of requests) {
      if (req.status === 'returned' || req.status === 'approved') completed += 1;
      else if (req.status === 'borrowed') activeLoan += 1;
      else if (req.status === 'rejected') rejected += 1;
      else pending += 1;
    }

    return [
      { name: 'อนุมัติ / คืนแล้ว', value: completed },
      { name: 'กำลังยืมใช้งาน', value: activeLoan },
      { name: 'รอดำเนินการ', value: pending },
      { name: 'ไม่อนุญาต', value: rejected },
    ].filter((d) => d.value > 0);
  }, [requests]);

  // 5. Complete Paginated Request Statistics Table
  const filteredTableRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return [...requests]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((req) => {
        if (tableTypeFilter !== 'all' && req.type !== tableTypeFilter) return false;
        if (q) {
          const text = [
            req.docNumber,
            req.academicYear,
            req.requester.fullName,
            req.type === 'equipment' ? req.purpose : req.activityName,
          ]
            .join(' ')
            .toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      });
  }, [requests, tableTypeFilter, tableSearch]);

  const paginatedTable = useMemo(
    () => paginateItems(filteredTableRows, currentPage, pageSize),
    [filteredTableRows, currentPage, pageSize]
  );

  const totalEquipmentRequests = requests.filter((r) => r.type === 'equipment').length;
  const totalStudioRequests = requests.filter((r) => r.type === 'studio').length;
  const totalStockUnits = inventory.reduce((sum, item) => sum + item.totalQty, 0);
  const availableStockUnits = inventory.reduce((sum, item) => sum + item.availableQty, 0);

  const yearLabel =
    selectedAcademicYear === 'all' ? 'ทุกปีการศึกษา' : `ปีการศึกษา ${selectedAcademicYear}`;

  const handleExportCsv = () => {
    const header = [
      'ปีการศึกษา',
      'เลขที่เอกสาร',
      'ประเภท',
      'วันที่ยื่นคำร้อง',
      'ผู้ขอใช้',
      'สถานะผู้ขอ',
      'รายละเอียด',
      'สถานะคำร้อง',
    ];
    const rows = requests.map((req) => [
      req.academicYear,
      req.docNumber,
      req.type === 'equipment' ? 'ยืมอุปกรณ์ (ศน.ศส.01)' : 'ขอใช้ห้องสตูดิโอ (ศน.ศส.02)',
      formatThaiDateTime(req.createdAt),
      req.requester.fullName,
      req.requester.type === 'teacher' ? 'ครู/บุคลากร' : 'นักเรียน',
      req.type === 'equipment' ? req.purpose : req.activityName,
      getStatusLabel(req.status),
    ]);
    const csvContent =
      '\uFEFF' +
      [header, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `รายงานสถิติศูนย์พัฒนาสื่อ_${selectedAcademicYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportTopUsersCsv = () => {
    const header = [
      'ปีการศึกษา',
      'กลุ่มผู้ใช้',
      'อันดับ',
      'ชื่อ-นามสกุล',
      'กลุ่มสาระฯ / ระดับชั้น',
      'ตำแหน่ง / รหัสนักเรียน',
      'จำนวนครั้งทั้งหมด',
      'ยืมอุปกรณ์ (ครั้ง)',
      'ใช้ห้องสตูดิโอ (ครั้ง)',
      'จำนวนอุปกรณ์ที่ยืมรวม (ชิ้น)',
      'อนุมัติ/เสร็จสิ้น (ครั้ง)',
      'ไม่อนุญาต (ครั้ง)',
      'ใช้บริการล่าสุด',
      'กิจกรรม/วัตถุประสงค์หลัก',
    ];
    const mapRows = (list: TopUserStat[], groupLabel: string) =>
      list.map((u, idx) => [
        selectedAcademicYear === 'all' ? 'ทุกปีการศึกษา' : selectedAcademicYear,
        groupLabel,
        idx + 1,
        u.fullName,
        u.departmentOrGrade,
        u.positionOrStudentId,
        u.totalRequests,
        u.equipmentRequests,
        u.studioRequests,
        u.totalBorrowedUnits,
        u.approvedOrCompletedCount,
        u.rejectedCount,
        u.latestUsedAt ? formatThaiDate(u.latestUsedAt) : '-',
        u.topActivityOrPurpose || '-',
      ]);

    const rows = [
      ...mapRows(detailedAnalytics.topTeachers, 'ครู / บุคลากร'),
      ...mapRows(detailedAnalytics.topStudents, 'นักเรียน'),
    ];
    const csvContent =
      '\uFEFF' +
      [header, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `อันดับผู้ใช้บริการสูงสุด_${selectedAcademicYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const displayedTeachers =
    topUsersLimit === 0
      ? detailedAnalytics.topTeachers
      : detailedAnalytics.topTeachers.slice(0, topUsersLimit);
  const displayedStudents =
    topUsersLimit === 0
      ? detailedAnalytics.topStudents
      : detailedAnalytics.topStudents.slice(0, topUsersLimit);

  const renderUserRankingList = (
    users: TopUserStat[],
    totalUnique: number,
    emptyText: string,
    accentClass: string,
    barFillClass: string
  ) => {
    if (users.length === 0) {
      return (
        <div className="py-10 text-center text-sm text-slate-500">{emptyText}</div>
      );
    }
    const maxCount = Math.max(1, users[0]?.totalRequests ?? 1);
    return (
      <div className="divide-y divide-slate-100">
        {users.map((u, index) => {
          const rank = index + 1;
          const pct = Math.max(8, Math.round((u.totalRequests / maxCount) * 100));
          const rankBadgeClass =
            rank === 1
              ? 'bg-amber-100 text-amber-800 border-amber-300'
              : rank === 2
              ? 'bg-slate-200 text-slate-800 border-slate-300'
              : rank === 3
              ? 'bg-orange-100 text-orange-800 border-orange-300'
              : 'bg-slate-50 text-slate-600 border-slate-200';
          return (
            <div
              key={u.key}
              className="py-3.5 px-5 sm:px-6 hover:bg-slate-50/70 transition-colors duration-150"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg border text-xs font-bold tabular-nums inline-flex items-center justify-center shrink-0 mt-0.5 ${rankBadgeClass}`}
                  >
                    {rank}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#131540] truncate">
                      {u.fullName}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {u.departmentOrGrade}
                      {u.positionOrStudentId ? ` · ${u.positionOrStudentId}` : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`font-display text-base font-bold tabular-nums ${accentClass}`}>
                    {u.totalRequests} ครั้ง
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    ล่าสุด {u.latestUsedAt ? formatThaiDate(u.latestUsedAt) : '-'}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 pl-10 space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barFillClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 tabular-nums">
                  <span>
                    ยืมอุปกรณ์ <strong className="text-slate-800">{u.equipmentRequests}</strong> ครั้ง
                    {u.totalBorrowedUnits > 0 ? ` (${u.totalBorrowedUnits} ชิ้น)` : ''}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    สตูดิโอ <strong className="text-slate-800">{u.studioRequests}</strong> ครั้ง
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    อนุมัติ/เสร็จสิ้น{' '}
                    <strong className="text-emerald-700">{u.approvedOrCompletedCount}</strong>
                  </span>
                </div>
                {u.topActivityOrPurpose && (
                  <div className="text-[11px] text-slate-500 truncate">
                    กิจกรรม/วัตถุประสงค์หลัก: <span className="text-slate-700">{u.topActivityOrPurpose}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {topUsersLimit !== 0 && totalUnique > users.length && (
          <div className="px-5 py-2.5 bg-slate-50/70 text-center text-xs text-slate-500">
            แสดง {users.length} อันดับแรกจากทั้งหมด {totalUnique} คน
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#1D63B8] tabular-nums">
            รายงานวิเคราะห์ข้อมูล · {yearLabel}
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F294A] mt-0.5">
            สถิติและรายงานการใช้บริการศูนย์พัฒนาสื่อฯ
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            สรุปข้อมูลการยืมอุปกรณ์สื่อเทคโนโลยี การจองห้องสตูดิโอ อันดับผู้ใช้บริการสูงสุด และข้อมูลเชิงวิเคราะห์แยกตามปีการศึกษา
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportTopUsersCsv}
            disabled={
              detailedAnalytics.topTeachers.length === 0 &&
              detailedAnalytics.topStudents.length === 0
            }
            className="px-3.5 py-2 text-xs font-medium bg-white hover:bg-slate-50 disabled:opacity-50 text-[#0F294A] border border-slate-300 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97]"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-600" />
            <span>ส่งออกอันดับผู้ใช้ CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2 text-xs font-medium bg-white hover:bg-slate-50 text-[#0F294A] border border-slate-300 rounded-lg inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
          >
            <Download className="w-4 h-4 text-[#1D63B8]" />
            <span>ส่งออกรายงาน CSV</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0, ease: 'easeOut' }}
          className="bg-[#131540] text-white rounded-2xl shadow-sm p-5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="text-xs font-medium text-white/80">คำร้องทั้งหมด ({yearLabel})</div>
          <div className="font-display text-2xl font-bold text-white tabular-nums mt-1.5">
            {requests.length}
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-[#F1416C] to-[#009EF7]" />
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.05, ease: 'easeOut' }}
          className="bg-white border border-slate-100 rounded-2xl shadow-sm p-5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="text-xs font-medium text-slate-500">ใบยืมอุปกรณ์ (ศน.ศส.01)</div>
          <div className="font-display text-2xl font-bold text-[#131540] tabular-nums mt-1.5">
            {totalEquipmentRequests}
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.1, ease: 'easeOut' }}
          className="bg-white border border-slate-100 rounded-2xl shadow-sm p-5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="text-xs font-medium text-slate-500">จองห้องสตูดิโอ (ศน.ศส.02)</div>
          <div className="font-display text-2xl font-bold text-[#009EF7] tabular-nums mt-1.5">
            {totalStudioRequests}
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.15, ease: 'easeOut' }}
          className="bg-white border border-slate-100 rounded-2xl shadow-sm p-5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="text-xs font-medium text-slate-500">อุปกรณ์พร้อมให้บริการ</div>
          <div className="font-display text-2xl font-bold text-emerald-600 tabular-nums mt-1.5">
            {availableStockUnits} / {totalStockUnits}
          </div>
        </motion.div>
      </div>

      {/* Analytical Depth Strip (Unique Users, Approval & Return Quality, Borrow Volume, Studio Reach) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-100 rounded-2xl shadow-xs p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1D63B8] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500">ผู้ใช้บริการทั้งหมด (ไม่ซ้ำคน)</div>
            <div className="font-display text-lg font-bold text-[#131540] tabular-nums mt-0.5">
              {detailedAnalytics.uniqueTeacherCount + detailedAnalytics.uniqueStudentCount} คน
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              ครู {detailedAnalytics.uniqueTeacherCount} · นักเรียน {detailedAnalytics.uniqueStudentCount}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-100 rounded-2xl shadow-xs p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500">อัตราอนุมัติ / คืนตรงเวลา</div>
            <div className="font-display text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
              {detailedAnalytics.approvalRatePct}% / {detailedAnalytics.onTimeReturnRatePct}%
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              คืนตรงกำหนด {detailedAnalytics.onTimeReturnedCount}/{detailedAnalytics.returnedCount} ครั้ง
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-100 rounded-2xl shadow-xs p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#131540] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500">ปริมาณการยืมอุปกรณ์สะสม</div>
            <div className="font-display text-lg font-bold text-[#131540] tabular-nums mt-0.5">
              {detailedAnalytics.totalBorrowedUnits} ชิ้น
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              ระยะเวลายืมเฉลี่ย {detailedAnalytics.avgBorrowDays} วัน/ครั้ง
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-100 rounded-2xl shadow-xs p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500">ผู้ร่วมกิจกรรมห้องสตูดิโอสะสม</div>
            <div className="font-display text-lg font-bold text-[#0F294A] tabular-nums mt-0.5">
              {detailedAnalytics.totalStudioAttendees} คน
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              จากคำร้องสตูดิโอ {totalStudioRequests} ครั้ง
            </div>
          </div>
        </div>
      </div>

      {/* Row 1: Monthly Bar Chart + Top 5 Equipment */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5"
      >
        <section className="lg:col-span-7 bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-[#131540]">
              ยอดการยืมอุปกรณ์และยอดใช้ห้องสตูดิโอรายเดือน
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              เปรียบเทียบจำนวนคำร้อง ศน.ศส.01 และ ศน.ศส.02 · {yearLabel}
            </p>
          </div>
          <div className="p-5 sm:p-6">
            {monthlyData.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-slate-500">
                ยังไม่มีข้อมูลสถิติในปีการศึกษาที่เลือก
              </div>
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="equipment"
                      name="ยืมอุปกรณ์ (ศน.ศส.01)"
                      fill="#0F294A"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="studio"
                      name="ใช้ห้องสตูดิโอ (ศน.ศส.02)"
                      fill="#2A7DE1"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-white border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              อันดับอุปกรณ์ที่ถูกยืมบ่อยที่สุด (Top 5 Equipment)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              นับจากจำนวนชิ้น/ชุดสะสมที่ถูกยืมทั้งหมด
            </p>
          </div>
          <div className="p-5 sm:p-6">
            {topEquipmentData.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-slate-500">
                ยังไม่มีประวัติการยืมอุปกรณ์ในปีการศึกษาที่เลือก
              </div>
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topEquipmentData}
                    layout="vertical"
                    margin={{ top: 8, right: 20, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      tick={{ fontSize: 11, fill: '#334155' }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="จำนวนที่ถูกยืม (ชิ้น/ชุด)"
                      fill="#1D63B8"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      </motion.div>

      {/* Top Frequent Service Users (Separated by Teachers/Staff vs Students) */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="space-y-4"
        data-testid="top-users-analytics-section"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#131540] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span>ผู้ขอใช้บริการมากครั้งที่สุด ({yearLabel})</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              จัดอันดับแยกครู/บุคลากร และนักเรียน พร้อมจำนวนครั้งยืมอุปกรณ์ ใช้ห้องสตูดิโอ ปริมาณอุปกรณ์ และวันที่ใช้บริการล่าสุด
            </p>
          </div>
          <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl self-start sm:self-auto">
            {(
              [
                [5, 'Top 5'],
                [10, 'Top 10'],
                [0, 'ทั้งหมด'],
              ] as const
            ).map(([limitVal, label]) => (
              <button
                key={limitVal}
                type="button"
                onClick={() => setTopUsersLimit(limitVal)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  topUsersLimit === limitVal
                    ? 'bg-[#131540] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#131540]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Top Teachers / Staff */}
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 sm:px-6 py-4 bg-[#F4F6FA] border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#131540] text-white flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4 text-[#36B5FF]" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-semibold text-[#0F294A] truncate">
                    ครู / บุคลากร ที่ใช้บริการมากที่สุด
                  </h3>
                  <p className="text-xs text-slate-500">
                    เรียงตามจำนวนครั้งที่ขอใช้บริการรวม (ศน.ศส.01 + ศน.ศส.02)
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#131540] bg-white border border-slate-200 px-2.5 py-1 rounded-lg tabular-nums whitespace-nowrap">
                {detailedAnalytics.uniqueTeacherCount} คน
              </span>
            </div>
            {renderUserRankingList(
              displayedTeachers,
              detailedAnalytics.uniqueTeacherCount,
              'ยังไม่มีประวัติการใช้บริการของครู/บุคลากรในปีการศึกษาที่เลือก',
              'text-[#131540]',
              'bg-[#131540]'
            )}
          </div>

          {/* Top Students */}
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 sm:px-6 py-4 bg-[#F4F6FA] border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#009EF7] text-white flex items-center justify-center shrink-0">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-semibold text-[#0F294A] truncate">
                    นักเรียน ที่ใช้บริการมากที่สุด
                  </h3>
                  <p className="text-xs text-slate-500">
                    เรียงตามจำนวนครั้งที่ขอใช้บริการรวม พร้อมระดับชั้นและรหัสนักเรียน
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-[#009EF7] bg-white border border-sky-200 px-2.5 py-1 rounded-lg tabular-nums whitespace-nowrap">
                {detailedAnalytics.uniqueStudentCount} คน
              </span>
            </div>
            {renderUserRankingList(
              displayedStudents,
              detailedAnalytics.uniqueStudentCount,
              'ยังไม่มีประวัติการใช้บริการของนักเรียนในปีการศึกษาที่เลือก',
              'text-[#1D63B8]',
              'bg-[#009EF7]'
            )}
          </div>
        </div>

        {/* Department & Grade Breakdown for Further Analysis */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 sm:px-6 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#131540]" />
                <h3 className="font-display text-sm font-semibold text-[#0F294A]">
                  สรุปการใช้บริการตามกลุ่มสาระฯ / กลุ่มงาน (ครู)
                </h3>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {detailedAnalytics.departmentBreakdown.length} กลุ่มงาน
              </span>
            </div>
            <div className="p-5 space-y-3">
              {detailedAnalytics.departmentBreakdown.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  ไม่มีข้อมูลกลุ่มสาระฯ ในปีการศึกษาที่เลือก
                </div>
              ) : (
                detailedAnalytics.departmentBreakdown.slice(0, 8).map((dep) => {
                  const maxVal = Math.max(
                    1,
                    detailedAnalytics.departmentBreakdown[0]?.totalRequests ?? 1
                  );
                  const pct = Math.max(8, Math.round((dep.totalRequests / maxVal) * 100));
                  return (
                    <div key={dep.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 truncate">{dep.name}</span>
                        <span className="text-slate-600 tabular-nums shrink-0">
                          <strong className="text-[#131540]">{dep.totalRequests}</strong> ครั้ง ·{' '}
                          {dep.uniqueUsers} คน
                          {dep.totalBorrowedUnits > 0 ? ` · ${dep.totalBorrowedUnits} ชิ้น` : ''}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#131540] to-[#1D63B8]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 sm:px-6 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#009EF7]" />
                <h3 className="font-display text-sm font-semibold text-[#0F294A]">
                  สรุปการใช้บริการตามระดับชั้น / ห้อง (นักเรียน)
                </h3>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {detailedAnalytics.gradeBreakdown.length} ห้อง/ระดับชั้น
              </span>
            </div>
            <div className="p-5 space-y-3">
              {detailedAnalytics.gradeBreakdown.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  ไม่มีข้อมูลระดับชั้นนักเรียนในปีการศึกษาที่เลือก
                </div>
              ) : (
                detailedAnalytics.gradeBreakdown.slice(0, 8).map((gr) => {
                  const maxVal = Math.max(
                    1,
                    detailedAnalytics.gradeBreakdown[0]?.totalRequests ?? 1
                  );
                  const pct = Math.max(8, Math.round((gr.totalRequests / maxVal) * 100));
                  return (
                    <div key={gr.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 truncate">{gr.name}</span>
                        <span className="text-slate-600 tabular-nums shrink-0">
                          <strong className="text-[#1D63B8]">{gr.totalRequests}</strong> ครั้ง ·{' '}
                          {gr.uniqueUsers} คน
                          {gr.totalBorrowedUnits > 0 ? ` · ${gr.totalBorrowedUnits} ชิ้น` : ''}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#009EF7] to-[#36B5FF]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </motion.section>

      {/* Row 2: Pie Charts (Requester Group & Status Distribution) */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="grid grid-cols-1 md:grid-cols-2 gap-6"
      >
        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 sm:px-6 py-4 bg-[#F4F6FA] border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              สัดส่วนผู้ขอรับบริการตามกลุ่มผู้ใช้
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              เปรียบเทียบสัดส่วนคำร้องระหว่างครู/บุคลากร และนักเรียน
            </p>
          </div>
          <div className="p-5 sm:p-6">
            {requesterPieData.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-slate-500">
                ไม่มีข้อมูลในปีการศึกษาที่เลือก
              </div>
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={requesterPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="48%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                      label={({ name, percent }) => `${name} ${Math.round((percent ?? 0) * 100)}%`}
                    >
                      {requesterPieData.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 sm:px-6 py-4 bg-[#F4F6FA] border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-[#0F294A]">
              สัดส่วนสถานะคำร้องทั้งหมดในระบบ
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              จำแนกตามสถานะการอนุมัติ การใช้งาน และการส่งคืนอุปกรณ์
            </p>
          </div>
          <div className="p-5 sm:p-6">
            {statusPieData.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-slate-500">
                ไม่มีข้อมูลในปีการศึกษาที่เลือก
              </div>
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="48%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                      label={({ name, value }) => `${name} (${value})`}
                    >
                      {statusPieData.map((entry, idx) => (
                        <Cell key={entry.name} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      </motion.div>

      {/* Complete Paginated Request Statistics Table */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.08 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden"
      >
        <div className="px-6 py-4 bg-white border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#131540]">
              ตารางสถิติและรายการคำร้องทั้งหมด ({yearLabel})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              แสดงข้อมูลคำร้องทั้งหมดแบบแบ่งหน้า พร้อมกำหนดจำนวนรายการต่อหน้าได้
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex p-1 bg-[#F5F8FA] border border-slate-200/70 rounded-xl">
              {(
                [
                  ['all', 'ทั้งหมด'],
                  ['equipment', 'ศน.ศส.01'],
                  ['studio', 'ศน.ศส.02'],
                ] as const
              ).map(([val, label]) => {
                const isActive = tableTypeFilter === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTableTypeFilter(val)}
                    className={`relative px-3 py-1 text-xs font-semibold rounded-lg transition-colors duration-150 cursor-pointer ${
                      isActive ? 'text-white' : 'text-slate-600 hover:text-[#131540]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="analyticsTableTypeFilter"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 bg-[#131540] rounded-lg shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="ค้นหาในตารางสถิติคำร้อง"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="ค้นหาเลขที่ / ผู้ขอ / กิจกรรม..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">เลขที่เอกสาร</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">ปีการศึกษา</th>
                <th className="py-3 px-4 font-semibold">ประเภทและรายละเอียด</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">ผู้ขอใช้</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">วันที่-เวลาใช้งาน (24 ชม.)</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">สถานะ</th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">เอกสาร</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {paginatedTable.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    ไม่พบรายการคำร้องตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                paginatedTable.items.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors duration-150">
                    <td className="py-3 px-4 font-semibold text-[#0F294A] tabular-nums whitespace-nowrap">
                      {req.docNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {req.academicYear}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-medium text-slate-900 truncate">
                        {req.type === 'equipment' ? req.purpose : req.activityName}
                      </div>
                      <div
                        className={`text-xs font-medium ${
                          req.type === 'equipment' ? 'text-[#0F294A]/80' : 'text-[#1D63B8]'
                        }`}
                      >
                        {req.type === 'equipment'
                          ? `ศน.ศส.01 · ${req.items.length} รายการ`
                          : `ศน.ศส.02 · ห้องสตูดิโอ (${req.attendeeCount} คน)`}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-slate-900">{req.requester.fullName}</div>
                      <div className="text-xs text-slate-500">
                        {req.requester.type === 'teacher'
                          ? req.requester.department || 'ครู/บุคลากร'
                          : `นักเรียน ชั้น ${req.requester.grade || '-'}`}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {req.type === 'equipment'
                        ? `${formatThaiDateTime(req.borrowDateTime)} – ${formatThaiDate(
                            req.returnDateTime
                          )}`
                        : `${formatThaiDate(req.startDateTime)} ${formatTimeRange(
                            req.startDateTime,
                            req.endDateTime
                          )}`}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          req.status === 'approved' || req.status === 'returned'
                            ? 'text-emerald-700'
                            : req.status === 'rejected'
                            ? 'text-red-600'
                            : req.status === 'borrowed'
                            ? 'text-[#1D63B8]'
                            : 'text-amber-700'
                        }`}
                      >
                        {getStatusLabel(req.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onPrintRequest(req)}
                        aria-label={`พิมพ์เอกสาร ${req.docNumber}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-[#0F294A] border border-slate-200 rounded-md bg-white hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.97] transition-all duration-150 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.section>

      <PaginationBar
        label="แบ่งหน้าตารางสถิติคำร้อง"
        currentPage={paginatedTable.currentPage}
        totalPages={paginatedTable.totalPages}
        totalItems={paginatedTable.totalItems}
        startIndex={paginatedTable.startIndex}
        endIndex={paginatedTable.endIndex}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
