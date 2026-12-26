"use client";

/** What every report shares: choosing the days, printing and saving as CSV. */
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PeriodPicker, type PeriodValue } from "./ui";
import { periodRange, todayYmd } from "@/lib/ledger";

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  // Stop spreadsheet programs treating customer text as a formula
  return `"${(typeof v === "string" && /^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export function downloadCsv(name: string, rows: unknown[][]) {
  const text = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  // The byte order mark makes Excel read the file as UTF-8
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }));
  link.download = `${name}-${todayYmd()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function periodLabel(range: PeriodValue): string {
  const [from, to] = periodRange(range.period, range.from, range.to);
  if (range.period === "all") return "All time";
  return `${from > 0 ? todayYmd(from) : "Beginning"} to ${to < Number.MAX_SAFE_INTEGER ? todayYmd(to - 1) : "latest"}`;
}

/** Any month, any From and To, or a preset. */
export function ReportPeriod({ value, onChange }: { value: PeriodValue; onChange: (v: PeriodValue) => void }) {
  const [from, to] = periodRange(value.period, value.from, value.to);
  const first = from > 0 ? todayYmd(from) : "";
  const last = to < Number.MAX_SAFE_INTEGER ? todayYmd(to - 1) : "";
  const lastOf = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const month = first.endsWith("-01") && last === lastOf(first) ? first.slice(0, 7) : "";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm text-gray-500">
        Month
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && onChange({ period: "custom", from: `${e.target.value}-01`, to: lastOf(e.target.value) })}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-900"
        />
      </label>
      <PeriodPicker value={value} onChange={onChange} showDates />
    </div>
  );
}

const PRINT_CSS = `
.report-print { display: none; }
@media print {
  @page { size: A4 landscape; margin: 9mm; }
  body > *:not(.report-print) { display: none !important; }
  html, body { background: #fff !important; }
  .report-print { display: flex; flex-direction: column; gap: 10px; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .report-print tr { break-inside: avoid; }
  .report-print table { font-size: 10px; }
  .report-print th, .report-print td { padding: 3px 6px; }
}
`;

/** `print()` prints only what `sheet` is given. */
export function usePrint(): { print: () => void; sheet: (title: string, body: ReactNode) => ReactNode } {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!at) return;
    const done = () => setAt(0);
    window.addEventListener("afterprint", done, { once: true });
    const timer = setTimeout(() => window.print(), 60);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [at]);
  return {
    print: () => setAt(Date.now()),
    sheet: (title, body) =>
      at > 0 &&
      createPortal(
        <div className="report-print">
          <style>{PRINT_CSS}</style>
          <h1 className="text-lg font-bold">Sithumina Transport · {title}</h1>
          {body}
        </div>,
        document.body
      ),
  };
}

export function ReportButtons({ disabled, onCsv, onPrint }: { disabled: boolean; onCsv: () => void; onPrint: () => void }) {
  return (
    <div className="flex gap-2">
      <button type="button" onClick={onCsv} disabled={disabled} className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50">
        Export CSV
      </button>
      <button type="button" onClick={onPrint} disabled={disabled} className="cursor-pointer rounded-lg border border-gray-900 bg-gray-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
        Print
      </button>
    </div>
  );
}
