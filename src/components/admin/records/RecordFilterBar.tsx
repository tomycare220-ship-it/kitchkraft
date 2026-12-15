import React from 'react';
import {
  Search,
  Calendar,
  ArrowUpDown,
  RotateCcw,
  Archive,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';

export interface RecordStatusOption {
  value: string;
  label: string;
}

export interface RecordSortOption {
  value: string;
  label: string;
}

export interface RecordFilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  statusOptions?: RecordStatusOption[];
  status?: string;
  onStatusChange?: (val: string) => void;
  archivedMode?: 'active' | 'archived' | 'all';
  onArchivedModeChange?: (mode: 'active' | 'archived' | 'all') => void;
  archivedLabel?: string;
  activeCount?: number;
  archivedCount?: number;
  dateFrom?: string;
  onDateFromChange?: (val: string) => void;
  dateTo?: string;
  onDateToChange?: (val: string) => void;
  sortOptions?: RecordSortOption[];
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  onSortChange?: (sortBy: string, sortDir: 'asc' | 'desc') => void;
  onClearFilters: () => void;
  extraRight?: React.ReactNode;
}

export const RecordFilterBar: React.FC<RecordFilterBarProps> = ({
  search,
  onSearchChange,
  searchPlaceholder = 'Search records by name, ID, reference...',
  statusOptions,
  status,
  onStatusChange,
  archivedMode,
  onArchivedModeChange,
  archivedLabel = 'Archived',
  activeCount,
  archivedCount,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  sortOptions,
  sortBy,
  sortDir = 'desc',
  onSortChange,
  onClearFilters,
  extraRight,
}) => {
  const hasActiveFilters =
    Boolean(search.trim()) ||
    Boolean(status && status !== 'all') ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(archivedMode && archivedMode !== 'active');

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0B2D5C] focus:ring-2 focus:ring-[#0B2D5C]/10 transition-all"
          />
        </div>

        {/* Status Dropdown */}
        {statusOptions && statusOptions.length > 0 && onStatusChange && (
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={status || 'all'}
              onChange={(e) => onStatusChange(e.target.value)}
              aria-label="Filter by status"
              className="px-2.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:bg-white focus:border-[#0B2D5C]"
            >
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Date Range */}
        {onDateFromChange && onDateToChange && (
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="date"
              value={dateFrom || ''}
              onChange={(e) => onDateFromChange(e.target.value)}
              aria-label="From date"
              className="text-xs font-medium bg-transparent text-slate-700 focus:outline-none tabular-nums"
            />
            <span className="text-[11px] text-slate-400 font-semibold">to</span>
            <input
              type="date"
              value={dateTo || ''}
              onChange={(e) => onDateToChange(e.target.value)}
              aria-label="To date"
              className="text-xs font-medium bg-transparent text-slate-700 focus:outline-none tabular-nums"
            />
          </div>
        )}

        {/* Sort */}
        {sortOptions && sortOptions.length > 0 && onSortChange && (
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1">
            <select
              value={sortBy || sortOptions[0].value}
              onChange={(e) => onSortChange(e.target.value, sortDir)}
              aria-label="Sort records by"
              className="px-2 py-1 text-xs font-semibold bg-transparent text-slate-700 focus:outline-none"
            >
              {sortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                onSortChange(
                  sortBy || sortOptions[0].value,
                  sortDir === 'asc' ? 'desc' : 'asc'
                )
              }
              title={sortDir === 'asc' ? 'Ascending order' : 'Descending order'}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded hover:border-[#0B2D5C] hover:text-[#0B2D5C] transition-colors"
            >
              <ArrowUpDown className="w-3 h-3" />
              {sortDir === 'asc' ? 'Asc' : 'Desc'}
            </button>
          </div>
        )}

        {/* Clear Filters */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear Filters
          </button>
        )}

        {extraRight && <div className="ml-auto flex items-center gap-2">{extraRight}</div>}
      </div>

      {/* Active / Archived / All Segmented Switch */}
      {archivedMode && onArchivedModeChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => onArchivedModeChange('active')}
              className={`px-3 py-1 text-xs font-bold rounded-md transition-colors ${
                archivedMode === 'active'
                  ? 'bg-[#0B2D5C] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active{typeof activeCount === 'number' ? ` (${activeCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => onArchivedModeChange('archived')}
              className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-bold rounded-md transition-colors ${
                archivedMode === 'archived'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Archive className="w-3 h-3" />
              {archivedLabel}
              {typeof archivedCount === 'number' ? ` (${archivedCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => onArchivedModeChange('all')}
              className={`px-3 py-1 text-xs font-bold rounded-md transition-colors ${
                archivedMode === 'all'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Records
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export interface RecordPaginationBarProps {
  page: number;
  totalPages: number;
  totalCount: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

export const RecordPaginationBar: React.FC<RecordPaginationBarProps> = ({
  page,
  totalPages,
  totalCount,
  startIndex,
  endIndex,
  onPageChange,
  itemLabel = 'records',
}) => {
  if (totalCount === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-t border-slate-200 text-xs">
      <div className="text-slate-600 font-medium tabular-nums">
        Showing <span className="font-bold text-slate-900">{startIndex}</span>–
        <span className="font-bold text-slate-900">{endIndex}</span> of{' '}
        <span className="font-bold text-slate-900">{totalCount}</span> {itemLabel}
      </div>
      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Previous
          </button>
          <span className="px-2.5 py-1.5 font-bold text-slate-700 tabular-nums">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
