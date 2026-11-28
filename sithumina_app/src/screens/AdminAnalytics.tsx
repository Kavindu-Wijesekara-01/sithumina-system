/**
 * Admin revenue: company totals and bank accounts. Rider, lorry and owner
 * figures are in EntityAnalytics.tsx.
 */
import React, { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type QueryConstraint,
} from "firebase/firestore";
import { db } from "../config/firebase";
import {
  periodRange,
  summarise,
  withExternalOwners,
  type LedgerBooking,
  type LedgerContext,
  type Reversal,
  type WalletEntry,
  type Period,
  type Totals,
} from "../services/ledger";

type Row = Record<string, any> & { id: string };
type Booking = LedgerBooking & Record<string, any>;

const rs = (n: number) => `${n < 0 ? "-" : ""}Rs. ${Math.abs(Number(n) || 0).toLocaleString("en-US")}`;
/** Live copy of a Firestore collection. `error` is set if it cannot be read. */
export function useCollection(name: string): { rows: Row[]; loading: boolean; error: boolean } {
  const [state, setState] = useState({ rows: [] as Row[], loading: true, error: false });
  useEffect(
    () =>
      onSnapshot(
        collection(db, name),
        (snap) =>
          setState({
            rows: snap.docs.map((d) => ({ ...d.data(), id: d.id })),
            loading: false,
            error: false,
          }),
        () => setState((s) => ({ ...s, loading: false, error: true }))
      ),
    [name]
  );
  return state;
}

/** Only the bookings the revenue figures need for the period. */
function useBookings(from: number, to: number) {
  const [state, setState] = useState({ rows: [] as Booking[], loading: true, error: false });
  useEffect(() => {
    let current = true;
    setState((s0) => ({ ...s0, loading: true }));
    const source = collection(db, "bookings");
    const run = async (...constraints: QueryConstraint[]) =>
      (await getDocs(query(source, ...constraints))).docs.map((d) => ({ ...d.data(), id: d.id }) as Booking);
    const allTime = from <= 0 && to >= Number.MAX_SAFE_INTEGER;
    const queries = allTime
      ? [run(orderBy("createdAt", "desc"), limit(1000))]
      : ["rideEndedAt", "paymentApprovedAt", "finalPaymentAt"].map((field) =>
          run(where(field, ">=", Math.max(1, from)), where(field, "<", to))
        );
    // Unpaid completed trips count towards outstanding amounts
    queries.push(run(where("status", "==", "delivered")));
    Promise.all(queries)
      .then((lists) => {
        const rows = Array.from(new Map(lists.flat().map((b) => [b.id, b])).values());
        if (current) setState({ rows, loading: false, error: false });
      })
      .catch((e) => {
        console.warn("Booking figures query failed:", e);
        if (current) setState({ rows: [], loading: false, error: true });
      });
    return () => {
      current = false;
    };
  }, [from, to]);
  return state;
}

export function useTodayBookings() {
  const [from, to] = periodRange("today");
  return useBookings(from, to);
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <View style={s.stat}>
    <Text style={s.muted}>{label}</Text>
    <Text style={s.statValue}>{value}</Text>
  </View>
);

const TotalsView = ({ t }: { t: Totals }) => (
  <View>
    <View style={s.grid}>
      <Stat label="Company revenue" value={rs(t.received)} />
      <Stat label="Owner deposits and top-ups" value={rs(t.deposits)} />
      <Stat label="Refunded" value={rs(t.refunds)} />
      <Stat label="Collected by owners" value={rs(t.ownerFares)} />
      <Stat label="Outstanding" value={rs(t.outstanding)} />
      <Stat label="Cash" value={rs(t.cash)} />
      <Stat label="Bank transfer" value={rs(t.bank)} />
      <Stat label="Completed trips" value={`${t.trips} (${t.returnTrips} return)`} />
      <Stat label="Distance" value={`${t.km.toLocaleString()} km`} />
    </View>
    {t.unrecorded > 0 && <Text style={s.muted}>{rs(t.unrecorded)} has no payment method recorded.</Text>}
    <View style={s.card}>
      <Text style={s.title}>Received by bank account</Text>
      {t.banks.length === 0 ? (
        <Text style={s.muted}>No bank transfers in this period.</Text>
      ) : (
        t.banks.map((b) => (
          <View key={b.bank} style={s.line}>
            <Text style={s.body}>{b.bank}</Text>
            <Text style={s.strong}>{rs(b.amount)}</Text>
          </View>
        ))
      )}
    </View>
  </View>
);

const PERIODS: Array<[Period, string]> = [
  ["today", "Today"],
  ["month", "This month"],
  ["custom", "Custom"],
  ["all", "All time"],
];
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export const AdminAnalytics: React.FC = () => {
  const owners = useCollection("outside_employees").rows;
  const [period, setPeriod] = useState<Period>("today");
  const [fromText, setFrom] = useState("");
  const [toText, setTo] = useState("");

  const [from, to] = periodRange(period, isDate(fromText) ? fromText : "", isDate(toText) ? toText : "");
  const walletState = useCollection("commission_transactions");
  const reversalState = useCollection("payment_reversals");
  const bookingsState = useBookings(from, to);
  const bookings = withExternalOwners(bookingsState.rows, owners);
  const ledger: LedgerContext = {
    wallet: walletState.rows as unknown as WalletEntry[],
    reversals: reversalState.rows as unknown as Reversal[],
  };

  const chip = (on: boolean, label: string, press: () => void) => (
    <TouchableOpacity key={label} style={[s.chip, on && s.chipOn]} onPress={press}>
      <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  if (bookingsState.loading && bookingsState.rows.length === 0) return <Text style={s.muted}>Loading figures...</Text>;
  if (bookingsState.error || walletState.error || reversalState.error) return <Text style={s.due}>Figures could not be loaded. Check your connection.</Text>;

  return (
    <View style={{ gap: 12 }}>
      <View style={s.row}>{PERIODS.map(([id, label]) => chip(period === id, label, () => setPeriod(id)))}</View>
      {period === "custom" && (
        <View style={s.row}>
          <TextInput style={s.input} value={fromText} onChangeText={setFrom} placeholder="From YYYY-MM-DD" />
          <TextInput style={s.input} value={toText} onChangeText={setTo} placeholder="To YYYY-MM-DD" />
        </View>
      )}
      {period === "all" && <Text style={s.muted}>All time shows the newest 1,000 bookings. Use the web for older history.</Text>}
      <TotalsView t={summarise(bookings, from, to, ledger)} />
    </View>
  );
};

const s = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: "#FFFFFF" },
  chipOn: { backgroundColor: "#111827", borderColor: "#111827" },
  chipText: { fontSize: 13, color: "#374151" },
  chipTextOn: { color: "#FFFFFF" },
  input: { flex: 1, minWidth: 130, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 8, padding: 8, backgroundColor: "#FFFFFF", fontSize: 13 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  stat: { flexGrow: 1, flexBasis: "46%", backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", padding: 12 },
  statValue: { fontSize: 17, fontWeight: "700", color: "#111827", marginTop: 4 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, marginTop: 4, gap: 4 },
  title: { fontSize: 14, fontWeight: "700", color: "#111827" },
  body: { fontSize: 13, color: "#1F2937", flexShrink: 1 },
  strong: { fontSize: 13, fontWeight: "700", color: "#111827" },
  muted: { fontSize: 12, color: "#6B7280" },
  due: { fontSize: 12, color: "#B91C1C" },
  line: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 2 },
});
