"use client";

/** The daily book: fuel and income of the whole company, day by day, with running totals. */
import { Fragment, useMemo, useState } from "react";
import BookingLink from "@/components/admin/BookingLink";
import { Stat, type PeriodValue } from "./ui";
import { card, COLORS } from "./CompareTable";
import { downloadCsv, periodLabel, ReportButtons, ReportPeriod, usePrint } from "./report-tools";
import { useFuelRecords, useRevenue, type RevenueSource } from "./useRevenue";
import { dailyReport, type DailyRow } from "@/lib/daily-report";
import { fuelCost, plateKey } from "@/lib/fuel";
import { formatRs } from "@/lib/commission";
import { partiesOf, type EntityKind, type Party } from "@/lib/revenue-breakdown";

export type OpenEntity = (kind: EntityKind, key: string, range?: PeriodValue) => void;

const FUEL = COLORS[1];
const INCOME = COLORS[0];
const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const litres = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const cell = "px-3 py-1.5 text-right whitespace-nowrap tabular-nums";
const HEADINGS = ["Date", "Day", "Fuel Cost", "Fuel Cost Total", "Fuel (L)", "Fuel Total (L)", "Income", "Income Total", "Hires"];

export function EntityLink({ kind, party, open }: { kind: EntityKind; party: Party; open: OpenEntity }) {
  if (!party.key) return <span>-</span>;
  return (
    <button type="button" onClick={() => open(kind, party.key)} className="cursor-pointer text-left underline decoration-gray-300 underline-offset-2">
      {party.label}
    </button>
  );
}

