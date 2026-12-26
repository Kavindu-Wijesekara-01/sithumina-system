"use client";

/** Who brought in the most: customers, lorries or riders of the chosen days, and what each one did. */
import { useMemo, useState } from "react";
import BookingLink from "@/components/admin/BookingLink";
import { Stat, type PeriodValue } from "./ui";
import { card, CompareTable, KINDS, Pie, type SortKey } from "./CompareTable";
import { EntityLink, type OpenEntity } from "./FuelReport";
import { downloadCsv, periodLabel, ReportButtons, ReportPeriod, usePrint } from "./report-tools";
import { useAllBookings, useFuelRecords, useRevenue, type RevenueSource } from "./useRevenue";
import { idleDays } from "@/lib/business-reports";
import { fuelCost, plateKey } from "@/lib/fuel";
import { todayYmd } from "@/lib/ledger";
import { formatRs } from "@/lib/commission";
import { compareBy, entityRevenue, partiesOf, topWithOther, type EntityKind, type EntityLine } from "@/lib/revenue-breakdown";

const OTHERS: Record<EntityKind, EntityKind[]> = {
  customer: ["lorry", "rider"],
  lorry: ["customer", "rider"],
  rider: ["customer", "lorry"],
};
const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? "hire" : "hires"}`;
const km = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })} km`;
const cents = (n: number) => Math.round(n * 100) / 100;

