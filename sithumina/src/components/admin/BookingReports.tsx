"use client";

/**
 * All Bookings > Reports: pending-payment and completed hires in one table, for
 * chosen days, narrowed to a rider, lorry or outside owner.
 */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Stat } from "./ui";
import { BreakdownTable, HireTable, km } from "./ReportTables";
import { useCommissionEntries, useReportBookings } from "./useReportData";
import {
  breakdown,
  emptyRange,
  mergeBookings,
  reportCsv,
  reportRows,
  reportTotals,
  type ReportDriver,
  type ReportMode,
} from "@/lib/booking-report";
import { COMMISSION_PERCENT, commissionFor, formatRs } from "@/lib/commission";
import { todayYmd, withExternalOwners } from "@/lib/ledger";
import { commissionByBooking, companyLorries, companyRiders, dayRange } from "@/lib/trip-metrics";
import type { StoredBooking } from "@/lib/server-store";

interface Props {
  /** The dashboard's own bookings, which cover records the date queries cannot find. */
  bookings: StoredBooking[];
  drivers: Array<{ driverId?: string; id?: string; name?: string; phone?: string; isOutsideDriver?: boolean }>;
  vehicles: Array<{ id?: string; plate?: string; isOutsideLorry?: boolean; ownershipType?: string }>;
  owners: Array<{ id: string; name?: string; plateNumber?: string; balance?: number }>;
  now: number;
  showToast: (message: string, type?: "success" | "error") => void;
}

type Period = "today" | "month" | "all" | "custom";

const MODES: Array<[ReportMode, string]> = [
  ["all", "All (overall total)"],
  ["rider", "Rider-wise"],
  ["lorry", "Lorry-wise"],
  ["owner", "Outside employee-wise"],
];
const EVERY: Record<Exclude<ReportMode, "all">, string> = {
  rider: "All company riders",
  lorry: "All company lorries",
  owner: "All outside employees",
};
const PAGE = 100;
const plateKey = (v: unknown) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const chip = (active: boolean) =>
  `rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
    active ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
  }`;
const field =
  "rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-900 focus:border-gray-900 focus:outline-none";

/** Hidden on screen. While printing, only this is on the page. */
const PRINT_CSS = `
.report-print { display: none; }
@media print {
  @page { size: A4 landscape; margin: 8mm; }
  body > *:not(.report-print) { display: none !important; }
  html, body { background: #fff !important; }
  .report-print { display: block; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .report-print table { font-size: 8.5px; }
  .report-print th, .report-print td { padding: 3px; }
  .report-print td span { max-width: none; white-space: normal; }
  .report-print thead { display: table-header-group; }
  .report-print tfoot { display: table-row-group; }
  .report-print tr { break-inside: avoid; }
  .report-print [data-testid="report-summary"] { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
  .report-print [data-testid="report-summary"] > div { grid-column: auto; padding: 8px; }
  .report-print [data-testid="owner-summary"] { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .report-print [data-testid="owner-summary"] > div { padding: 8px; }
}
`;

