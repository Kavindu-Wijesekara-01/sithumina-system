/**
 * Live reads behind the Mobile Admin figures, matching the web dashboard's
 * queries. The calculations themselves are in trip-metrics.ts and ledger.ts.
 */
import { useEffect, useState } from "react";
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "../config/firebase";
import type { LedgerBooking } from "./ledger";
import type { BookingLookup, MetricBooking } from "./trip-metrics";

export type AnalyticsBooking = MetricBooking &
  LedgerBooking & {
    customerName?: string;
    customerPhone?: string;
    acceptedAt?: number;
    tripDirection?: string;
  };

export interface WalletRecord {
  id: string;
  type: string;
  amount: number;
  bookingId?: string;
  balanceAfter?: number;
  note?: string;
  createdAt: number;
}

/** Statuses of bookings that still need work. */
const OPEN_STATUSES = [
  "pending", "awaiting_payment", "payment_submitted", "accepted", "booked",
  "assigned", "goods_collected", "in_transit", "delivered",
];

const bookings = () => collection(db, "bookings");

const toBooking = (d: QueryDocumentSnapshot): AnalyticsBooking => {
  const data = d.data() as Record<string, any>;
  // Old copies stored under another document ID are the same booking
  return { ...data, id: String(data.id || data.trackingId || d.id) } as AnalyticsBooking;
};

const unique = (rows: AnalyticsBooking[]) => Array.from(new Map(rows.map((b) => [b.id, b])).values());

/** Open and recent bookings, kept live, plus everything that moved in the chosen dates. */
export function useListBookings(from: number, to: number) {
  const [live, setLive] = useState<{ open: AnalyticsBooking[]; recent: AnalyticsBooking[] }>({ open: [], recent: [] });
  const [period, setPeriod] = useState({ key: "", rows: [] as AnalyticsBooking[], error: false });
  const [liveError, setLiveError] = useState(false);

  useEffect(() => {
    const failed = () => setLiveError(true);
    const stopOpen = onSnapshot(
      query(bookings(), where("status", "in", OPEN_STATUSES)),
      (snap) => setLive((s) => ({ ...s, open: snap.docs.map(toBooking) })),
      failed
    );
    const stopRecent = onSnapshot(
      query(bookings(), orderBy("createdAt", "desc"), limit(200)),
      (snap) => setLive((s) => ({ ...s, recent: snap.docs.map(toBooking) })),
      failed
    );
    return () => {
      stopOpen();
      stopRecent();
    };
  }, []);

  const key = `${from}-${to}`;
  useEffect(() => {
    let current = true;
    const read = async (...constraints: QueryConstraint[]) =>
      (await getDocs(query(bookings(), ...constraints))).docs.map(toBooking);
    const everything = async () => {
      const all: AnalyticsBooking[] = [];
      let cursor: QueryDocumentSnapshot | null = null;
      for (;;) {
        const page: { docs: QueryDocumentSnapshot[] } = await getDocs(
          query(bookings(), orderBy("createdAt", "desc"), ...(cursor ? [startAfter(cursor)] : []), limit(500))
        );
        all.push(...page.docs.map(toBooking));
        if (page.docs.length < 500) return all;
        cursor = page.docs[page.docs.length - 1];
      }
    };
    const allTime = from <= 0 && to >= Number.MAX_SAFE_INTEGER;
    const load = allTime
      ? everything()
      : Promise.all(
          ["rideEndedAt", "paymentApprovedAt", "finalPaymentAt"].map((field) =>
            read(where(field, ">=", Math.max(1, from)), where(field, "<", to))
          )
        ).then((lists) => lists.flat());
    load
      .then((rows) => current && setPeriod({ key, rows, error: false }))
      .catch((e) => {
        console.warn("Booking figures query failed:", e);
        if (current) setPeriod({ key, rows: [], error: true });
      });
    return () => {
      current = false;
    };
  }, [key, from, to]);

  const ready = period.key === key;
  return {
    // Live copies win over the one-off read
    rows: unique([...(ready ? period.rows : []), ...live.recent, ...live.open]),
    loading: !ready,
    error: liveError || (ready && period.error),
  };
}

/** Every booking of one rider, lorry or owner, kept live. */
export function useEntityBookings(lookups: BookingLookup[]) {
  const key = JSON.stringify(lookups);
  const [state, setState] = useState({ key: "", rows: [] as AnalyticsBooking[], error: false });

  useEffect(() => {
    const list = JSON.parse(key) as BookingLookup[];
    if (list.length === 0) return;
    const results: AnalyticsBooking[][] = list.map(() => []);
    const ready = new Set<number>();
    let failed = false;
    const publish = () => {
      if (ready.size < list.length) return;
      setState({ key, rows: unique(results.flat()), error: failed });
    };
    const stops = list.map(([field, value], i) =>
      onSnapshot(
        query(bookings(), where(field, "==", value)),
        (snap) => {
          results[i] = snap.docs.map(toBooking);
          ready.add(i);
          publish();
        },
        () => {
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
    loading: lookups.length > 0 && !current,
    error: current && state.error,
  };
}

/** An outside owner's wallet entries, newest first. */
export function useWallet(employeeId: string) {
  const [state, setState] = useState({ id: "", entries: [] as WalletRecord[], error: false });
  useEffect(() => {
    if (!employeeId) return;
    return onSnapshot(
      query(collection(db, "commission_transactions"), where("employeeId", "==", employeeId)),
      (snap) =>
        setState({
          id: employeeId,
          error: false,
          entries: snap.docs
            .map((d) => ({ ...(d.data() as WalletRecord), id: d.id }))
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
        }),
      () => setState({ id: employeeId, entries: [], error: true })
    );
  }, [employeeId]);
  const current = state.id === employeeId;
  return {
    entries: current ? state.entries : [],
    loading: Boolean(employeeId) && !current,
    error: current && state.error,
  };
}
