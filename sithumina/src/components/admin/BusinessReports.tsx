"use client";

/** The simple tables of Finance, Customers and Fuel. */
import { useEffect, useMemo, useState } from "react";
import BookingLink from "@/components/admin/BookingLink";
import { getIncomeTargetsAction, saveIncomeTargetAction } from "@/actions/targets";
import { Stat, type PeriodValue } from "./ui";
import ReportTable, { count, LinkButton, rs, sumOf, type Column } from "./ReportTable";
import { EntityLink, type OpenEntity } from "./FuelReport";
import { periodLabel, ReportPeriod } from "./report-tools";
import { useAllBookings, useFuelRecords, useRevenue, type RevenueSource } from "./useRevenue";
import {
  fuelByLorry, fuelByStation, lostCustomers, monthReport, owingCustomers, previousMonth,
  type LorryFuel, type LostCustomer, type MonthRow, type OwingCustomer, type StationFuel,
} from "@/lib/business-reports";
import { periodRange, todayYmd } from "@/lib/ledger";
import { partiesOf } from "@/lib/revenue-breakdown";

interface Props {
  source: RevenueSource;
  open: OpenEntity;
}
interface PeriodProps extends Props {
  range: PeriodValue;
  onRange: (v: PeriodValue) => void;
}

const money = <T,>(label: string, of: (r: T) => number, total = true): Column<T> => ({
  label, value: of, show: (r) => (of(r) ? rs(of(r)) : "-"), total: total ? (rows) => rs(sumOf(rows, of)) : undefined,
});
const km = (n: number) => `${count(n)} km`;

/* ------------------------------------------------------------- Outstanding */

