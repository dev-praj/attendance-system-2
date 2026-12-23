import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Button } from './Button';
import { EmptyState } from './StatusStates';

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  csvValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export interface FilterDef<T> {
  id: string;
  label: string;
  options: Array<{ label: string; value: string }>;
  predicate: (row: T, selectedValue: string) => boolean;
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportRowsToCsv<T>(
  filename: string,
  columns: ColumnDef<T>[],
  rows: T[],
): void {
  const exportable = columns.filter((c) => c.csvValue);
  const headers = exportable.map((c) => escapeCsvCell(c.header)).join(',');
  const lines = rows.map((row) =>
    exportable.map((c) => escapeCsvCell(c.csvValue!(row))).join(','),
  );
  const blob = new Blob([[headers, ...lines].join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder = 'Search...',
  searchText,
  filters = [],
  pageSize = 10,
  exportFilename,
  emptyTitle,
  emptyDescription,
  headerActions,
}: {
  rows: T[];
  columns: ColumnDef<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchText: (row: T) => string;
  filters?: FilterDef<T>[];
  pageSize?: number;
  exportFilename?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  headerActions?: React.ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && !searchText(row).toLowerCase().includes(q)) return false;
      for (const f of filters) {
        const val = filterValues[f.id];
        if (val && val !== 'ALL' && !f.predicate(row, val)) return false;
      }
      return true;
    });
  }, [rows, query, searchText, filters, filterValues]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const getVal = col.sortValue;
    return [...filtered].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, columns, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, safePage, pageSize]);

  const handleSort = (key: string) => {
    setPage(1);
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="ui-input py-1.5 pl-9 pr-3"
            />
          </div>

          {filters.map((f) => (
            <select
              key={f.id}
              aria-label={f.label}
              value={filterValues[f.id] ?? 'ALL'}
              onChange={(e) => {
                setFilterValues((prev) => ({ ...prev, [f.id]: e.target.value }));
                setPage(1);
              }}
              className="ui-select py-1.5"
            >
              <option value="ALL">All {f.label.toLowerCase()}</option>
              {f.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          {exportFilename ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportRowsToCsv(exportFilename, columns, sorted)}
              disabled={sorted.length === 0}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </Button>
          ) : null}
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="overflow-hidden rounded-panel border border-border bg-surface">
          <div className="max-h-[68vh] overflow-auto">
            <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
              <thead className="sticky top-0 z-10 bg-surface-2 text-xs font-semibold text-ink-muted">
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className={`border-b border-border px-4 py-3 whitespace-nowrap ${col.className ?? ''}`}
                    >
                      {col.sortValue ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1 transition-colors hover:text-ink"
                        >
                          {col.header}
                          {sortKey === col.key ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-45" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paged.map((row) => (
                  <motion.tr
                    key={rowKey(row)}
                    layout="position"
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="transition-colors hover:bg-surface-2/60"
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 text-ink border-b border-border/70 ${col.className ?? ''}`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-2 border-t border-border bg-surface-2/60 px-4 py-2.5 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
            <span className="tabular-nums">
              Showing {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, sorted.length)} of {sorted.length}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                aria-label="Previous page"
                className="h-7 w-7 px-0"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <span className="px-2 font-medium text-ink tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                aria-label="Next page"
                className="h-7 w-7 px-0"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
