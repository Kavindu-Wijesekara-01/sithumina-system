/**
 * Figures and booking history for company riders, company lorries or outside
 * vehicle owners: the Mobile Admin version of the web dashboard panels.
 */
import React, { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useCollection } from "./AdminAnalytics";
import { useEntityBookings, useListBookings, useWallet, type AnalyticsBooking, type WalletRecord } from "../services/analytics-data";
import { COMMISSION_PERCENT, formatRs } from "../services/commission";
import { outstandingAmount, paymentEntries, periodRange, todayYmd, withExternalOwners, type Period } from "../services/ledger";
import {
  bookingStatusLabel,
  bookingsForEntity,
  commissionByBooking,
  companyLorries,
  companyRiders,
  dayRange,
  expectedCommission,
  lookupsFor,
  report,
  reportDay,
  scheduledDays,
  tripDistance,
  walletSummary,
  type DayRange,
  type Entity,
  type Report,
} from "../services/trip-metrics";
import { tripDirectionLabel } from "../services/trip-direction";

export type AnalyticsMode = "riders" | "lorries" | "owners";

type Row = Record<string, any> & { id: string };

interface Item {
  key: string;
  title: string;
  subtitle: string;
  entity: Entity;
  profile: Array<[string, string]>;
  owner?: Row;
}

interface Range {
  period: Period;
  from: string;
  to: string;
}

const PAGE = 25;
const LOW_BALANCE = 2000;
const km = (value: number) => `${value.toLocaleString("en-US")} km`;
const when = (ts?: number) =>
  ts ? new Date(ts).toLocaleString("en-GB", { timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short" }) : "-";

/* ------------------------------------------------------------------ Dates */

/** Typing 20261128 gives 2026-11-28. */
const asDate = (text: string) => {
  const d = text.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6)].filter(Boolean).join("-");
};

/** A complete date that exists on the calendar (not 2026-02-30). */
const validDate = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const time = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === v;
};

function DateFilter({ value, onChange }: { value: Range; onChange: (v: Range) => void }) {
  const preset = value.period === "today" || value.period === "month" ? dayRange(value.period) : null;
  const from = value.period === "custom" ? value.from : preset?.from || "";
  const to = value.period === "custom" ? value.to : preset?.to || "";
  const invalid = [from, to].some((v) => v.length === 10 && !validDate(v));
  const partial = [from, to].some((v) => v.length > 0 && v.length < 10);
  const reversed = validDate(from) && validDate(to) && from > to;

  return (
    <View style={s.gap6}>
      <View style={s.row}>
        {(
          [
            ["today", "Today"],
            ["month", "This month"],
            ["all", "All time"],
          ] as const
        ).map(([id, label]) => (
          <Chip key={id} on={value.period === id} label={label} onPress={() => onChange({ period: id, from: "", to: "" })} />
        ))}
      </View>
      <View style={s.dateRow}>
        <View style={s.flex}>
          <Text style={s.muted}>From</Text>
          <TextInput
            style={s.input}
            value={from}
            onChangeText={(text) => onChange({ period: "custom", from: asDate(text), to })}
            placeholder="YYYY-MM-DD"
            placeholderTextColor="#9CA3AF"
            keyboardType="number-pad"
            maxLength={10}
            accessibilityLabel="From date"
          />
        </View>
        <View style={s.flex}>
          <Text style={s.muted}>To</Text>
          <TextInput
            style={s.input}
            value={to}
            onChangeText={(text) => onChange({ period: "custom", from, to: asDate(text) })}
            placeholder="YYYY-MM-DD"
            placeholderTextColor="#9CA3AF"
            keyboardType="number-pad"
            maxLength={10}
            accessibilityLabel="To date"
          />
        </View>
      </View>
      {invalid ? <Text style={s.error}>That date does not exist and is being ignored.</Text> : null}
      {partial ? <Text style={s.muted}>Type the full date, for example 20261128.</Text> : null}
      {reversed ? <Text style={s.error}>The From date is after the To date, so nothing matches.</Text> : null}
    </View>
  );
}

/** Half typed or impossible dates leave that side of the range open. */
const usable = (range: Range): Range => ({
  period: range.period,
  from: validDate(range.from) ? range.from : "",
  to: validDate(range.to) ? range.to : "",
});

/* ------------------------------------------------------------ Small parts */

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[s.chip, on && s.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.muted}>{label}</Text>
      <Text style={s.statValue}>{value}</Text>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <View style={s.line}>
    <Text style={s.muted}>{label}</Text>
    <Text style={s.lineValue}>{value}</Text>
  </View>
);

