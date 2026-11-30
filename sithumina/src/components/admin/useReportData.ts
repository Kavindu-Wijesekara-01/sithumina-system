"use client";

/**
 * Live data for the Reports tab: only the bookings of the chosen days (all of
 * them for "All time"), and the commission charged to outside owners' wallets.
 */
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where, type Query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { normaliseBooking, type ReportBooking } from "@/lib/booking-report";
import { dayStart } from "@/lib/ledger";
import type { DayRange, WalletLine } from "@/lib/trip-metrics";

const DAY = 86400000;

/** A finished hire is dated by its end time, or by its scheduled day without one. */
function queriesFor({ from, to }: DayRange): Query[] {
  const bookings = collection(db, "bookings");
  if (!from && !to) return [query(bookings)];
  return [
    query(
      bookings,
      where("rideEndedAt", ">=", Math.max(1, from ? dayStart(from) : 1)),
      where("rideEndedAt", "<", to ? dayStart(to) + DAY : Number.MAX_SAFE_INTEGER)
    ),
    query(bookings, ...(from ? [where("date", ">=", from)] : []), ...(to ? [where("date", "<=", to)] : [])),
  ];
}

export function useReportBookings(range: DayRange, enabled: boolean) {
  const key = enabled ? `${range.from}|${range.to}` : "";
  const [state, setState] = useState({ key: "", rows: [] as ReportBooking[], error: false });

  useEffect(() => {
    if (!key) return;
    const [from, to] = key.split("|");
    const list = queriesFor({ from, to });
    const results: Array<Array<{ docId: string; booking: ReportBooking }>> = list.map(() => []);
    const ready = new Set<number>();
    let failed = false;
    const publish = () => {
      if (ready.size < list.length) return;
      // Old copies stored under another document ID are the same booking; the
      // copy stored under the booking's own ID wins
      const copies = results.flat().sort((a, b) => Number(a.docId === a.booking.id) - Number(b.docId === b.booking.id));
      const byId = new Map(copies.map((c) => [c.booking.id, c.booking]));
      setState({ key, rows: Array.from(byId.values()), error: failed });
    };
    const stops = list.map((source, i) =>
      onSnapshot(
        source,
        (snap) => {
          results[i] = snap.docs.map((d) => ({ docId: d.id, booking: normaliseBooking(d.id, d.data()) }));
          ready.add(i);
          publish();
        },
        (e) => {
          console.warn("Report query failed:", e);
          failed = true;
          ready.add(i);
          publish();
        }
      )
    );
    return () => stops.forEach((stop) => stop());
  }, [key]);

  const current = state.key === key;
  return {
    rows: current ? state.rows : [],
    loading: Boolean(key) && !current,
    error: current && state.error,
  };
}

export function useCommissionEntries() {
  const [state, setState] = useState({ ready: false, entries: [] as WalletLine[], error: false });

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "commission_transactions"), where("type", "in", ["commission_deduction", "adjustment"])),
        (snap) => setState({ ready: true, error: false, entries: snap.docs.map((d) => d.data() as WalletLine) }),
        () => setState({ ready: true, error: true, entries: [] })
      ),
    []
  );

  return { entries: state.entries, loading: !state.ready, error: state.error };
}
