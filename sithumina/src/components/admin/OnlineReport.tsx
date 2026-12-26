"use client";

/** Finance > Online Bookings: the income of website bookings beside the office's own. */
import { useMemo } from "react";
import { compareChannels, partiesOf, revenueOverTime, type ChannelLine } from "@/lib/revenue-breakdown";
import type { HireRow } from "@/lib/booking-report";
import BookingLink from "./BookingLink";
import { card, Pie } from "./CompareTable";
import { EntityLink, type OpenEntity } from "./FuelReport";
import { periodLabel, ReportPeriod } from "./report-tools";
import ReportTable, { rs, sumOf, type Column } from "./ReportTable";
import { Columns } from "./RevenuePanel";
import { Stat, type PeriodValue } from "./ui";
import { useRevenue, type RevenueSource } from "./useRevenue";

export default function OnlineReport({ source, range, onRange, open }: {
  source: RevenueSource;
  range: PeriodValue;
  onRange: (v: PeriodValue) => void;
  open: OpenEntity;
}) {
  const { from, to, data, loading, bookingsError, ledgerError } = useRevenue(source, range);
  const lines = useMemo(() => compareChannels(data), [data]);
  const online = lines[0];
  const hires = useMemo(() => data.trips.filter((t) => t.online), [data]);
  const time = useMemo(() => revenueOverTime(data.payments.filter((p) => p.online), from, to), [data, from, to]);
  const failed = bookingsError || ledgerError;

  const channels: Column<ChannelLine>[] = [
    { label: "Bookings", value: (r) => r.label },
    { label: "Income", value: (r) => r.income, show: (r) => <strong>{rs(r.income)}</strong>, total: (all) => rs(sumOf(all, (r) => r.income)) },
    { label: "Share", value: (r) => r.share, show: (r) => `${r.share}%` },
    { label: "Completed Hires", value: (r) => r.hires, total: (all) => sumOf(all, (r) => r.hires) },
    { label: "Fares", value: (r) => r.fares, show: (r) => rs(r.fares), total: (all) => rs(sumOf(all, (r) => r.fares)) },
    { label: "Average Fare", value: (r) => r.average, show: (r) => rs(r.average) },
    { label: "Pending", value: (r) => r.due, show: (r) => rs(r.due), total: (all) => rs(sumOf(all, (r) => r.due)) },
  ];
  const rows: Column<HireRow>[] = [
    { label: "Booking", value: (r) => r.id, show: (r) => <BookingLink id={r.id} /> },
    { label: "Date", value: (r) => r.day },
    { label: "Customer", value: (r) => partiesOf(r).customer.label, show: (r) => <EntityLink kind="customer" party={partiesOf(r).customer} open={open} /> },
    { label: "Route", value: (r) => `${r.pickup} → ${r.delivery}` },
    { label: "Lorry", value: (r) => r.plate },
    { label: "Rider", value: (r) => r.personName },
    { label: "Fare", value: (r) => r.fare, show: (r) => rs(r.fare), total: (all) => rs(sumOf(all, (r) => r.fare)) },
    { label: "Paid", value: (r) => r.paid, show: (r) => rs(r.paid), total: (all) => rs(sumOf(all, (r) => r.paid)) },
    { label: "Pending", value: (r) => r.due, show: (r) => rs(r.due), total: (all) => rs(sumOf(all, (r) => r.due)) },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ReportPeriod value={range} onChange={onRange} />
      {!loading && !failed && (
        <>
          <div data-testid="online-summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Online Income" value={rs(online.income)} />
            <Stat label="Share of Booking Income" value={`${online.share}%`} />
            <Stat label="Completed Online Hires" value={String(online.hires)} />
            <Stat label="Pending" value={rs(online.due)} />
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <Pie title="Online and Office Income" items={lines.map((l) => ({ label: l.label, value: Math.max(0, l.income) }))} />
            {time.buckets.length > 0 && (
              <section className={`${card} min-w-0 lg:col-span-2`}>
                <h3 className="mb-3 text-sm font-semibold text-gray-900">Online Income by {time.by === "day" ? "Day" : "Month"}</h3>
                <Columns buckets={time.buckets} />
              </section>
            )}
          </div>
        </>
      )}
      <ReportTable
        name="online-office" title={`Online and Office Bookings · ${periodLabel(range)}`} columns={channels} rows={lines} keyOf={(r) => r.label}
        sortBy="Bookings" loading={loading} failed={failed} empty="No records."
      />
      {!loading && (
        <ReportTable
          name="online-hires" title={`Completed Online Bookings · ${periodLabel(range)}`} columns={rows} rows={hires} keyOf={(r) => r.id}
          sortBy="Date" loading={false} failed={failed} empty="No completed online bookings."
        />
      )}
    </div>
  );
}
