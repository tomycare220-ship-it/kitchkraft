import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, Check, Layers, X } from 'lucide-react';
import { IndustrialMachineryCategoryRecord } from '../../types';

interface MachineryCategoryDropdownProps {
  categories: IndustrialMachineryCategoryRecord[];
  selectedCategory: string; // 'all' or category name
  allPublishedCount: number;
  onSelectCategory: (categoryName: string) => void;
}

export const MachineryCategoryDropdown: React.FC<MachineryCategoryDropdownProps> = ({
  categories,
  selectedCategory,
  allPublishedCount,
  onSelectCategory,
}) => {
  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const options = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const allOpt = {
      id: 'all',
      name: 'All Categories',
      value: 'all',
      count: allPublishedCount,
    };
    const catOpts = categories
      .filter((c) => c.active !== false)
      .map((c) => ({
        id: c.id,
        name: c.name,
        value: c.name,
        count: typeof c.productCount === 'number' ? c.productCount : 0,
      }));

    if (!q) return [allOpt, ...catOpts];
    const filteredCats = catOpts.filter((c) => c.name.toLowerCase().includes(q));
    return 'all categories'.includes(q) ? [allOpt, ...filteredCats] : filteredCats;
  }, [categories, allPublishedCount, filterText]);

  useEffect(() => {
    if (open) {
      setHighlightedIndex(0);
      const t = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    } else {
      setFilterText('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const activeLabel =
    selectedCategory && selectedCategory !== 'all'
      ? selectedCategory
      : 'Select Machinery Category';

  const handleChoose = (value: string) => {
    onSelectCategory(value);
    setOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (options.length > 0 ? (prev + 1) % options.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        options.length > 0 ? (prev - 1 + options.length) % options.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = options[highlightedIndex];
      if (target) handleChoose(target.value);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full lg:w-[270px] shrink-0">
      <button
        type="button"
        data-testid="machinery-category-dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`w-full h-12 px-3.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
          open
            ? 'border-[#0B2D5C] ring-2 ring-[#0B2D5C]/15 bg-white'
            : selectedCategory !== 'all'
            ? 'border-[#07834B] bg-emerald-50/40 text-slate-900'
            : 'border-slate-300 bg-white hover:border-slate-400 text-slate-800'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Layers
            className={`w-4 h-4 shrink-0 ${
              selectedCategory !== 'all' ? 'text-[#07834B]' : 'text-[#0B2D5C]'
            }`}
          />
          <span className="text-xs sm:text-sm font-bold truncate">{activeLabel}</span>
        </div>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-slate-500 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#0B2D5C]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Machinery Categories"
          data-testid="machinery-category-dropdown-panel"
          className="absolute left-0 right-0 lg:w-[340px] mt-2 z-40 bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
        >
          {/* Search input inside dropdown */}
          <div className="p-2.5 border-b border-slate-100 bg-slate-50/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                data-testid="machinery-category-search-input"
                value={filterText}
                onChange={(e) => {
                  setFilterText(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Search categories..."
                className="w-full pl-8 pr-7 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#0B2D5C]/25 focus:border-[#0B2D5C]"
              />
              {filterText && (
                <button
                  type="button"
                  onClick={() => setFilterText('')}
                  aria-label="Clear category search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Category List */}
          <div className="max-h-72 overflow-y-auto py-1.5 divide-y divide-slate-50">
            {options.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                No machinery categories match &ldquo;{filterText}&rdquo;
              </div>
            ) : (
              options.map((opt, idx) => {
                const isSelected =
                  (opt.value === 'all' && (!selectedCategory || selectedCategory === 'all')) ||
                  opt.value.toLowerCase() === selectedCategory.toLowerCase();
                const isHighlighted = idx === highlightedIndex;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-testid={`machinery-cat-opt-${opt.value === 'all' ? 'all' : idx}`}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleChoose(opt.value)}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 text-[#07834B] font-extrabold'
                        : isHighlighted
                        ? 'bg-slate-100 text-slate-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'opacity-100 text-[#07834B]' : 'opacity-0'
                        }`}
                      />
                      <span className="truncate">{opt.name}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                        isSelected
                          ? 'bg-[#07834B] text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