export default function EntityReport({ kind, source, range, onRange, picked, onPick, open }: {
  kind: EntityKind;
  source: RevenueSource;
  range: PeriodValue;
  onRange: (v: PeriodValue) => void;
  /** The key of the customer, lorry or rider shown in full. */
  picked: string;
  onPick: (key: string) => void;
  open: OpenEntity;
}) {
  const [sort, setSort] = useState<SortKey>("revenue");
  const { from, to, data, loading: revenueLoading, bookingsError, ledgerError } = useRevenue(source, range);
  const fuel = useFuelRecords(from, to);
  // A long hire can begin before the period and end after it
  const everything = useAllBookings(source, kind === "lorry");
  const { vehicles } = source;
  const { print, sheet } = usePrint();

  const fuelOf = useMemo(() => {
    const sums = new Map<string, { plate: string; cost: number; litres: number }>();
    for (const f of fuel.records) {
      const key = plateKey(f.plate);
      const sum = sums.get(key) || { plate: f.plate, cost: 0, litres: 0 };
      sums.set(key, { ...sum, cost: cents(sum.cost + fuelCost(f)), litres: Math.round((sum.litres + f.litres) * 1000) / 1000 });
    }
    return sums;
  }, [fuel.records]);

  const lines = useMemo(() => {
    const list = compareBy(data, kind);
    if (kind !== "lorry") return list;
    // A lorry that only took fuel still counts, so the fuel column adds up
    const known = new Set(list.map((l) => l.key));
    const others = new Map((vehicles || []).map((v) => [plateKey(v.plate || ""), String(v.plate || "").toUpperCase()]));
    for (const [key, f] of fuelOf) others.set(key, others.get(key) || f.plate);
    others.delete("");
    const idle = Array.from(others).filter(([key]) => !known.has(key)).map(([key, label]): EntityLine => ({
      key, label, detail: "", revenue: 0, share: 0, trips: 0, km: 0, fare: 0, extra: 0, due: 0, average: 0,
    }));
    return [...list, ...idle];
  }, [data, kind, fuelOf, vehicles]);

  const idle = useMemo(
    () => idleDays(everything.bookings, kind === "lorry" ? lines.map((l) => l.key) : [], from > 0 ? todayYmd(from) : "", to < Number.MAX_SAFE_INTEGER ? todayYmd(to - 1) : "", todayYmd()),
    [everything.bookings, kind, lines, from, to]
  );
  /** Fare per km of the hires whose distance is known. */
  const perKm = useMemo(() => {
    const sums = new Map<string, { fare: number; km: number }>();
    for (const t of data.trips) {
      if (!t.distance.km) continue;
      const sum = sums.get(t.plateKey) || { fare: 0, km: 0 };
      sums.set(t.plateKey, { fare: sum.fare + t.fare, km: sum.km + t.distance.km });
    }
    return (key: string) => {
      const sum = sums.get(key);
      return sum ? cents(sum.fare / sum.km) : 0;
    };
  }, [data]);

  const loading = revenueLoading || (kind === "lorry" && (fuel.loading || everything.loading));
  const failed = bookingsError || ledgerError || (kind === "lorry" && (fuel.error || everything.error));
  const fuelCostOf = (l: EntityLine) => fuelOf.get(l.key)?.cost || 0;
  const extra = kind === "lorry"
    ? [
      { label: "Fuel Cost", value: fuelCostOf },
      { label: "Revenue after Fuel", value: (l: EntityLine) => cents(l.revenue - fuelCostOf(l)) },
      { label: "Fare per KM", value: (l: EntityLine) => perKm(l.key), total: "" },
      {
        label: "Idle Days",
        value: (l: EntityLine) => idle.get(l.key)?.idle || 0,
        show: (l: EntityLine) => (idle.has(l.key) && l.key ? `${idle.get(l.key)!.idle} of ${idle.get(l.key)!.days}` : "-"),
        total: "",
      },
    ]
    : [];
  const hide: SortKey[] = kind === "lorry" ? ["extra", "average"] : [];
  const named = lines.filter((l) => l.key && l.key !== "removed");
  const best = (key: SortKey) => named.reduce<EntityLine | null>((a, l) => (l[key] > (a ? a[key] : 0) ? l : a), null);
  const one = KINDS[kind].one;
  const active = named.find((l) => l.key === picked);
  const mine = useMemo(() => (picked ? entityRevenue(data, kind, picked) : null), [data, kind, picked]);

  const leader = (label: string, line: EntityLine | null, value: (l: EntityLine) => string) => (
    <button
      type="button"
      disabled={!line}
      onClick={() => line && onPick(line.key)}
      className="cursor-pointer rounded-xl border border-gray-200 bg-white p-4 text-left disabled:cursor-default"
    >
      <span className="block text-xs text-gray-500">{label}</span>
      <span className="mt-1 block text-base font-bold break-words text-gray-900">{line?.label || "-"}</span>
      <span className="block text-sm font-semibold text-gray-700 tabular-nums">{line ? value(line) : ""}</span>
    </button>
  );
  const leaders = (
    <div data-testid="report-leaders" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {leader("Highest Revenue", best("revenue"), (l) => formatRs(l.revenue))}
      {leader("Most Hires", best("trips"), (l) => count(l.trips))}
      {leader("Longest Distance", best("km"), (l) => km(l.km))}
    </div>
  );

  const detail = active && mine && (
    <section data-testid="entity-detail" className="flex flex-col gap-3 rounded-xl border-2 border-gray-900 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-gray-900">
          {active.label}
          {active.detail && <span className="ml-2 text-sm font-normal text-gray-500">{active.detail}</span>}
        </h3>
        <button type="button" onClick={() => onPick("")} className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm">
          Close
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenue" value={formatRs(active.revenue)} hint={`${active.share}% of all`} />
        <Stat label="Hires" value={String(active.trips)} hint={active.trips ? `Average ${formatRs(active.average)}` : undefined} />
        <Stat label="Distance" value={km(active.km)} />
        <Stat label="Pending" value={formatRs(active.due)} />
        {kind === "lorry" && (
          <>
            <Stat label="Fuel" value={`${(fuelOf.get(active.key)?.litres || 0).toLocaleString("en-US", { maximumFractionDigits: 3 })} L`} />
            <Stat label="Fuel Cost" value={formatRs(fuelCostOf(active))} />
            <Stat label="Revenue after Fuel" value={formatRs(cents(active.revenue - fuelCostOf(active)))} />
            <Stat label="Idle Days" value={String(idle.get(active.key)?.idle ?? "-")} hint={idle.has(active.key) ? `of ${idle.get(active.key)!.days} days` : undefined} />
          </>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {OTHERS[kind].map((other) => (
          <div key={other} className="min-w-0 rounded-lg border border-gray-200 p-3">
            <h4 className="mb-2 text-xs font-bold text-gray-900">{KINDS[other].title}</h4>
            <table className="w-full text-left text-xs">
              <tbody>
                {compareBy(mine, other).map((l) => (
                  <tr key={l.key || "none"} className="border-t border-gray-100">
                    <td className="py-1.5 pr-3"><EntityLink kind={other} party={l} open={open} /></td>
                    <td className="py-1.5 pr-3 text-right whitespace-nowrap">{count(l.trips)}</td>
                    <td className="py-1.5 text-right font-semibold whitespace-nowrap tabular-nums">{formatRs(l.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table data-testid="entity-hires" className="w-full text-left text-xs text-gray-900">
          <thead className="bg-gray-50 text-gray-700">
            <tr>
              {["Date", "Booking", "Route", ...OTHERS[kind].map((o) => KINDS[o].one)].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">{h}</th>
              ))}
              {["Distance", "Fare", "Paid", "Pending"].map((h) => (
                <th key={h} className="px-3 py-2 text-right font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {[...mine.trips].sort((a, b) => b.day.localeCompare(a.day)).map((t) => (
              <tr key={t.id}>
                <td className="px-3 py-1.5 whitespace-nowrap">{t.day || "No date"}</td>
                <td className="px-3 py-1.5"><BookingLink id={t.id} /></td>
                <td className="px-3 py-1.5">{t.pickup} → {t.delivery}</td>
                {OTHERS[kind].map((o) => (
                  <td key={o} className="px-3 py-1.5"><EntityLink kind={o} party={partiesOf(t)[o]} open={open} /></td>
                ))}
                <td className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">{t.distance.km ? km(t.distance.km) : "-"}</td>
                <td className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">{formatRs(t.fare)}</td>
                <td className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">{formatRs(t.paid)}</td>
                <td className={`px-3 py-1.5 text-right whitespace-nowrap tabular-nums ${t.due > 0 ? "font-semibold text-red-700" : ""}`}>{t.due > 0 ? formatRs(t.due) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ReportPeriod value={range} onChange={onRange} />
        <ReportButtons
          disabled={loading || failed || !lines.length}
          onPrint={print}
          onCsv={() =>
            downloadCsv(`${KINDS[kind].title.toLowerCase()}-report`, [
              [one, "Detail", "Revenue", "Share %", "Trips", "Distance (km)", "Trip Fares", "Extra Charges", "Average Fare", "Pending", ...extra.map((e) => e.label)],
              ...lines.map((l) => [l.label, l.detail, l.revenue, l.share, l.trips, l.km, l.fare, l.extra, l.average, l.due, ...extra.map((e) => e.value(l))]),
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
      ) : !lines.length ? (
        <p className={`${card} text-center text-sm text-gray-500`}>No hires or payments on these days.</p>
      ) : (
        <>
          {leaders}
          {detail}
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <CompareTable kind={kind} lines={lines} sort={sort} onSort={setSort} onPick={(l) => onPick(l.key === picked ? "" : l.key)} picked={picked} extra={extra} hide={hide} />
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <Pie title={`Revenue by ${one}`} items={topWithOther(lines.map((l) => ({ label: l.label, value: l.revenue })))} />
            <Pie
              title={`Hires by ${one}`}
              format={(n) => String(n)}
              items={topWithOther([...lines].sort((a, b) => b.trips - a.trips).map((l) => ({ label: l.label, value: l.trips })))}
            />
          </div>
        </>
      )}
      {sheet(
        `${KINDS[kind].title} · ${periodLabel(range)}`,
        <>
          {leaders}
          <CompareTable kind={kind} lines={lines} sort={sort} extra={extra} hide={hide} />
          {detail}
        </>
      )}
    </div>
  );
}
