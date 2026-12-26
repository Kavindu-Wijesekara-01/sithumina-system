"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { BankTable, PeriodPicker, Stat, TotalsGrid, type PeriodValue } from "./ui";
import PieChart from "./PieChart";
import { formatRs } from "@/lib/commission";
import type { ReportDriver } from "@/lib/booking-report";
import { periodRange, summarise, todayYmd, withExternalOwners } from "@/lib/ledger";
import {
  compareBy, revenueBy, revenueData, revenueOverTime, searchRevenue, topWithOther,
  type EntityKind, type EntityLine, type Payment, type TimeBucket,
} from "@/lib/revenue-breakdown";
import { useBookingQuery } from "./useBookingQuery";
import { fetchBookingsForPeriod } from "@/lib/booking-feed";
import { useLedger } from "./useLedger";
import type { StoredBooking } from "@/lib/server-store";

const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
const OTHER = "#9CA3AF";
const PAGE = 100;

const KINDS: Record<EntityKind, { title: string; one: string }> = {
  customer: { title: "Customers", one: "Customer" },
  lorry: { title: "Lorries", one: "Lorry" },
  rider: { title: "Riders", one: "Rider" },
};
const KIND_LIST = Object.keys(KINDS) as EntityKind[];
type SortKey = "revenue" | "trips" | "km" | "fare" | "extra" | "average" | "due";
const COLUMNS: Array<[SortKey, string]> = [
  ["trips", "Trips"], ["km", "Distance"], ["fare", "Trip Fares"], ["extra", "Extra Charges"], ["average", "Average Fare"], ["due", "Pending"],
];

