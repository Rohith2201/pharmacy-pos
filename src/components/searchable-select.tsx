"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";

type SearchableSelectProps<T> = {
  items: T[];
  value: string;
  onChange: (value: string) => void;
  getValue: (item: T) => string;
  getLabel: (item: T) => string;
  getDescription?: (item: T) => string;
  placeholder?: string;
  required?: boolean;
  "aria-label"?: string;
};

export function SearchableSelect<T>({
  items,
  value,
  onChange,
  getValue,
  getLabel,
  getDescription,
  placeholder = "Search...",
  required = false,
  "aria-label": ariaLabel,
}: SearchableSelectProps<T>) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const selected = items.find((item) => getValue(item) === value);
  const filteredItems = useMemo(() => {
    const search = query.trim().toLowerCase();
    return items.filter(
      (item) => !search || getLabel(item).toLowerCase().includes(search),
    );
  }, [items, query, getLabel]);

  return (
    <div className="relative">
      <div className="relative">
        <input
          required={required && !selected}
          value={selected && !open ? getLabel(selected) : query}
          onChange={(event) => {
            setQuery(event.target.value);
            onChange("");
            setOpen(true);
          }}
          onFocus={() => {
            setQuery("");
            setOpen(true);
          }}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          placeholder={selected && !open ? getLabel(selected) : placeholder}
          aria-label={ariaLabel}
          className="w-full rounded-lg border bg-white p-2.5 pr-9 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        {(query || selected) && (
          <button
            type="button"
            aria-label="Clear selection"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery("");
              onChange("");
              setOpen(true);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700"
          >
            <X size={15} />
          </button>
        )}
      </div>
      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-lg border bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          {filteredItems.length ? (
            filteredItems.map((item) => (
              <button
                type="button"
                key={getValue(item)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(getValue(item));
                  setQuery("");
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-blue-50 dark:hover:bg-slate-700"
              >
                <span className="truncate">{getLabel(item)}</span>
                {getDescription && (
                  <span className="ml-3 shrink-0 text-xs text-slate-500">
                    {getDescription(item)}
                  </span>
                )}
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-sm text-slate-500">
              No matching options.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
