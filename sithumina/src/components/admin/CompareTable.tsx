"use client";

/** Customers, lorries or riders side by side, as a table and as pies. */
import PieChart from "./PieChart";
import { formatRs } from "@/lib/commission";
import type { EntityKind, EntityLine } from "@/lib/revenue-breakdown";

export const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
const OTHER = "#9CA3AF";

export const KINDS: Record<EntityKind, { title: string; one: string }> = {
  customer: { title: "Customers", one: "Customer" },
  lorry: { title: "Lorries", one: "Lorry" },
  rider: { title: "Riders", one: "Rider" },
};
export const KIND_LIST = Object.keys(KINDS) as EntityKind[];
export type SortKey = "revenue" | "trips" | "km" | "fare" | "extra" | "average" | "due";
const COLUMNS: Array<[SortKey, string]> = [
  ["trips", "Trips"], ["km", "Distance"], ["fare", "Trip Fares"], ["extra", "Extra Charges"], ["average", "Average Fare"], ["due", "Pending"],
];

export const card = "min-w-0 rounded-xl border border-gray-200 bg-white p-4";

export function Pie({ title, items, format = formatRs }: { title: string; items: Array<{ label: string; value: number; other?: boolean }>; format?: (n: number) => string }) {
  return (
    <section className={card} aria-label={title}>
      <h3 className="mb-3 text-sm font-semibold text-gray-900">{title}</h3>
      <PieChart
        size={130}
        emptyText="No revenue"
        formatValue={format}
        slices={items.map((item, i) => ({ label: item.label, value: item.value, color: item.other ? OTHER : COLORS[i % COLORS.length] }))}
      />
    </section>
  );
}

export function CompareTable({
  kind, lines, sort, onSort, onPick, extra = [], picked = "",
}: {
  kind: EntityKind;
  lines: EntityLine[];
  sort: SortKey;
  onSort?: (key: SortKey) => void;
  onPick?: (line: EntityLine) => void;
  /** More money columns, at the end. */
  extra?: Array<{ label: string; value: (line: EntityLine) => number }>;
  /** The key of the open line. */
  picked?: string;
}) {
  const sorted = [...lines].sort((a, b) => b[sort] - a[sort]);
  const max = Math.max(1, ...lines.map((l) => l.revenue));
  const cents = (n: number) => Math.round(n * 100) / 100;
  const sum = (key: SortKey) => cents(lines.reduce((s, l) => s + l[key], 0));
  const show = (key: SortKey, n: number) => (key === "trips" ? n.toLocaleString() : key === "km" ? `${n.toLocaleString(undefined, { maximumFractionDigits: 1 })} km` : formatRs(n));
  const heading = (key: SortKey, label: string) =>
    onSort ? (
      <button type="button" aria-pressed={sort === key} onClick={() => onSort(key)} className={`cursor-pointer ${sort === key ? "font-bold text-gray-900 underline" : ""}`}>
        {label}
      </button>
    ) : (
      label
    );
  return (
    <table data-testid={`compare-${kind}`} className="w-full text-xs text-gray-900">
      <thead>
        <tr className="text-left text-gray-600">
          <th className="px-2 py-2 font-medium">#</th>
          <th className="px-2 py-2 font-medium">{KINDS[kind].one}</th>
          <th className="px-2 py-2 font-medium">{heading("revenue", "Revenue")}</th>
          <th className="px-2 py-2 text-right font-medium">Share</th>
          {COLUMNS.map(([key, label]) => (
            <th key={key} className="px-2 py-2 text-right font-medium">{heading(key, label)}</th>
          ))}
          {extra.map((e) => (
            <th key={e.label} className="px-2 py-2 text-right font-medium">{e.label}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {sorted.map((l, i) => (
          <tr key={l.key || "none"} className={picked && picked === l.key ? "bg-amber-50" : ""}>
            <td className="px-2 py-2 tabular-nums text-gray-500">{i + 1}</td>
            <td className="px-2 py-2">
              {onPick && l.key ? (
                <button type="button" onClick={() => onPick(l)} className="cursor-pointer text-left font-semibold underline decoration-gray-300 underline-offset-2">
                  {l.label}
                </button>
              ) : (
                <span className="font-semibold">{l.label}</span>
              )}
              {l.detail && <span className="block text-gray-500">{l.detail}</span>}
            </td>
            <td className="w-1/4 min-w-[10.5rem] px-2 py-2">
              <div className="flex items-center gap-2">
                <div className="h-3 rounded-r" style={{ width: `${(Math.max(0, l.revenue) / max) * 45}%`, backgroundColor: COLORS[0] }} />
                <span className={`whitespace-nowrap font-semibold tabular-nums ${l.revenue < 0 ? "text-red-700" : ""}`}>{formatRs(l.revenue)}</span>
              </div>
            </td>
            <td className="px-2 py-2 text-right tabular-nums">{l.share}%</td>
            {COLUMNS.map(([key]) => (
              <td key={key} className={`px-2 py-2 text-right whitespace-nowrap tabular-nums ${key === "due" && l.due > 0 ? "font-semibold text-red-700" : ""}`}>
                {l[key] ? show(key, l[key]) : "-"}
              </td>
            ))}
            {extra.map((e) => (
              <td key={e.label} className={`px-2 py-2 text-right whitespace-nowrap tabular-nums ${e.value(l) < 0 ? "text-red-700" : ""}`}>
                {e.value(l) ? formatRs(e.value(l)) : "-"}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2 border-gray-300 font-bold">
          <td />
          <td className="px-2 py-2">Total ({lines.length})</td>
          <td className="px-2 py-2 tabular-nums">{formatRs(sum("revenue"))}</td>
          <td />
          {COLUMNS.map(([key]) => (
            <td key={key} className="px-2 py-2 text-right whitespace-nowrap tabular-nums">
              {show(key, key === "average" ? (sum("trips") ? cents(sum("fare") / sum("trips")) : 0) : sum(key))}
            </td>
          ))}
          {extra.map((e) => (
            <td key={e.label} className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{formatRs(cents(lines.reduce((s, l) => s + e.value(l), 0)))}</td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

