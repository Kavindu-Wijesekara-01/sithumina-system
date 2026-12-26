"use client";

/** One plain table, used by every simple report: sort by any heading, export and print. */
import { Fragment, useState, type ReactNode } from "react";
import { downloadCsv, ReportButtons, usePrint } from "./report-tools";

export interface Column<T> {
  label: string;
  /** What is sorted and exported. Null is an empty cell. */
  value: (row: T) => string | number | null;
  show?: (row: T) => ReactNode;
  /** The figure under the column. */
  total?: (rows: T[]) => ReactNode;
}

export const sumOf = <T,>(rows: T[], of: (row: T) => number | null) => Math.round(rows.reduce((s, r) => s + (of(r) || 0), 0) * 1000) / 1000;
export const rs = (n: number) => `Rs. ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
export const count = (n: number, places = 1) => n.toLocaleString("en-US", { maximumFractionDigits: places });

export function LinkButton({ children, onClick, expanded }: { children: ReactNode; onClick: () => void; expanded?: boolean }) {
  return (
    <button type="button" aria-expanded={expanded} onClick={onClick} className="cursor-pointer text-left font-semibold underline decoration-gray-300 underline-offset-2">
      {children}
    </button>
  );
}

function Table<T>({ name, columns, rows, keyOf, sort, onSort, openKey, detail }: {
  name: string;
  columns: Column<T>[];
  rows: T[];
  keyOf: (row: T) => string;
  sort?: { label: string; down: boolean };
  onSort?: (label: string) => void;
  openKey?: string;
  detail?: (row: T) => ReactNode;
}) {
  // A column of words reads from the left, figures from the right
  const words = new Set(columns.filter((c) => rows.some((r) => typeof c.value(r) === "string")).map((c) => c.label));
  const side = (c: Column<T>) => (words.has(c.label) ? "text-left" : "text-right whitespace-nowrap tabular-nums");
  return (
    <table data-testid={name} className="w-full border-collapse text-sm text-gray-900">
      <thead className="border-b-2 border-gray-300 bg-gray-50 text-xs text-gray-700">
        <tr>
          {columns.map((c) => (
            <th key={c.label} aria-sort={sort?.label === c.label ? (sort.down ? "descending" : "ascending") : undefined} className={`px-3 py-2 font-semibold ${side(c)}`}>
              {onSort ? (
                <button type="button" onClick={() => onSort(c.label)} className={`cursor-pointer ${sort?.label === c.label ? "font-bold underline" : ""}`}>{c.label}</button>
              ) : (
                c.label
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {rows.map((r) => (
          <Fragment key={keyOf(r)}>
            <tr data-key={keyOf(r)}>
              {columns.map((c) => {
                const value = c.value(r);
                return (
                  <td key={c.label} className={`px-3 py-2 ${side(c)}`}>
                    {value === null || value === "" ? "-" : c.show ? c.show(r) : typeof value === "number" ? count(value) : value}
                  </td>
                );
              })}
            </tr>
            {detail && openKey === keyOf(r) && (
              <tr>
                <td colSpan={columns.length} className="bg-gray-50 p-3">{detail(r)}</td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
      {rows.length > 1 && columns.some((c) => c.total) && (
        <tfoot>
          <tr className="border-t-2 border-gray-300 font-bold">
            {columns.map((c, i) => (
              <td key={c.label} className={`px-3 py-2 ${side(c)}`}>{c.total ? c.total(rows) : i === 0 ? "Total" : ""}</td>
            ))}
          </tr>
        </tfoot>
      )}
    </table>
  );
}

export default function ReportTable<T>({ name, title, columns, rows, keyOf, sortBy, down = true, openKey, detail, controls, loading, failed, empty }: {
  /** Used for the CSV file and to find the table. */
  name: string;
  title: string;
  columns: Column<T>[];
  rows: T[];
  keyOf: (row: T) => string;
  sortBy: string;
  down?: boolean;
  openKey?: string;
  detail?: (row: T) => ReactNode;
  controls?: ReactNode;
  loading: boolean;
  failed: boolean;
  empty: string;
}) {
  const [sort, setSort] = useState({ label: sortBy, down });
  const { print, sheet } = usePrint();
  const by = columns.find((c) => c.label === sort.label) || columns[0];
  const sorted = [...rows].sort((a, b) => {
    const x = by.value(a);
    const y = by.value(b);
    // Empty cells stay at the end either way
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return sort.down ? -order : order;
  });
  const onSort = (label: string) => setSort((s) => ({ label, down: s.label === label ? !s.down : true }));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">{controls}</div>
        <ReportButtons
          disabled={loading || failed || !rows.length}
          onPrint={print}
          onCsv={() => downloadCsv(name, [columns.map((c) => c.label), ...sorted.map((r) => columns.map((c) => c.value(r)))])}
        />
      </div>
      {failed && (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          Some records could not be loaded, so these figures are incomplete.
        </p>
      )}
      {loading ? (
        <p role="status" className="text-sm text-gray-500">Loading...</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          {rows.length ? (
            <Table name={name} columns={columns} rows={sorted} keyOf={keyOf} sort={sort} onSort={onSort} openKey={openKey} detail={detail} />
          ) : (
            <p className="p-6 text-center text-sm text-gray-500">{empty}</p>
          )}
        </div>
      )}
      {sheet(title, <Table name={`${name}-print`} columns={columns} rows={sorted} keyOf={keyOf} />)}
    </div>
  );
}