const PRINT_CSS = `
.revenue-print { display: none; }
@media print {
  @page { size: A4 landscape; margin: 9mm; }
  body > *:not(.revenue-print) { display: none !important; }
  html, body { background: #fff !important; }
  .revenue-print { display: flex; flex-direction: column; gap: 12px; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .revenue-print .pies { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .revenue-print .pies > *, .revenue-print tr { break-inside: avoid; }
  .revenue-print table { font-size: 10px; }
  .revenue-print th, .revenue-print td { padding: 4px 6px; }
}
`;

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  // Stop spreadsheet programs treating customer text as a formula
  return `"${(typeof v === "string" && /^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
const methodLabel = (p: Payment) => (p.method === "bank" ? p.bank : p.method === "cash" ? "Cash" : "Not recorded");
const card = "min-w-0 rounded-xl border border-gray-200 bg-white p-4";

function Pie({ title, items }: { title: string; items: Array<{ label: string; value: number; other?: boolean }> }) {
  return (
    <section className={card} aria-label={title}>
      <h3 className="mb-3 text-sm font-semibold text-gray-900">{title}</h3>
      <PieChart
        size={130}
        emptyText="No revenue"
        formatValue={formatRs}
        slices={items.map((item, i) => ({ label: item.label, value: item.value, color: item.other ? OTHER : COLORS[i % COLORS.length] }))}
      />
    </section>
  );
}

/** One column per day or month. */
function Columns({ buckets }: { buckets: TimeBucket[] }) {
  const max = Math.max(1, ...buckets.map((b) => b.value));
  const every = Math.ceil(buckets.length / 12);
  const best = buckets.reduce((a, b) => (b.value > a.value ? b : a));
  return (
    <div role="img" aria-label="Revenue over time" className="flex h-52 items-stretch gap-0.5">
      {buckets.map((b, i) => (
        <div key={b.key} title={`${b.label}: ${formatRs(b.value)}`} className="flex min-w-0 flex-1 flex-col items-center">
          <div className="flex w-full flex-1 flex-col items-center justify-end border-b border-gray-300">
            {(buckets.length <= 12 || b === best) && b.value !== 0 && (
              <span className={`whitespace-nowrap text-[11px] font-semibold tabular-nums ${b.value < 0 ? "text-red-700" : "text-gray-900"}`}>
                {b.value.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </span>
            )}
            <div
              className="w-full max-w-6 rounded-t"
              style={{ height: `${(Math.max(0, b.value) / max) * 85}%`, minHeight: b.value > 0 ? 2 : 0, backgroundColor: COLORS[0] }}
            />
          </div>
          <span className="h-5 pt-1 text-[11px] whitespace-nowrap text-gray-600">{i % every === 0 ? b.label : ""}</span>
        </div>
      ))}
    </div>
  );
}

function CompareTable({
  kind, lines, sort, onSort, onPick,
}: {
  kind: EntityKind;
  lines: EntityLine[];
  sort: SortKey;
  onSort?: (key: SortKey) => void;
  onPick?: (line: EntityLine) => void;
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
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {sorted.map((l, i) => (
          <tr key={l.key || "none"}>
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
        </tr>
      </tfoot>
    </table>
  );
}

export default function RevenuePanel({
  bookings: live,
  owners = [],
  drivers = [],
}: {
  bookings: StoredBooking[];
  owners?: Array<{ id: string; plateNumber?: string }>;
  drivers?: Array<Omit<ReportDriver, "id"> & { id?: string; driverId?: string }>;
}) {
  const [range, setRange] = useState<PeriodValue>({ period: "month", from: "", to: "" });
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<EntityKind>("customer");
  const [sort, setSort] = useState<SortKey>("revenue");
  const [shown, setShown] = useState(PAGE);
  const [printedAt, setPrintedAt] = useState(0);
  const [from, to] = periodRange(range.period, range.from, range.to);
  const ledger = useLedger();
  const { wallet, reversals } = ledger;
  const period = useBookingQuery(`${from}-${to}`, () => fetchBookingsForPeriod(from, to), live);
  const bookings = useMemo(() => withExternalOwners(period.bookings, owners), [period.bookings, owners]);
  const totals = summarise(bookings, from, to, ledger);

  const data = useMemo(
    () => revenueData(bookings, from, to, { wallet, reversals }, drivers.map((d) => ({ ...d, id: String(d.driverId || d.id || "") }))),
    [bookings, from, to, wallet, reversals, drivers]
  );
  const found = useMemo(() => searchRevenue(data, search), [data, search]);
  const { payments, trips } = found;
  const lines = useMemo(
    () => ({ customer: compareBy(found, "customer"), lorry: compareBy(found, "lorry"), rider: compareBy(found, "rider") }),
    [found]
  );
  const time = revenueOverTime(payments, from, to);

  useEffect(() => {
    if (!printedAt) return;
    const done = () => setPrintedAt(0);
    window.addEventListener("afterprint", done, { once: true });
    const timer = setTimeout(() => window.print(), 60);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [printedAt]);

  const find = (text: string) => {
    setSearch(text);
    setShown(PAGE);
  };
  const year = todayYmd().slice(0, 4);
  const thisYear = range.period === "custom" && range.from === `${year}-01-01` && range.to === `${year}-12-31`;
  const ready = !period.loading && !period.error && !ledger.error;
  const empty = payments.length === 0 && trips.length === 0;

  const exportCsv = () => {
    const rows = payments.map((p) => [
      new Date(p.at).toLocaleString("en-GB", { timeZone: "Asia/Colombo" }),
      p.bookingId || "",
      p.description,
      p.hire?.customerPhone || "",
      p.parties?.rider.key ? p.parties.rider.label : "",
      p.parties?.lorry.key ? p.parties.lorry.label : "",
      p.kind,
      p.method,
      p.bank,
      p.amount,
    ]);
    const compared = KIND_LIST.flatMap((k) => [
      [],
      [KINDS[k].title, "Detail", "Revenue", "Share %", "Trips", "Distance (km)", "Trip Fares", "Extra Charges", "Average Fare", "Pending"],
      ...lines[k].map((l) => [l.label, l.detail, l.revenue, l.share, l.trips, l.km, l.fare, l.extra, l.average, l.due]),
    ]);
    const header = ["Date", "Booking", "Description", "Phone", "Driver", "Vehicle", "Type", "Method", "Bank account", "Amount"];
    const text = [header, ...rows, ...compared].map((r) => r.map(csvCell).join(",")).join("\r\n");
    // The byte order mark makes Excel read the file as UTF-8
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }));
    link.download = `revenue-${todayYmd()}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const amount = (test: (p: Payment) => boolean) => payments.reduce((s, p) => (test(p) ? s + p.amount : s), 0);
  const tripSum = (of: (t: (typeof trips)[number]) => number) => trips.reduce((s, t) => s + of(t), 0);
  const summary = search.trim() ? (
    <div data-testid="revenue-found" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Revenue" value={formatRs(amount(() => true))} />
      <Stat label="Cash" value={formatRs(amount((p) => p.method === "cash"))} />
      <Stat label="Bank transfer" value={formatRs(amount((p) => p.method === "bank"))} />
      <Stat label="Payments" value={String(payments.length)} />
      <Stat label="Company trips" value={String(trips.length)} />
      <Stat label="Company trip fares" value={formatRs(tripSum((t) => t.fare))} />
      <Stat label="Outstanding" value={formatRs(tripSum((t) => t.due))} />
      <Stat label="Distance" value={`${tripSum((t) => t.distance.km).toLocaleString(undefined, { maximumFractionDigits: 1 })} km`} />
    </div>
  ) : (
    <TotalsGrid totals={totals} />
  );

  const charts = (
    <>
      {time.buckets.length > 1 && (
        <section className={card}>
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Revenue by {time.by === "day" ? "Day" : "Month"}</h3>
          <Columns buckets={time.buckets} />
        </section>
      )}
      <div className="pies grid grid-cols-1 gap-3 lg:grid-cols-3">
        {KIND_LIST.map((k) => (
          <Pie key={k} title={`Revenue by ${KINDS[k].one}`} items={topWithOther(lines[k].map((l) => ({ label: l.label, value: l.revenue })))} />
        ))}
        <Pie title="Revenue by Source" items={revenueBy(payments, (p) => p.source)} />
        <Pie title="Revenue by Payment Method" items={revenueBy(payments, (p) => (p.method === "bank" ? "Bank transfer" : p.method === "cash" ? "Cash" : "Not recorded"))} />
        <Pie
          title="Company Trip Fares"
          items={[
            { label: "Booking prices", value: tripSum((t) => t.fare - t.extraKmCharge - t.extraHourCharge) },
            { label: "Extra km", value: tripSum((t) => t.extraKmCharge) },
            { label: "Extra hours", value: tripSum((t) => t.extraHourCharge) },
          ]}
        />
      </div>
    </>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker
            value={range}
            onChange={(v) => {
              setRange(v);
              setShown(PAGE);
            }}
          />
          <button
            type="button"
            aria-pressed={thisYear}
            onClick={() => setRange({ period: "custom", from: `${year}-01-01`, to: `${year}-12-31` })}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${thisYear ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700"}`}
          >
            This year
          </button>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={!ready || empty}
            className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setPrintedAt(Date.now())}
            disabled={!ready || empty}
            className="cursor-pointer rounded-lg border border-gray-900 bg-gray-900 px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            Print
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="revenue-search" className="text-sm font-semibold text-gray-900">Search</label>
        <input
          id="revenue-search"
          type="search"
          value={search}
          onChange={(e) => find(e.target.value)}
          className="w-full max-w-md rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
        />
        {search && (
          <button type="button" onClick={() => find("")} className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm">
            Clear
          </button>
        )}
      </div>
      {period.loading && <p role="status" className="text-sm text-gray-500">Loading this period...</p>}
      {period.error && <p role="alert" className="text-sm text-red-700">Some records could not be loaded; totals are incomplete.</p>}
      {ledger.error && (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          Deposits or refunds could not be loaded, so these totals are incomplete.
        </p>
      )}
      {summary}
      {!empty && charts}

      {!empty && (
        <div className="rounded-xl border border-gray-200 bg-white">
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 p-3">
            {KIND_LIST.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${kind === k ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700"}`}
              >
                {KINDS[k].title} ({lines[k].length})
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <CompareTable
              kind={kind}
              lines={lines[kind]}
              sort={sort}
              onSort={setSort}
              onPick={(l) => find(kind === "customer" ? l.detail || l.label : l.label)}
            />
          </div>
        </div>
      )}

      {!search.trim() && <BankTable totals={totals} />}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <h3 className="border-b border-gray-200 px-4 py-3 text-sm font-semibold text-gray-900">Payments ({payments.length})</h3>
        <table data-testid="revenue-payments" className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500">
              {["Date", "Source", "Driver / vehicle", "Method", "Amount"].map((h) => (
                <th key={h} className="px-4 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {payments.slice(0, shown).map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2 whitespace-nowrap">{new Date(p.at).toLocaleDateString("en-GB", { timeZone: "Asia/Colombo" })}</td>
                <td className="px-4 py-2">
                  <span className="font-mono">{p.bookingId || p.employeeId}</span>
                  <span className="block text-xs text-gray-500">{p.description}</span>
                </td>
                <td className="px-4 py-2">
                  {p.parties?.rider.key ? p.parties.rider.label : "-"}
                  <span className="block text-xs text-gray-500">{p.parties?.lorry.key ? p.parties.lorry.label : ""}</span>
                </td>
                <td className="px-4 py-2">{methodLabel(p)}</td>
                <td className={`px-4 py-2 font-semibold tabular-nums whitespace-nowrap ${p.amount < 0 ? "text-red-700" : ""}`}>{formatRs(p.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {payments.length > shown && (
          <div className="border-t border-gray-200 p-3 text-center">
            <button type="button" onClick={() => setShown(shown + PAGE)} className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-1.5 text-sm">
              Show More
            </button>
          </div>
        )}
        {payments.length === 0 && !period.loading && <p className="p-6 text-center text-sm text-gray-500">No payments found.</p>}
      </div>

      {printedAt > 0 &&
        createPortal(
          <div className="revenue-print">
            <style>{PRINT_CSS}</style>
            <h1 className="text-lg font-bold">
              Sithumina Transport · Revenue ·{" "}
              {range.period === "all" ? "All time" : `${from > 0 ? todayYmd(from) : "Beginning"} to ${to < Number.MAX_SAFE_INTEGER ? todayYmd(to - 1) : "latest"}`}
              {search.trim() ? ` · Search: ${search.trim()}` : ""}
            </h1>
            {summary}
            {charts}
            {KIND_LIST.map((k) => (
              <section key={k}>
                <h2 className="text-sm font-bold">{KINDS[k].title}</h2>
                <CompareTable kind={k} lines={lines[k]} sort="revenue" />
              </section>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