function BookingCard({
  booking: b,
  mode,
  open,
  commission,
}: {
  booking: AnalyticsBooking;
  mode: AnalyticsMode;
  open: boolean;
  commission: Map<string, number>;
}) {
  const [expanded, setExpanded] = useState(false);
  const distance = tripDistance(b);
  const days = open ? scheduledDays(b) : [];
  const day = days.length > 1 ? `${days[0]} to ${days[days.length - 1]}` : reportDay(b) || "No date";
  const fare = Number(b.quotedAmount) || 0;
  const due = !open && mode !== "owners" ? outstandingAmount(b) : 0;
  const charged = commission.get(b.id) || 0;

  return (
    <TouchableOpacity style={s.booking} onPress={() => setExpanded(!expanded)} accessibilityState={{ expanded }}>
      <View style={s.line}>
        <Text style={s.bookingId}>
          {b.id}
          {b.tripRole === "return" ? " · Return load" : ""}
        </Text>
        <Text style={s.status}>{bookingStatusLabel(b)}</Text>
      </View>
      <Text style={s.route}>
        {b.pickupCity || "?"} to {b.deliveryCity || "?"}
      </Text>
      <Line label="Date" value={day} />
      <Line label="Trip type" value={tripDirectionLabel(b.tripDirection)} />
      {mode === "lorries" ? <Line label="Rider" value={b.assignedDriverName || b.assignedDriverId || "Not assigned"} /> : null}
      <Line
        label="Distance"
        value={distance.source === "none" ? "-" : `${distance.source === "estimated" ? "~" : ""}${km(distance.km)}`}
      />
      <Line label={mode === "owners" ? "Gross fare" : "Fare"} value={fare > 0 ? formatRs(fare) : "Not quoted"} />
      {mode === "owners" ? (
        <Line
          label={`${COMMISSION_PERCENT}% commission`}
          value={
            !open
              ? charged > 0
                ? formatRs(charged)
                : "Not charged"
              : expectedCommission(b) > 0
                ? `${formatRs(expectedCommission(b))} when completed`
                : "-"
          }
        />
      ) : null}
      {due > 0 ? <Text style={s.error}>{formatRs(due)} still due</Text> : null}
      {expanded ? (
        <View style={s.details}>
          <Line label="Customer" value={b.customerName || "-"} />
          <Line label="Driver" value={b.assignedDriverName || "-"} />
          <Line label="Vehicle" value={b.assignedPlate || b.selectedVehiclePlate || "-"} />
          <Line label="Started" value={when(b.rideStartedAt)} />
          <Line label="Loaded" value={when(b.loadedAt)} />
          <Line label="Dropped" value={when(b.rideEndedAt)} />
          {(mode === "owners" ? [] : paymentEntries(b)).map((p) => (
            <Line
              key={p.kind}
              label={p.kind === "full" ? "Paid" : p.kind === "advance" ? "Advance" : "Balance"}
              value={`${formatRs(p.amount)} · ${p.method === "cash" ? "Cash" : p.method === "bank" ? p.bank : "Method not recorded"}`}
            />
          ))}
        </View>
      ) : (
        <Text style={s.hint}>Tap for details</Text>
      )}
    </TouchableOpacity>
  );
}

