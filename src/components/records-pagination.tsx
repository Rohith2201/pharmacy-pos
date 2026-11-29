"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type PageSize = 25 | 50 | 100;

export function useRecordsPagination<T>(items: T[]) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(25);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = items.length ? (currentPage - 1) * pageSize : 0;
  const pageItems = items.slice(start, start + pageSize);

  function changePageSize(nextSize: PageSize) {
    setPageSize(nextSize);
    setPage(1);
  }

  return {
    pageItems,
    pagination: (
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-3 text-sm text-slate-500">
        <span>
          {items.length ? `Showing ${start + 1}–${start + pageItems.length}` : "Showing 0"} of {items.length} records
        </span>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2">
            <span>Rows</span>
            <select
              aria-label="Records per page"
              value={pageSize}
              onChange={(event) => changePageSize(Number(event.target.value) as PageSize)}
              className="rounded-lg bg-slate-100 px-2.5 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => setPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            aria-label="Previous page"
            title="Previous page"
            className="rounded-lg bg-slate-100 p-2 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200"
          >
            <ChevronLeft size={17} />
          </button>
          <span className="min-w-16 text-center text-xs">Page {currentPage} / {pageCount}</span>
          <button
            type="button"
            onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
            disabled={currentPage >= pageCount}
            aria-label="Next page"
            title="Next page"
            className="rounded-lg bg-slate-100 p-2 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200"
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
    ),
  };
}
