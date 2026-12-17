import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  pageSize: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  label?: string;
}

export function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  pageSize,
  pageSizeOptions = [5, 10, 20, 50],
  onPageChange,
  onPageSizeChange,
  label = 'การแบ่งหน้า',
}: PaginationBarProps) {
  const pageNumbers: number[] = [];
  for (let p = 1; p <= totalPages; p += 1) {
    if (
      p === 1 ||
      p === totalPages ||
      (p >= currentPage - 1 && p <= currentPage + 1)
    ) {
      pageNumbers.push(p);
    }
  }

  return (
    <div
      aria-label={label}
      className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          แสดง{' '}
          <strong className="font-semibold text-[#0F294A]">
            {startIndex}–{endIndex}
          </strong>{' '}
          จากทั้งหมด{' '}
          <strong className="font-semibold text-[#0F294A]">{totalItems}</strong> รายการ
        </span>

        <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
          |
        </span>

        <label className="inline-flex items-center gap-2">
          <span>แสดงต่อหน้า</span>
          <select
            aria-label={`${label} จำนวนรายการต่อหน้า`}
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number.parseInt(e.target.value, 10))}
            className="px-2 py-1 text-xs font-medium text-[#0F294A] border border-slate-300 rounded-md bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D63B8] cursor-pointer"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} รายการ
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-1 self-end sm:self-auto">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="หน้าก่อนหน้า"
          className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">ก่อนหน้า</span>
        </button>

        {pageNumbers.map((pageNum, idx) => {
          const prev = pageNumbers[idx - 1];
          const showEllipsis = prev !== undefined && pageNum - prev > 1;
          return (
            <span key={pageNum} className="inline-flex items-center gap-1">
              {showEllipsis && <span className="px-1 text-slate-400">…</span>}
              <button
                type="button"
                onClick={() => onPageChange(pageNum)}
                aria-current={pageNum === currentPage ? 'page' : undefined}
                className={`min-w-[30px] h-[30px] px-2 rounded-md text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                  pageNum === currentPage
                    ? 'bg-[#0F294A] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {pageNum}
              </button>
            </span>
          );
        })}

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="หน้าถัดไป"
          className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
        >
          <span className="hidden sm:inline">ถัดไป</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