function DayDetail({ row, average, open }: { row: DailyRow; average: number; open: OpenEntity }) {
  const box = "min-w-0 overflow-x-auto rounded-lg border border-gray-200 bg-white p-3";
  const line = "border-t border-gray-100 align-top";
  const title = "mb-2 text-xs font-bold text-gray-900";
  return (
    <div data-testid="day-detail" className="grid grid-cols-1 gap-3 p-3 whitespace-normal xl:grid-cols-2">
      <section className={`${box} xl:col-span-2`}>
        <h4 className={title}>
          Income {formatRs(row.income)} · Average per day {formatRs(average)}
        </h4>
        <table className="w-full text-left text-xs">
          <tbody>
            {row.payments.map((p) => (
              <tr key={p.id} className={line}>
                <td className="py-1.5 pr-3 font-mono">{p.bookingId ? <BookingLink id={p.bookingId} /> : p.employeeId}</td>
                <td className="py-1.5 pr-3">{p.parties ? <EntityLink kind="customer" party={p.parties.customer} open={open} /> : p.description}</td>
                <td className="py-1.5 pr-3">{p.hire ? `${p.hire.pickup} → ${p.hire.delivery}` : ""}</td>
                <td className="py-1.5 pr-3">{p.parties && <EntityLink kind="lorry" party={p.parties.lorry} open={open} />}</td>
                <td className="py-1.5 pr-3">{p.parties && <EntityLink kind="rider" party={p.parties.rider} open={open} />}</td>
                <td className="py-1.5 pr-3 capitalize">{p.kind}</td>
                <td className={`py-1.5 text-right font-semibold whitespace-nowrap tabular-nums ${p.amount < 0 ? "text-red-700" : ""}`}>{formatRs(p.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className={box}>
        <h4 className={title}>Hires ({row.trips.length})</h4>
        <table className="w-full text-left text-xs">
          <tbody>
            {row.trips.map((t) => {
              const who = partiesOf(t);
              return (
                <tr key={t.id} className={line}>
                  <td className="py-1.5 pr-3"><BookingLink id={t.id} /></td>
                  <td className="py-1.5 pr-3">
                    <EntityLink kind="customer" party={who.customer} open={open} />
                    <span className="block text-gray-500">{t.pickup} → {t.delivery}</span>
                  </td>
                  <td className="py-1.5 pr-3">
                    <EntityLink kind="lorry" party={who.lorry} open={open} />
                    <span className="block"><EntityLink kind="rider" party={who.rider} open={open} /></span>
                  </td>
                  <td className="py-1.5 pr-3 text-right whitespace-nowrap tabular-nums">{t.distance.km ? `${t.distance.km.toLocaleString()} km` : "-"}</td>
                  <td className="py-1.5 text-right font-semibold whitespace-nowrap tabular-nums">
                    {formatRs(t.fare)}
                    {t.due > 0 && <span className="block font-normal text-red-700">Pending {formatRs(t.due)}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className={box}>
        <h4 className={title}>Fuel {formatRs(row.cost)} · {litres(row.litres)} L</h4>
        <table className="w-full text-left text-xs">
          <tbody>
            {row.fills.map((f) => (
              <tr key={f.id} className={line}>
                <td className="py-1.5 pr-3">
                  <EntityLink kind="lorry" party={{ key: plateKey(f.plate), label: f.plate, detail: "" }} open={open} />
                </td>
                <td className="py-1.5 pr-3">{f.fullTank ? "Full Tank" : "Not Full"}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{litres(f.litres)} L</td>
                <td className="py-1.5 text-right font-semibold whitespace-nowrap tabular-nums">{formatRs(fuelCost(f))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

/** Income and fuel side by side for each day. */
function DailyChart({ rows, onPick }: { rows: DailyRow[]; onPick: (day: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.income, r.cost)));
  return (
    <section className={card}>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-gray-700">
        <h3 className="text-sm font-semibold text-gray-900">Income and Fuel by Day</h3>
        {[["Income", INCOME], ["Fuel Cost", FUEL]].map(([label, color]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-xs" style={{ backgroundColor: color }} />
            {label}
          </span>
        ))}
      </div>
      <div className="flex h-44 items-stretch gap-1">
        {rows.map((r) => (
          <button
            key={r.day}
            type="button"
            onClick={() => onPick(r.day)}
            title={`${r.day}: income ${formatRs(r.income)}, fuel ${formatRs(r.cost)}`}
            aria-label={`${r.day}: income ${formatRs(r.income)}, fuel ${formatRs(r.cost)}`}
            className="flex min-w-0 flex-1 cursor-pointer flex-col"
          >
            <span className="flex w-full flex-1 items-end justify-center gap-0.5 border-b border-gray-300">
              {[[r.income, INCOME], [r.cost, FUEL]].map(([value, color]) => (
                <span
                  key={String(color)}
                  className="block w-full max-w-3 rounded-t"
                  style={{ height: `${(Math.max(0, Number(value)) / max) * 100}%`, minHeight: Number(value) > 0 ? 2 : 0, backgroundColor: String(color) }}
                />
              ))}
            </span>
            <span className={`block h-5 w-full pt-1 text-center text-[11px] ${r.weekend ? "text-red-600" : "text-gray-600"}`}>{Number(r.day.slice(8))}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function DailyTable({ rows, picked, onPick, detail }: {
  rows: DailyRow[];
  picked?: string;
  onPick?: (day: string) => void;
  detail?: (row: DailyRow) => React.ReactNode;
}) {
  return (
    <table data-testid="daily-report" className="w-full border-collapse text-sm text-gray-900">
      <thead className="border-b-2 border-gray-300 bg-gray-50 text-xs text-gray-700">
        <tr>
          {HEADINGS.map((h, i) => (
            <th key={h} className={`px-3 py-2 font-semibold whitespace-nowrap ${i < 2 ? "text-left" : "text-right"}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {rows.map((r) => {
          const some = r.payments.length + r.trips.length + r.fills.length > 0;
          return (
            <Fragment key={r.day || "none"}>
              <tr data-day={r.day} className={picked === r.day ? "bg-amber-50" : ""}>
                <td className="px-3 py-1.5 whitespace-nowrap tabular-nums">
                  {onPick && some ? (
                    <button type="button" aria-expanded={picked === r.day} onClick={() => onPick(r.day)} className="cursor-pointer font-semibold underline decoration-gray-300 underline-offset-2">
                      {r.day || "No date"}
                    </button>
                  ) : (
                    r.day || "No date"
                  )}
                </td>
                <td className={`px-3 py-1.5 ${r.weekend ? "text-red-600" : ""}`}>{r.weekday}</td>
                <td className={cell}>{r.cost ? money(r.cost) : r.future ? "" : "-"}</td>
                <td className={`${cell} text-gray-600`}>{r.future ? "" : money(r.costTotal)}</td>
                <td className={cell}>{r.litres ? litres(r.litres) : r.future ? "" : "-"}</td>
                <td className={`${cell} text-gray-600`}>{r.future ? "" : litres(r.litresTotal)}</td>
                <td className={`${cell} font-semibold ${r.income < 0 ? "text-red-700" : ""}`}>{r.income ? money(r.income) : r.future ? "" : "-"}</td>
                <td className={`${cell} text-gray-600`}>{r.future ? "" : money(r.incomeTotal)}</td>
                <td className={cell}>{r.hires || (r.future ? "" : "-")}</td>
              </tr>
              {detail && picked === r.day && some && (
                <tr>
                  <td colSpan={HEADINGS.length} className="bg-gray-50 p-0">{detail(r)}</td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

export default function FuelReport({ source, range, onRange, open }: {
  source: RevenueSource;
  range: PeriodValue;
  onRange: (v: PeriodValue) => void;
  open: OpenEntity;
}) {
  const [picked, setPicked] = useState("");
  const revenue = useRevenue(source, range);
  const { from, to, data } = revenue;
  const fuel = useFuelRecords(from, to);
  const { print, sheet } = usePrint();
  const report = useMemo(() => dailyReport({ ...data, fuel: fuel.records }, from, to), [data, fuel.records, from, to]);

  const loading = revenue.loading || fuel.loading;
  const failed = revenue.bookingsError || revenue.ledgerError || fuel.error;
  const dated = report.rows.filter((r) => r.day && !r.future);
  const best = (of: (r: DailyRow) => number) => dated.reduce<DailyRow | null>((a, r) => (of(r) > (a ? of(a) : 0) ? r : a), null);
  const topIncome = best((r) => r.income);
  const topFuel = best((r) => r.cost);
  const average = dated.length ? Math.round(report.income / dated.length) : 0;
  const pick = (day: string) => setPicked((p) => (p === day ? "" : day));

  const summary = (
    <div data-testid="daily-summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Income" value={formatRs(report.income)} />
      <Stat label="Fuel Cost" value={formatRs(report.cost)} hint={report.income > 0 ? `${((report.cost / report.income) * 100).toFixed(1)}% of income` : undefined} />
      <Stat label="Income after Fuel" value={formatRs(report.income - report.cost)} />
      <Stat label="Fuel" value={`${litres(report.litres)} L`} />
      <Stat label="Hires" value={String(report.hires)} />
      <Stat label="Average Income per Day" value={formatRs(average)} />
      <Stat label="Highest Income" value={topIncome ? formatRs(topIncome.income) : "-"} hint={topIncome?.day} />
      <Stat label="Highest Fuel Cost" value={topFuel ? formatRs(topFuel.cost) : "-"} hint={topFuel?.day} />
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ReportPeriod value={range} onChange={onRange} />
        <ReportButtons
          disabled={loading || failed || !report.rows.length}
          onPrint={print}
          onCsv={() =>
            downloadCsv("fuel-report", [
              HEADINGS,
              ...report.rows.filter((r) => !r.future).map((r) => [
                r.day || "No date", r.weekday, r.cost, r.costTotal, r.litres, r.litresTotal, r.income, r.incomeTotal, r.hires,
              ]),
            ])
          }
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
        <>
          {summary}
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <DailyTable
              rows={report.rows}
              picked={picked}
              onPick={pick}
              detail={(row) => <DayDetail row={row} average={average} open={open} />}
            />
          </div>
          {dated.length > 1 && dated.length <= 31 && (
            <DailyChart rows={report.rows.filter((r) => r.day)} onPick={(day) => setPicked(day)} />
          )}
        </>
      )}
      {sheet(
        `Fuel and Income · ${periodLabel(range)}`,
        <>
          <DailyTable rows={report.rows} />
          {summary}
        </>
      )}
    </div>
  );
}
