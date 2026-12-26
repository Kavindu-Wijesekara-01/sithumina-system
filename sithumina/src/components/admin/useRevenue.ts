"use client";

/** Revenue of the chosen days. Finance and every report read it here, so they always agree. */
import { useEffect, useMemo, useState } from "react";
import { getFuelRecordsAction } from "@/actions/fuel";
import { fetchBookingsForPeriod } from "@/lib/booking-feed";
import type { ReportDriver } from "@/lib/booking-report";
import type { FuelRecord } from "@/lib/fuel";
import { periodRange, summarise, todayYmd, withExternalOwners } from "@/lib/ledger";
import { revenueData } from "@/lib/revenue-breakdown";
import type { StoredBooking } from "@/lib/server-store";
import type { PeriodValue } from "./ui";
import { useBookingQuery } from "./useBookingQuery";
import { useLedger } from "./useLedger";

export interface RevenueSource {
  bookings: StoredBooking[];
  owners?: Array<{ id: string; plateNumber?: string }>;
  drivers?: Array<Omit<ReportDriver, "id"> & { id?: string; driverId?: string }>;
}

const NOBODY: never[] = [];

export function useRevenue({ bookings: live, owners = NOBODY, drivers = NOBODY }: RevenueSource, range: PeriodValue) {
  const [from, to] = periodRange(range.period, range.from, range.to);
  const ledger = useLedger();
  const { wallet, reversals } = ledger;
  const period = useBookingQuery(`${from}-${to}`, () => fetchBookingsForPeriod(from, to), live);
  const bookings = useMemo(() => withExternalOwners(period.bookings, owners), [period.bookings, owners]);
  const totals = useMemo(() => summarise(bookings, from, to, { wallet, reversals }), [bookings, from, to, wallet, reversals]);
  const data = useMemo(
    () => revenueData(bookings, from, to, { wallet, reversals }, drivers.map((d) => ({ ...d, id: String(d.driverId || d.id || "") }))),
    [bookings, from, to, wallet, reversals, drivers]
  );
  return { from, to, data, totals, loading: period.loading || ledger.loading, bookingsError: period.error, ledgerError: ledger.error };
}

/** The fuel records of the chosen days. */
export function useFuelRecords(from: number, to: number) {
  const first = from > 0 ? todayYmd(from) : "";
  const last = to < Number.MAX_SAFE_INTEGER ? todayYmd(to - 1) : "";
  const key = `${first}|${last}`;
  const [state, setState] = useState({ key: "", records: [] as FuelRecord[], error: false });
  useEffect(() => {
    let current = true;
    getFuelRecordsAction({ from: first, to: last })
      .then((res) => current && setState({ key, records: res.success ? res.data : [], error: !res.success }))
      .catch(() => current && setState({ key, records: [], error: true }));
    return () => {
      current = false;
    };
  }, [key, first, last]);
  const ready = state.key === key;
  return { records: ready ? state.records : (NOBODY as FuelRecord[]), loading: !ready, error: ready && state.error };
}