function History({
  totals,
  mode,
  commission,
}: {
  totals: Report<AnalyticsBooking>;
  mode: AnalyticsMode;
  commission: Map<string, number>;
}) {
  const [tab, setTab] = useState<"completed" | "open">("completed");
  const [shown, setShown] = useState(PAGE);
  const rows = tab === "completed" ? totals.completed : totals.open;
  const choose = (next: "completed" | "open") => {
    setTab(next);
    setShown(PAGE);
  };
  return (
    <View style={s.gap8}>
      <View style={s.row}>
        <Chip on={tab === "completed"} label={`Completed (${totals.completed.length})`} onPress={() => choose("completed")} />
        <Chip on={tab === "open"} label={`Pending and ongoing (${totals.open.length})`} onPress={() => choose("open")} />
      </View>
      {rows.length === 0 ? (
        <Text style={s.empty}>
          {tab === "completed" ? "No completed bookings" : "No pending or ongoing bookings"} in this date range.
        </Text>
      ) : (
        rows
          .slice(0, shown)
          .map((b) => <BookingCard key={b.id} booking={b} mode={mode} open={tab === "open"} commission={commission} />)
      )}
      {rows.length > shown ? (
        <TouchableOpacity style={s.more} onPress={() => setShown(shown + PAGE)}>
          <Text style={s.chipText}>Show more ({rows.length - shown} left)</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function Wallet({ balance, entries }: { balance: number; entries: WalletRecord[] }) {
  const [history, setHistory] = useState(false);
  const w = walletSummary(entries, balance);
  const usable_ = Math.max(0, w.balance);
  const state =
    w.balance <= 0
      ? { label: "Top-up needed", color: "#B91C1C" }
      : w.balance < LOW_BALANCE
        ? { label: "Low balance", color: "#B45309" }
        : { label: "Ready for hires", color: "#047857" };

  return (
    <View style={s.card}>
      <View style={s.line}>
        <Text style={s.title}>Wallet and deposit progress</Text>
        <Text style={[s.status, { color: state.color }]}>{state.label}</Text>
      </View>
      <Text style={s.hint}>All time, not affected by the date filter</Text>
      <Line label="Opening deposit" value={formatRs(w.openingDeposit)} />
      <Line label="Top-ups" value={formatRs(w.topups)} />
      <Line label="Total paid in" value={formatRs(w.deposited)} />
      <Line label={`Used by commission (${w.hires} ${w.hires === 1 ? "hire" : "hires"})`} value={formatRs(w.used)} />
      <Line label={w.balance < 0 ? "Owes" : "Remaining usable balance"} value={formatRs(w.balance < 0 ? -w.balance : usable_)} />
      <View
        style={s.track}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: w.usedPercent }}
      >
        <View style={[s.fill, { width: `${w.usedPercent}%` }, w.balance < 0 && s.fillOwing]} />
      </View>
      <Text style={s.hint}>
        {w.usedPercent}% used, {100 - w.usedPercent}% remaining
      </Text>
      <Text style={s.hint}>
        {usable_ > 0
          ? `Covers commission on about ${formatRs(Math.floor((usable_ * 100) / COMMISSION_PERCENT))} of hires`
          : "A top-up is needed to cover further commission"}
      </Text>
      {w.unexplained !== 0 ? (
        <Text style={s.warning}>The balance differs from the recorded entries by {formatRs(w.unexplained)}.</Text>
      ) : null}
      <TouchableOpacity onPress={() => setHistory(!history)} accessibilityState={{ expanded: history }}>
        <Text style={s.link}>
          {history ? "Hide" : "Show"} wallet history ({entries.length})
        </Text>
      </TouchableOpacity>
      {history
        ? entries.map((e) => (
            <View key={e.id} style={s.entry}>
              <View style={s.line}>
                <Text style={s.entryNote}>{e.note || e.type}</Text>
                <Text style={[s.lineValue, e.amount < 0 && s.error]}>{formatRs(e.amount)}</Text>
              </View>
              <Text style={s.hint}>
                {when(e.createdAt)}
                {typeof e.balanceAfter === "number" ? ` · balance ${formatRs(e.balanceAfter)}` : ""}
              </Text>
            </View>
          ))
        : null}
    </View>
  );
}

/* ----------------------------------------------------------------- Detail */

function Detail({
  item,
  mode,
  range,
  days,
  live,
  owners,
}: {
  item: Item;
  mode: AnalyticsMode;
  range: Range;
  days: DayRange;
  live: AnalyticsBooking[];
  owners: Row[];
}) {
  const history = useEntityBookings(lookupsFor(item.entity));
  const wallet = useWallet(item.owner?.id || "");
  // The same booking may arrive from both reads; it is counted once
  const merged = new Map(history.rows.map((b) => [b.id, b]));
  for (const b of live) merged.set(b.id, b);
  const all = withExternalOwners(Array.from(merged.values()), owners);
  const totals = report(bookingsForEntity(item.entity, all), days);
  const commission = commissionByBooking(wallet.entries);
  const commissionInRange = totals.completed.reduce((sum, b) => sum + Math.max(0, commission.get(b.id) || 0), 0);
  const distanceHint =
    [
      totals.estimatedTrips ? `${totals.estimatedTrips} estimated from the route` : "",
      totals.unknownDistanceTrips ? `${totals.unknownDistanceTrips} without a distance` : "",
    ]
      .filter(Boolean)
      .join(", ") || "From completed trips";
  const trips = totals.returnTrips ? `${totals.returnTrips} return` : undefined;
  const loading = history.loading || wallet.loading;

  return (
    <View style={s.gap12}>
      <View style={s.card}>
        <Text style={s.title}>{item.title}</Text>
        {item.profile
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <Line key={label} label={label} value={value} />
          ))}
      </View>

      {history.error || wallet.error ? (
        <Text style={s.error}>Some records could not be loaded, so these figures are incomplete.</Text>
      ) : null}

      {loading ? (
        <Text style={s.empty}>Loading records...</Text>
      ) : (
        <>
          <View style={s.grid}>
            {mode === "owners" ? (
              <>
                <Stat label="Total hire earnings" value={formatRs(totals.fare)} hint="Gross fares, collected by the owner" />
                <Stat label="Total distance" value={km(totals.km)} hint={distanceHint} />
                <Stat label="Completed hires" value={String(totals.completed.length)} hint={trips} />
                <Stat label="Pending / upcoming" value={String(totals.open.length)} />
                <Stat label="Commission deducted (20%)" value={formatRs(commissionInRange)} hint="On the completed hires shown" />
                <Stat label="Current wallet balance" value={formatRs(item.owner?.balance || 0)} hint="As of now" />
              </>
            ) : (
              <>
                <Stat
                  label={mode === "riders" ? "Total revenue generated" : "Total lorry revenue"}
                  value={formatRs(totals.fare)}
                  hint={
                    totals.due > 0
                      ? `${formatRs(totals.paid)} paid, ${formatRs(totals.due)} still due`
                      : "Fares of completed trips"
                  }
                />
                <Stat
                  label={mode === "riders" ? "Total distance" : "Total distance driven"}
                  value={km(totals.km)}
                  hint={distanceHint}
                />
                <Stat label="Completed trips" value={String(totals.completed.length)} hint={trips} />
                <Stat label="Pending / upcoming trips" value={String(totals.open.length)} />
              </>
            )}
          </View>
          {item.owner ? <Wallet balance={item.owner.balance || 0} entries={wallet.entries} /> : null}
          <History
            key={`${item.key}-${range.period}-${range.from}-${range.to}`}
            totals={totals}
            mode={mode}
            commission={commission}
          />
        </>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------- List */

export function EntityAnalytics({ mode }: { mode: AnalyticsMode }) {
  const drivers = useCollection("drivers");
  const vehicles = useCollection("lorries_registry");
  const owners = useCollection("outside_employees");
  const [range, setRange] = useState<Range>({ period: "all", from: "", to: "" });
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");

  const chosen = usable(range);
  const [from, to] = periodRange(chosen.period, chosen.from, chosen.to);
  const days = dayRange(chosen.period, chosen.from, chosen.to);
  const list = useListBookings(from, to);
  const all = withExternalOwners(list.rows, owners.rows);
  const ownerRows = owners.rows as Array<Row & { plateNumber?: string }>;

  let items: Item[];
  if (mode === "riders") {
    items = companyRiders(drivers.rows, ownerRows).map((d: Row) => {
      const id = String(d.driverId || d.id);
      return {
        key: id,
        title: `${d.name || "Unnamed"} (${id})`,
        subtitle: [d.plate, d.phone].filter(Boolean).join(" · "),
        entity: { kind: "rider", id, phone: d.phone, name: d.name },
        profile: [
          ["Rider ID", id],
          ["Phone", d.phone || ""],
          ["NIC", d.nic || ""],
          ["Assigned lorry", d.plate || "Unassigned"],
          ["Route", d.route || ""],
          ["Status", d.active === false ? "Inactive" : "Active"],
        ],
      };
    });
  } else if (mode === "lorries") {
    items = companyLorries(vehicles.rows, ownerRows).map((v: Row) => {
      const plate = String(v.plate);
      return {
        key: plate.toUpperCase(),
        title: plate,
        subtitle: [v.vehicleType, v.driverName].filter(Boolean).join(" · "),
        entity: { kind: "lorry", plate },
        profile: [
          ["Vehicle type", v.vehicleType || ""],
          ["Dimensions", v.capacity || ""],
          ["Max payload", v.maxWeight || ""],
          ["Base", v.baseCity || v.startLocation || ""],
          ["Assigned rider", v.driverName || "Unassigned"],
        ],
      };
    });
  } else {
    items = owners.rows.map((o) => ({
      key: o.id,
      title: `${o.name || "Unnamed"} (${o.id})`,
      subtitle: [o.plateNumber, o.phone].filter(Boolean).join(" · "),
      entity: { kind: "owner", id: o.id, plate: o.plateNumber || "" },
      owner: o,
      profile: [
        ["Owner ID", o.id],
        ["Phone", o.phone || ""],
        ["NIC", o.idNumber || ""],
        ["Vehicle", [o.plateNumber, o.vehicleType].filter(Boolean).join(" · ")],
        ["Base", o.baseCity || ""],
        ["Availability", o.isAvailable === false ? "Unavailable" : "Available"],
      ],
    }));
  }

  const active = items.find((i) => i.key === selected);
  const rows = items
    .filter((i) => `${i.title} ${i.subtitle}`.toLowerCase().includes(search.trim().toLowerCase()))
    .map((i) => ({ ...i, totals: report(bookingsForEntity(i.entity, all), days) }))
    .sort((a, b) => b.totals.fare - a.totals.fare || a.title.localeCompare(b.title));
  const source = mode === "riders" ? drivers : mode === "lorries" ? vehicles : owners;
  const noun = mode === "riders" ? "riders" : mode === "lorries" ? "company lorries" : "outside employees";

  return (
    <View style={s.gap12}>
      <DateFilter value={range} onChange={setRange} />
      {list.error ? <Text style={s.error}>Totals could not be fully loaded. Check your connection.</Text> : null}

      {active ? (
        <>
          <TouchableOpacity onPress={() => setSelected("")} accessibilityRole="button">
            <Text style={s.link}>Back to all {noun}</Text>
          </TouchableOpacity>
          <Detail
            key={active.key}
            item={active}
            mode={mode}
            range={chosen}
            days={days}
            live={list.rows}
            owners={owners.rows}
          />
        </>
      ) : source.error ? (
        <Text style={s.error}>The {noun} could not be loaded.</Text>
      ) : source.loading || list.loading ? (
        <Text style={s.empty}>Loading figures...</Text>
      ) : (
        <>
          <TextInput
            style={s.input}
            value={search}
            onChangeText={setSearch}
            placeholder={`Search ${noun}`}
            placeholderTextColor="#9CA3AF"
          />
          {rows.length === 0 ? <Text style={s.empty}>Nothing to show.</Text> : null}
          {rows.map((r) => (
            <TouchableOpacity key={r.key} style={s.card} onPress={() => setSelected(r.key)} accessibilityRole="button">
              <Text style={s.title}>{r.title}</Text>
              <Text style={s.muted}>{r.subtitle}</Text>
              <Text style={s.lineValueLeft}>
                {r.totals.completed.length} completed · {formatRs(r.totals.fare)}
                {r.owner ? ` · wallet ${formatRs(r.owner.balance || 0)}` : ""}
              </Text>
            </TouchableOpacity>
          ))}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gap6: { gap: 6 },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  dateRow: { flexDirection: "row", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: "#FFFFFF" },
  chipOn: { backgroundColor: "#111827", borderColor: "#111827" },
  chipText: { fontSize: 13, color: "#374151" },
  chipTextOn: { color: "#FFFFFF" },
  input: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 8, padding: 10, backgroundColor: "#FFFFFF", fontSize: 13, color: "#111827" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexGrow: 1, flexBasis: "46%", backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", padding: 12 },
  statValue: { fontSize: 18, fontWeight: "700", color: "#111827", marginTop: 4 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, gap: 4 },
  booking: { backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, gap: 2 },
  bookingId: { fontSize: 12, fontWeight: "700", color: "#4B5563", flexShrink: 1 },
  status: { fontSize: 12, fontWeight: "700", color: "#111827" },
  route: { fontSize: 15, fontWeight: "700", color: "#111827", marginBottom: 2 },
  title: { fontSize: 14, fontWeight: "700", color: "#111827", flexShrink: 1 },
  muted: { fontSize: 12, color: "#6B7280" },
  hint: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  error: { fontSize: 12, color: "#B91C1C" },
  warning: { fontSize: 12, color: "#B45309" },
  empty: { fontSize: 13, color: "#6B7280", textAlign: "center", paddingVertical: 16 },
  link: { fontSize: 13, fontWeight: "700", color: "#1D4ED8", paddingVertical: 4 },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12, paddingVertical: 1 },
  lineValue: { fontSize: 13, fontWeight: "600", color: "#111827", flexShrink: 1, textAlign: "right" },
  lineValueLeft: { fontSize: 13, fontWeight: "600", color: "#111827" },
  details: { borderTopWidth: 1, borderTopColor: "#E5E7EB", marginTop: 6, paddingTop: 6 },
  more: { alignSelf: "center", borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: "#FFFFFF" },
  track: { height: 10, borderRadius: 5, backgroundColor: "#D1FAE5", overflow: "hidden", marginTop: 6 },
  fill: { height: "100%", backgroundColor: "#111827" },
  fillOwing: { backgroundColor: "#DC2626" },
  entry: { borderTopWidth: 1, borderTopColor: "#F3F4F6", paddingTop: 6 },
  entryNote: { fontSize: 13, color: "#1F2937", flexShrink: 1 },
});