export function OutstandingReport({ source, open }: Props) {
  const { trips, loading, error } = useAllBookings(source);
  const [picked, setPicked] = useState("");
  const rows = useMemo(() => owingCustomers(trips, todayYmd()), [trips]);
  const keyOf = (r: OwingCustomer) => r.customer.key || "none";
  const columns: Column<OwingCustomer>[] = [
    {
      label: "Customer",
      value: (r) => r.customer.label,
      show: (r) => <LinkButton expanded={picked === keyOf(r)} onClick={() => setPicked(picked === keyOf(r) ? "" : keyOf(r))}>{r.customer.label}</LinkButton>,
    },
    { label: "Phone", value: (r) => r.customer.detail },
    { label: "Hires", value: (r) => r.hires.length, total: (all) => sumOf(all, (r) => r.hires.length) },
    money("0-30 Days", (r) => r.ages[0]),
    money("31-60 Days", (r) => r.ages[1]),
    money("61-90 Days", (r) => r.ages[2]),
    money("Over 90 Days", (r) => r.ages[3]),
    { ...money<OwingCustomer>("Total Owed", (r) => r.total), show: (r) => <strong>{rs(r.total)}</strong> },
    { label: "Oldest (Days)", value: (r) => r.oldest },
  ];
  return (
    <ReportTable
      name="outstanding" title={`Outstanding · ${todayYmd()}`} columns={columns} rows={rows} keyOf={keyOf} sortBy="Total Owed"
      loading={loading} failed={error} empty="No customer owes money." openKey={picked}
      detail={(r) => (
        <table data-testid="outstanding-hires" className="w-full text-left text-xs">
          <thead>
            <tr>{["Date", "Days", "Booking", "Route", "Lorry", "Fare", "Paid", "Owed"].map((h) => <th key={h} className="py-1 pr-3 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {r.hires.map((h) => (
              <tr key={h.id} className="border-t border-gray-200">
                <td className="py-1.5 pr-3 whitespace-nowrap">{h.day || "-"}</td>
                <td className="py-1.5 pr-3 tabular-nums">{h.days}</td>
                <td className="py-1.5 pr-3"><BookingLink id={h.id} /></td>
                <td className="py-1.5 pr-3">{h.pickup} → {h.delivery}</td>
                <td className="py-1.5 pr-3"><EntityLink kind="lorry" party={partiesOf(h).lorry} open={open} /></td>
                <td className="py-1.5 pr-3 tabular-nums">{rs(h.fare)}</td>
                <td className="py-1.5 pr-3 tabular-nums">{rs(h.paid)}</td>
                <td className="py-1.5 pr-3 font-semibold tabular-nums">{rs(h.due)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    />
  );
}

/* ------------------------------------------- Customers who stopped coming */

export function LostCustomersReport({ source, open }: Props) {
  const { bookings, loading, error } = useAllBookings(source);
  const rows = useMemo(() => lostCustomers(bookings, todayYmd()), [bookings]);
  const columns: Column<LostCustomer>[] = [
    {
      label: "Customer",
      value: (r) => r.customer.label,
      show: (r) => <LinkButton onClick={() => open("customer", r.customer.key, { period: "all", from: "", to: "" })}>{r.customer.label}</LinkButton>,
    },
    { label: "Phone", value: (r) => r.customer.detail },
    { label: "Hires", value: (r) => r.hires, total: (all) => count(sumOf(all, (r) => r.hires)) },
    { label: "Came Every (Days)", value: (r) => r.every },
    { label: "Last Hire", value: (r) => r.last },
    { label: "Days Away", value: (r) => r.days },
    money("Total Fares", (r) => r.fares),
  ];
  return (
    <ReportTable
      name="not-coming" title={`Customers Not Coming · ${todayYmd()}`} columns={columns} rows={rows} keyOf={(r) => r.customer.key} sortBy="Total Fares"
      loading={loading} failed={error} empty="Every regular customer is still coming."
    />
  );
}

/* -------------------------------------------------------------------- Fuel */

const dayLimits = (range: PeriodValue): [string, string] => {
  const [from, to] = periodRange(range.period, range.from, range.to);
  return [from > 0 ? todayYmd(from) : "", to < Number.MAX_SAFE_INTEGER ? todayYmd(to - 1) : ""];
};

export function LorryFuelReport({ source, open, range, onRange }: PeriodProps) {
  const { trips, loading, error } = useAllBookings(source);
  // The reading before the period is needed too
  const fuel = useFuelRecords(0, Number.MAX_SAFE_INTEGER);
  const [first, last] = dayLimits(range);
  const rows = useMemo(() => fuelByLorry(fuel.records, trips, first, last), [fuel.records, trips, first, last]);
  const columns: Column<LorryFuel>[] = [
    { label: "Lorry", value: (r) => r.plate, show: (r) => <LinkButton onClick={() => open("lorry", r.key)}>{r.plate}</LinkButton> },
    { label: "KM per Litre", value: (r) => r.kmPerLitre, show: (r) => <strong>{count(r.kmPerLitre || 0, 2)}</strong> },
    { label: "Fuel Cost per KM", value: (r) => r.costPerKm, show: (r) => rs(r.costPerKm || 0) },
    { label: "Fuel (L)", value: (r) => r.litres, show: (r) => count(r.litres, 3), total: (all) => count(sumOf(all, (r) => r.litres), 3) },
    money("Fuel Cost", (r) => r.cost),
    { label: "Meter From", value: (r) => (r.meterKm === null ? "" : r.fromDate) },
    { label: "Meter To", value: (r) => (r.meterKm === null ? "" : r.toDate) },
    { label: "Meter KM", value: (r) => r.meterKm, show: (r) => km(r.meterKm || 0), total: (all) => km(sumOf(all, (r) => r.meterKm)) },
    { label: "Hires", value: (r) => (r.meterKm === null ? null : r.hires), show: (r) => `${r.hires}${r.hiresWithoutKm ? ` (${r.hiresWithoutKm} no km)` : ""}`, total: (all) => sumOf(all, (r) => r.hires) },
    { label: "Hire KM", value: (r) => (r.meterKm === null ? null : r.hireKm), show: (r) => km(r.hireKm), total: (all) => km(sumOf(all, (r) => r.hireKm)) },
    {
      label: "KM without Hire",
      value: (r) => r.otherKm,
      show: (r) => <strong>{km(r.otherKm || 0)}{r.meterKm ? ` (${Math.round(((r.otherKm || 0) / r.meterKm) * 100)}%)` : ""}</strong>,
      total: (all) => km(sumOf(all, (r) => r.otherKm)),
    },
  ];
  return (
    <ReportTable
      name="fuel-by-lorry" title={`Fuel by Lorry · ${periodLabel(range)}`} columns={columns} rows={rows} keyOf={(r) => r.key} sortBy="KM without Hire"
      controls={<ReportPeriod value={range} onChange={onRange} />} loading={loading || fuel.loading} failed={error || fuel.error} empty="No fuel records on these days."
    />
  );
}

export function StationReport({ range, onRange }: Omit<PeriodProps, "source" | "open">) {
  const [from, to] = periodRange(range.period, range.from, range.to);
  const fuel = useFuelRecords(from, to);
  const rows = useMemo(() => fuelByStation(fuel.records), [fuel.records]);
  const price = (label: string, of: (r: StationFuel) => number): Column<StationFuel> => ({ label, value: of, show: (r) => rs(of(r)) });
  const columns: Column<StationFuel>[] = [
    { label: "Filling Station", value: (r) => r.station },
    { label: "Fills", value: (r) => r.fills, total: (all) => sumOf(all, (r) => r.fills) },
    { label: "Fuel (L)", value: (r) => r.litres, show: (r) => count(r.litres, 3), total: (all) => count(sumOf(all, (r) => r.litres), 3) },
    money("Fuel Cost", (r) => r.cost),
    price("Average per Litre", (r) => r.average),
    price("Lowest", (r) => r.lowest),
    price("Highest", (r) => r.highest),
    price("Last Price", (r) => r.lastPrice),
    { label: "Last Date", value: (r) => r.lastDate },
  ];
  return (
    <ReportTable
      name="filling-stations" title={`Filling Stations · ${periodLabel(range)}`} columns={columns} rows={rows} keyOf={(r) => r.station.toLowerCase()} sortBy="Average per Litre" down={false}
      controls={<ReportPeriod value={range} onChange={onRange} />} loading={fuel.loading} failed={fuel.error} empty="No fuel records on these days."
    />
  );
}

/* ------------------------------------------------------------------ Months */

export function MonthsReport({ source }: { source: RevenueSource }) {
  const today = todayYmd();
  const thisMonth = today.slice(0, 7);
  const range = useMemo((): PeriodValue => {
    let first = thisMonth;
    for (let i = 1; i < 12; i += 1) first = previousMonth(first);
    return { period: "custom", from: `${first}-01`, to: today };
  }, [thisMonth, today]);
  const { from, to, data, loading, bookingsError, ledgerError } = useRevenue(source, range);
  const fuel = useFuelRecords(from, to);
  const [targets, setTargets] = useState<Record<string, number> | null>(null);
  const [failed, setFailed] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    getIncomeTargetsAction()
      .then((res) => {
        if (!active) return;
        setTargets(res.success ? res.data : {});
        setFailed(!res.success);
      })
      .catch(() => {
        if (!active) return;
        setTargets({});
        setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const report = useMemo(() => monthReport({ ...data, fuel: fuel.records }, targets || {}, today), [data, fuel.records, targets, today]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await saveIncomeTargetAction(thisMonth, Number(typed)).catch(() => null);
    if (!res?.success) return setError(res?.error || "Failed to save the income target.");
    setTargets((t) => ({ ...t, [res.data.month]: res.data.amount }));
    setTyped(null);
    setError("");
  };
  const columns: Column<MonthRow>[] = [
    { label: "Month", value: (r) => r.month },
    { label: "Hires", value: (r) => r.hires, total: (all) => count(sumOf(all, (r) => r.hires)) },
    { ...money<MonthRow>("Income", (r) => r.income), show: (r) => <strong>{rs(r.income)}</strong> },
    money("Online Income", (r) => r.online),
    {
      label: "vs Previous Month",
      value: (r) => r.change,
      show: (r) => `${(r.change || 0) > 0 ? "+" : ""}${r.change}%${r.month === thisMonth ? ` (days 1-${report.day})` : ""}`,
    },
    money("Fuel Cost", (r) => r.fuel),
    money("Income after Fuel", (r) => r.afterFuel),
    { label: "Target", value: (r) => r.target || null, show: (r) => rs(r.target) },
    { label: "Target Reached", value: (r) => r.reached, show: (r) => `${r.reached}%` },
  ];
  const busy = loading || fuel.loading || !targets;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!busy && (
        <div data-testid="month-summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={`This Month (1-${report.day})`} value={rs(report.now)} />
          <Stat label={`Last Month (1-${report.day})`} value={rs(report.sameDays)} />
          <Stat label="Last Month" value={rs(report.previous)} />
          <Stat label="Left to Target" value={report.target ? rs(Math.max(0, Math.round((report.target - report.now) * 100) / 100)) : "-"} />
        </div>
      )}
      <ReportTable
        name="months" title="Month by Month" columns={columns} rows={report.rows} keyOf={(r) => r.month} sortBy="Month"
        loading={busy} failed={bookingsError || ledgerError || fuel.error || failed} empty="No records."
        controls={
          <form onSubmit={save} className="flex flex-wrap items-center gap-2">
            <label htmlFor="income-target" className="text-sm text-gray-700">Monthly Income Target (LKR)</label>
            <input
              id="income-target" type="number" min="0" step="any" required
              value={typed ?? (report.target || "")}
              onChange={(e) => setTyped(e.target.value)}
              className="w-40 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
            <button type="submit" disabled={typed === null || busy} className="cursor-pointer rounded-lg border border-gray-900 bg-gray-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
              Save
            </button>
            {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
          </form>
        }
      />
    </div>
  );
}