export default function BookingReports({ bookings, drivers, vehicles, owners, now, showToast }: Props) {
  const [period, setPeriod] = useState<Period>("today");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [mode, setMode] = useState<ReportMode>("all");
  const [selected, setSelected] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [printedAt, setPrintedAt] = useState(0);

  const range = period === "custom" ? custom : dayRange(period, "", "", now);
  const reversed = emptyRange(range);
  const fetched = useReportBookings(range, !reversed);
  const wallet = useCommissionEntries();
  const loading = fetched.loading || wallet.loading;
  const failed = fetched.error || wallet.error;

  const riders: ReportDriver[] = useMemo(
    () =>
      companyRiders(
        drivers.map((d) => ({ ...d, id: String(d.driverId || d.id || "") })),
        owners
      ).filter((d) => d.id),
    [drivers, owners]
  );
  const lorries = useMemo(() => companyLorries(vehicles, owners), [vehicles, owners]);
  const all = useMemo(
    () => withExternalOwners(mergeBookings<StoredBooking>(bookings, fetched.rows as StoredBooking[]), owners),
    [bookings, fetched.rows, owners]
  );
  const context = { drivers: riders, owners, commission: commissionByBooking(wallet.entries) };

  const every = reportRows(all, range, { mode: "all", selected: "" }, context);
  const rows = reportRows(all, range, { mode, selected }, context);
  const t = reportTotals(rows);

  // Registered riders, lorries and owners, plus any that appear only on past hires
  const options = new Map<string, string>();
  if (mode === "rider") {
    riders.forEach((d) => options.set(d.id, `${d.name || "Unnamed"} (${d.id})`));
    every.forEach((r) => {
      if (!r.external && r.personKey && !options.has(r.personKey)) {
        options.set(r.personKey, `${r.personName} (not in rider list)`);
      }
    });
  } else if (mode === "lorry") {
    lorries.forEach((v) => options.set(plateKey(v.plate), String(v.plate).toUpperCase()));
    every.forEach((r) => {
      if (!r.external && r.plateKey && !options.has(r.plateKey)) options.set(r.plateKey, r.plate);
    });
  } else if (mode === "owner") {
    owners.forEach((o) => options.set(o.id, `${o.name || "Unnamed"} (${o.id}) · ${o.plateNumber || "no plate"}`));
    every.forEach((r) => {
      if (r.external && !options.has(r.personKey)) options.set(r.personKey, `${r.personName} (not in owner list)`);
    });
  }
  const choices = Array.from(options).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
  const selectedLabel = mode === "all" ? "" : options.get(selected) || (selected ? selected : EVERY[mode]);

  const periodLabel =
    !range.from && !range.to
      ? "All time"
      : range.from === range.to
        ? range.from
        : `${range.from || "Beginning"} to ${range.to || "latest"}`;
  const viewLabel = mode === "all" ? "All hires" : selectedLabel;

  const owner = mode === "owner" ? owners.find((o) => o.id === selected) : undefined;
  const owed = owners.reduce((sum, o) => sum + Math.max(0, -(Number(o.balance) || 0)), 0);

  let split: { title: string; name: string; others: string; by: "person" | "lorry"; pick: boolean } | null = null;
  if (mode === "rider") {
    split = selected
      ? { title: "Lorries driven by this rider", name: "Lorry", others: "Rider", by: "lorry", pick: false }
      : { title: "Totals by rider", name: "Rider", others: "Lorries driven", by: "person", pick: true };
  } else if (mode === "lorry") {
    split = selected
      ? { title: "Riders who drove this lorry", name: "Rider", others: "Lorry", by: "person", pick: false }
      : { title: "Totals by lorry", name: "Lorry", others: "Riders", by: "lorry", pick: true };
  } else if (mode === "owner") {
    split = {
      title: "Commission breakdown by outside employee",
      name: "Outside employee",
      others: "Vehicle",
      by: "person",
      pick: !selected,
    };
  }
  const lines = split ? breakdown(rows, split.by) : [];
  const wallets = mode === "owner" ? new Map(owners.map((o) => [o.id, Number(o.balance) || 0])) : undefined;

  const change = (apply: () => void) => {
    apply();
    setShown(PAGE);
  };
  const setDays = (from: string, to: string) =>
    change(() => {
      setPeriod("custom");
      setCustom({ from, to });
    });

  // Print once the sheet is on the page, and remove it afterwards
  useEffect(() => {
    if (!printedAt) return;
    const done = () => setPrintedAt(0);
    window.addEventListener("afterprint", done, { once: true });
    const timer = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [printedAt]);

  const ready = !loading && !failed && !reversed && rows.length > 0;

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([reportCsv(rows)], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    const days = !range.from && !range.to ? "all-time" : `${range.from || "start"}_${range.to || "latest"}`;
    link.download = `Sithumina-Hire-Report-${days}-${mode}${selected ? `-${selected.replace(/[^A-Za-z0-9]/g, "")}` : ""}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Report exported: ${rows.length} ${rows.length === 1 ? "hire" : "hires"}.`, "success");
  };

  const summary = (
    <div className="flex flex-col gap-3">
      <div data-testid="report-summary" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <Stat
          label="Total hires"
          value={String(t.hires)}
          hint={`${t.completed} completed · ${t.pending} pending payment`}
        />
        <Stat
          label="Total distance driven"
          value={km(t.km)}
          hint={
            [t.estimatedKm ? `${t.estimatedKm} estimated from route` : "", t.unknownKm ? `${t.unknownKm} without distance` : ""]
              .filter(Boolean)
              .join(", ") || "Recorded distances"
          }
        />
        <Stat
          label="Total gross fare"
          value={formatRs(t.fare)}
          hint={t.ownerHires ? `${formatRs(t.ownerCollected)} collected by outside owners` : "Fares of these hires"}
        />
        <Stat label="Total collected / paid" value={formatRs(t.paid)} hint="Received by the company for these hires" />
        <div
          data-testid="pending-card"
          className={`col-span-2 md:col-span-1 rounded-xl border-2 p-4 ${t.due > 0 ? "border-red-500 bg-red-50" : "border-gray-200 bg-white"}`}
        >
          <p className={`text-xs font-semibold ${t.due > 0 ? "text-red-800" : "text-gray-500"}`}>Total pending payment</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${t.due > 0 ? "text-red-700" : "text-gray-900"}`}>
            {formatRs(t.due)}
          </p>
          <p className={`mt-0.5 text-xs ${t.due > 0 ? "text-red-800" : "text-gray-500"}`}>
            {mode === "owner"
              ? "Owners collect their own fares"
              : [
                `${t.pending} ${t.pending === 1 ? "hire" : "hires"} pending`,
                t.notQuoted ? `${t.notQuoted} not quoted` : "",
              ]
                .filter(Boolean)
                .join(", ")}
          </p>
        </div>
      </div>
      {mode === "owner" && (
        <div data-testid="owner-summary" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Stat
            label={`${COMMISSION_PERCENT}% commission charged`}
            value={formatRs(t.commission)}
            hint={
              t.uncharged
                ? `${t.uncharged} ${t.uncharged === 1 ? "hire has" : "hires have"} no commission recorded`
                : `${COMMISSION_PERCENT}% of these fares is ${formatRs(commissionFor(t.fare))}`
            }
          />
          <Stat label="Owner keeps" value={formatRs(t.fare - t.commission)} hint="Gross fare less commission" />
          {owner ? (
            <Stat
              label="Wallet balance now"
              value={formatRs(Number(owner.balance) || 0)}
              hint={
                Number(owner.balance) < 0
                  ? `Owes the company ${formatRs(-Number(owner.balance))}`
                  : "Prepaid credit, not affected by dates"
              }
            />
          ) : (
            <Stat label="Owed to the company now" value={formatRs(owed)} hint="Negative wallet balances, all outside employees" />
          )}
        </div>
      )}
      <p data-testid="reconciliation" className="text-xs text-gray-600">
        Gross fare {formatRs(t.fare)} = paid {formatRs(t.paid)} + pending {formatRs(t.due)}
        {t.ownerHires > 0 && <> + collected by outside owners {formatRs(t.ownerCollected)} (not company revenue)</>}
      </p>
    </div>
  );

  return (
    <div className="flex flex-col gap-4 min-w-0">
      <div className="flex flex-col gap-3 rounded-lg border border-gray-300 bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-gray-900">Hire Report</h2>
            <p className="mt-0.5 text-xs text-gray-500">
              Pending payment and completed hires, dated by the Sri Lanka day each trip ended. Cancelled bookings are
              left out.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!ready}
              onClick={exportCsv}
              className="rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer disabled:cursor-default disabled:opacity-50"
            >
              Export CSV
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={() => setPrintedAt(Date.now())}
              className="rounded-lg border border-gray-900 bg-gray-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-gray-800 cursor-pointer disabled:cursor-default disabled:opacity-50"
            >
              Print
            </button>
          </div>
        </div>

        <div role="group" aria-label="Report dates" className="flex flex-wrap items-center gap-2">
          <span className="w-12 text-xs font-bold text-gray-700">Dates</span>
          {(
            [
              ["today", "Today"],
              ["month", "This month"],
              ["all", "All time"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={period === id}
              onClick={() => change(() => setPeriod(id))}
              className={chip(period === id)}
            >
              {label}
            </button>
          ))}
          <label className="flex items-center gap-1.5 text-xs text-gray-600 sm:ml-2">
            Single date
            <input
              type="date"
              aria-label="Single date"
              value={range.from && range.from === range.to ? range.from : ""}
              onChange={(e) => (e.target.value ? setDays(e.target.value, e.target.value) : change(() => setPeriod("today")))}
              className={field}
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-gray-600 sm:ml-2">
            From
            <input
              type="date"
              aria-label="From date"
              value={range.from}
              onChange={(e) => setDays(e.target.value, range.to)}
              className={field}
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-gray-600">
            To
            <input
              type="date"
              aria-label="To date"
              value={range.to}
              onChange={(e) => setDays(range.from, e.target.value)}
              className={field}
            />
          </label>
        </div>

        <div role="group" aria-label="Report view" className="flex flex-wrap items-center gap-2">
          <span className="w-12 text-xs font-bold text-gray-700">View</span>
          {MODES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() =>
                change(() => {
                  setMode(id);
                  setSelected("");
                })
              }
              className={chip(mode === id)}
            >
              {label}
            </button>
          ))}
          {mode !== "all" && (
            <select
              aria-label={mode === "rider" ? "Select rider" : mode === "lorry" ? "Select lorry" : "Select outside employee"}
              value={selected}
              onChange={(e) => change(() => setSelected(e.target.value))}
              className={`${field} max-w-full font-semibold`}
            >
              <option value="">{EVERY[mode]}</option>
              {choices.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {reversed ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          The From date is after the To date. Correct the dates to see the report.
        </p>
      ) : loading ? (
        <p role="status" className="rounded-lg border border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
          Loading report...
        </p>
      ) : (
        <>
          {failed && (
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              Some records could not be loaded, so these figures are incomplete. Export and print are turned off.
            </p>
          )}
          <p className="text-xs font-semibold text-gray-700">
            {periodLabel} · {viewLabel}
          </p>
          {summary}
          {split && lines.length > 0 && (
            <BreakdownTable
              title={split.title}
              nameHeading={split.name}
              othersHeading={split.others}
              lines={lines}
              wallets={wallets}
              onSelect={split.pick ? (key) => change(() => setSelected(key)) : undefined}
            />
          )}
          {rows.length === 0 ? (
            <p className="rounded-lg border border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
              No pending-payment or completed hires match these filters.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-gray-300 bg-white">
              <HireTable rows={rows.slice(0, shown)} all={rows} showCommission={mode === "owner"} />
            </div>
          )}
          {rows.length > shown && (
            <button
              type="button"
              onClick={() => setShown(shown + PAGE)}
              className="self-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm cursor-pointer"
            >
              Show more ({rows.length - shown} left)
            </button>
          )}
        </>
      )}

      {printedAt > 0 &&
        createPortal(
          <div className="report-print">
            <style>{PRINT_CSS}</style>
            <h1 className="text-lg font-bold">Sithumina Transport · Hire Report</h1>
            <p className="mb-3 text-xs">
              {periodLabel} · {viewLabel} · Printed {todayYmd(printedAt)}{" "}
              {new Date(printedAt).toLocaleTimeString("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit" })}{" "}
              (Sri Lanka time)
            </p>
            {summary}
            {split && lines.length > 0 && (
              <div className="mt-3">
                <BreakdownTable
                  title={split.title}
                  nameHeading={split.name}
                  othersHeading={split.others}
                  lines={lines}
                  wallets={wallets}
                />
              </div>
            )}
            <div className="mt-3">
              <HireTable rows={rows} all={rows} showCommission={mode === "owner"} />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
