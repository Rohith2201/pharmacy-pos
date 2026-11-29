"use client";

import type { FormEventHandler, ReactNode } from "react";
import { Search } from "lucide-react";

export type RecordFilterOption = {
  value: string;
  label: string;
};

export type RecordFilterField = {
  key: string;
  type: "search" | "date" | "select";
  label?: string;
  placeholder?: string;
  emptyOption?: string;
  options?: RecordFilterOption[];
  minKey?: string;
  maxKey?: string;
  required?: boolean;
};

export function RecordsFilterBar({
  fields,
  values,
  onChange,
  onSubmit,
  submitLabel,
  submitDisabled,
  onClear,
  children,
  className = "",
}: {
  fields: RecordFilterField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  submitLabel?: string;
  submitDisabled?: boolean;
  onClear?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  function handleSubmit(
    event: Parameters<FormEventHandler<HTMLFormElement>>[0],
  ) {
    event.preventDefault();
    onSubmit?.(event);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex flex-wrap items-center gap-2 rounded-2xl p-2 dark:bg-slate-900/60 ${className}`}
    >
      {fields.map((field) => {
        const commonClass =
          "rounded-xl bg-slate-100 px-3 py-2.5 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/30 dark:bg-slate-800 dark:text-slate-200";
        if (field.type === "select") {
          return (
            <select
              key={field.key}
              aria-label={field.label || field.emptyOption || field.key}
              value={values[field.key] || ""}
              onChange={(event) => onChange(field.key, event.target.value)}
              className={commonClass}
            >
              <option value="">
                {field.emptyOption || field.label || "All"}
              </option>
              {(field.options || []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          );
        }
        if (field.type === "date") {
          return (
            <label key={field.key} className="text-xs text-slate-500">
              {field.label && <span className="sr-only">{field.label}</span>}
              <input
                aria-label={field.label || field.key}
                type="date"
                value={values[field.key] || ""}
                min={
                  field.minKey ? values[field.minKey] || undefined : undefined
                }
                max={
                  field.maxKey ? values[field.maxKey] || undefined : undefined
                }
                onChange={(event) => onChange(field.key, event.target.value)}
                className={commonClass}
              />
            </label>
          );
        }
        return (
          <div key={field.key} className="relative min-w-48 flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              aria-label={field.label || field.placeholder || field.key}
              type="search"
              required={field.required}
              value={values[field.key] || ""}
              onChange={(event) => onChange(field.key, event.target.value)}
              placeholder={field.placeholder || field.label || "Search"}
              className={`w-full ${commonClass} pl-9`}
            />
          </div>
        );
      })}
      {children}
      <button
        type="submit"
        disabled={submitDisabled}
        className="inline-flex h-10 min-w-24 items-center justify-center rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {submitLabel || "Search"}
      </button>
      <button
        type="button"
        onClick={() => {
          if (onClear) {
            onClear();
            return;
          }
          fields.forEach((field) => onChange(field.key, ""));
        }}
        className="rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        Clear
      </button>
    </form>
  );
}
