"use client";

import { useMemo, useState } from "react";
import BookingLink from "@/components/admin/BookingLink";
import { BankTable, PeriodPicker, Stat, TotalsGrid, type PeriodValue } from "./ui";
import { card, COLORS, CompareTable, KIND_LIST, KINDS, Pie, type SortKey } from "./CompareTable";
import { downloadCsv, periodLabel, ReportButtons, usePrint } from "./report-tools";
import { useRevenue, type RevenueSource } from "./useRevenue";
import { formatRs } from "@/lib/commission";
import { todayYmd } from "@/lib/ledger";
import {
  compareBy, revenueBy, revenueOverTime, searchRevenue, topWithOther,
  type EntityKind, type Payment, type TimeBucket,
} from "@/lib/revenue-breakdown";

const PAGE = 100;

const methodLabel = (p: Payment) => (p.method === "bank" ? p.bank : p.method === "cash" ? "Cash" : "Not recorded");
/** One column per day or month. */
export function Columns({ buckets }: { buckets: TimeBucket[] }) {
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

export default function RevenuePanel(source: RevenueSource) {
  const [range, setRange] = useState<PeriodValue>({ period: "month", from: "", to: "" });
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<EntityKind>("customer");
  const [sort, setSort] = useState<SortKey>("revenue");
  const [shown, setShown] = useState(PAGE);
  const { print, sheet } = usePrint();
  const { from, to, data, totals, loading, bookingsError, ledgerError } = useRevenue(source, range);
  const found = useMemo(() => searchRevenue(data, search), [data, search]);
  const { payments, trips } = found;
  const lines = useMemo(
    () => ({ customer: compareBy(found, "customer"), lorry: compareBy(found, "lorry"), rider: compareBy(found, "rider") }),
    [found]
  );
  const time = revenueOverTime(payments, from, to);

  const find = (text: string) => {
    setSearch(text);
    setShown(PAGE);
  };
  const year = todayYmd().slice(0, 4);
  const thisYear = range.period === "custom" && range.from === `${year}-01-01` && range.to === `${year}-12-31`;
  const ready = !loading && !bookingsError && !ledgerError;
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
      p.source,
      p.amount,
    ]);
    const compared = KIND_LIST.flatMap((k) => [
      [],
      [KINDS[k].title, "Detail", "Revenue", "Share %", "Trips", "Distance (km)", "Trip Fares", "Extra Charges", "Average Fare", "Pending"],
      ...lines[k].map((l) => [l.label, l.detail, l.revenue, l.share, l.trips, l.km, l.fare, l.extra, l.average, l.due]),
    ]);
    const header = ["Date", "Booking", "Description", "Phone", "Driver", "Vehicle", "Type", "Method", "Bank account", "Source", "Amount"];
    downloadCsv("revenue", [header, ...rows, ...compared]);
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
        <ReportButtons disabled={!ready || empty} onCsv={exportCsv} onPrint={print} />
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
      {loading && <p role="status" className="text-sm text-gray-500">Loading this period...</p>}
      {bookingsError && <p role="alert" className="text-sm text-red-700">Some records could not be loaded; totals are incomplete.</p>}
      {ledgerError && (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          Deposits or refunds could not be loaded, so these totals are incomplete.
        </p>
      )}
      {!loading && summary}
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
                  {p.bookingId ? <BookingLink id={p.bookingId} /> : <span className="font-mono">{p.employeeId}</span>}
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
        {payments.length === 0 && !loading && <p className="p-6 text-center text-sm text-gray-500">No payments found.</p>}
      </div>

      {sheet(
        `Revenue · ${periodLabel(range)}${search.trim() ? ` · Search: ${search.trim()}` : ""}`,
        <>
          {summary}
          <div className="[&_.pies]:grid-cols-3">{charts}</div>
          {KIND_LIST.map((k) => (
            <section key={k}>
              <h2 className="text-sm font-bold">{KINDS[k].title}</h2>
              <CompareTable kind={k} lines={lines[k]} sort="revenue" />
            </section>
          ))}
        </>
      )}
    </div>
  );
}
