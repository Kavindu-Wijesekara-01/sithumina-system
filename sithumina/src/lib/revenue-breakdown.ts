/**
 * Where company revenue came from: by customer, lorry and rider, by source and
 * over time. Built from the same payment lines as the Finance totals, so every
 * breakdown adds up to them exactly. Pure code, no Firebase.
 */
import { hireRow, type HireRow, type ReportBooking, type ReportDriver } from "./booking-report";
import { isOnlineBooking } from "./online-bookings";
import { hireSearchDoc, searchItems, type SearchDoc } from "./booking-search";
import {
  dayStart, isExternalBooking, isTripFinished, revenueLines, todayYmd, tripFinishedAt, type LedgerContext, type RevenueLine,
} from "./ledger";

const round = (n: number) => Math.round(n * 100) / 100;
const digits = (v: string) => v.replace(/\D/g, "").slice(-9);

export type EntityKind = "customer" | "lorry" | "rider";
export interface Party {
  key: string;
  label: string;
  detail: string;
}

export interface Payment extends RevenueLine {
  source: string;
  /** Paid for a booking made on the website. */
  online: boolean;
  description: string;
  hire?: HireRow;
  /** Nobody for owner deposits and top-ups, which are not trip income. */
  parties: Record<EntityKind, Party> | null;
}

const NOBODY: Record<EntityKind, Party> = {
  customer: { key: "", label: "No customer recorded", detail: "" },
  lorry: { key: "", label: "No lorry recorded", detail: "" },
  rider: { key: "", label: "No rider recorded", detail: "" },
};

/** The customer, lorry and rider of a hire. */
export function partiesOf(h: HireRow): Record<EntityKind, Party> {
  const phone = digits(h.customerPhone);
  const name = h.customerName.trim();
  return {
    customer: phone || name ? { key: phone || `name:${name.toLowerCase()}`, label: name || h.customerPhone, detail: h.customerPhone } : NOBODY.customer,
    lorry: h.plateKey ? { key: h.plateKey, label: h.plate, detail: "" } : NOBODY.lorry,
    rider: h.personKey ? { key: h.personKey, label: h.personName, detail: h.personKey.includes(":") ? "" : h.personKey } : NOBODY.rider,
  };
}

export interface RevenueData {
  /** Money moved in the period, newest first. */
  payments: Payment[];
  /** Company trips finished in the period. */
  trips: HireRow[];
}

export function revenueData(
  bookings: ReportBooking[],
  from: number,
  to: number,
  ledger: LedgerContext,
  drivers: ReportDriver[] = []
): RevenueData {
  const inside = (at: number) => at >= from && at < to;
  const context = { drivers };
  const byId = new Map(bookings.map((b) => [b.id, b]));
  const reversed = new Map((ledger.reversals || []).map((r) => [r.bookingId, r]));

  const payments = revenueLines(bookings, ledger).filter((l) => inside(l.at)).map((line): Payment => {
    if (line.kind === "deposit" || line.kind === "topup") {
      const deposit = line.kind === "deposit";
      return {
        ...line,
        online: false,
        source: deposit ? "Owner deposits" : "Wallet top-ups",
        description: `Owner ${line.employeeId} ${deposit ? "registration deposit" : "wallet top-up"}`,
        parties: null,
      };
    }
    const booking = line.bookingId ? byId.get(line.bookingId) : undefined;
    const hire = booking && hireRow(booking, context);
    const gone = line.bookingId ? reversed.get(line.bookingId) : undefined;
    const parties = hire
      ? partiesOf(hire)
      : {
        customer: { key: "removed", label: "Removed bookings", detail: "" },
        lorry: gone?.plate ? { key: gone.plate.toUpperCase().replace(/[^A-Z0-9]/g, ""), label: gone.plate.toUpperCase(), detail: "" } : NOBODY.lorry,
        rider: gone?.driverId
          ? { key: gone.driverId, label: drivers.find((d) => d.id === gone.driverId)?.name || gone.driverId, detail: gone.driverId }
          : NOBODY.rider,
      };
    const who = hire?.customerName || (hire ? "Customer" : "Removed booking");
    const online = isOnlineBooking(booking || { id: line.bookingId });
    return { ...line, online, source: online ? "Online bookings" : "Office bookings", description: line.kind === "refund" ? `Refund: ${who}` : who, hire, parties };
  });

  const trips = bookings
    .filter((b) => isTripFinished(b) && !isExternalBooking(b) && inside(tripFinishedAt(b)))
    .map((b) => hireRow(b, context));
  return { payments, trips };
}

const METHOD = { cash: "cash", bank: "bank transfer", unrecorded: "not recorded" } as const;
const KIND = { advance: "advance", balance: "balance", full: "full payment", deposit: "deposit", topup: "top-up topup", refund: "refund" } as const;

function paymentSearchDoc(p: Payment): SearchDoc {
  const hire = p.hire && hireSearchDoc(p.hire);
  const parties = p.parties ? Object.values(p.parties).flatMap((x) => [x.label, x.detail]) : [];
  return {
    text: [
      ...(hire?.text || []),
      ...[p.bookingId, p.employeeId, p.description, p.bank, METHOD[p.method], KIND[p.kind], p.source, ...parties].map((v) => String(v || "").toLowerCase()),
    ].filter(Boolean),
    days: [todayYmd(p.at)],
    km: hire?.km || [],
    money: [Math.abs(p.amount), ...(hire?.money || [])],
    payment: hire?.payment || "paid",
  };
}

/** The payments that match, and the trips that match or were paid by them. */
export function searchRevenue(data: RevenueData, search: string): RevenueData {
  if (!search.trim()) return data;
  const payments = searchItems(data.payments, search, paymentSearchDoc);
  const paidFor = new Set(payments.map((p) => p.bookingId).filter(Boolean));
  const found = new Set(searchItems(data.trips, search, hireSearchDoc).map((t) => t.id));
  return { payments, trips: data.trips.filter((t) => found.has(t.id) || paidFor.has(t.id)) };
}

export interface EntityLine extends Party {
  revenue: number;
  /** Percent of all trip revenue shown. */
  share: number;
  trips: number;
  km: number;
  fare: number;
  extra: number;
  due: number;
  /** Fare per trip. */
  average: number;
}

/** Revenue and trips per customer, lorry or rider, highest revenue first. */
export function compareBy(data: RevenueData, kind: EntityKind): EntityLine[] {
  const lines = new Map<string, EntityLine>();
  const lineOf = (party: Party) => {
    let line = lines.get(party.key);
    if (!line) {
      line = { ...party, revenue: 0, share: 0, trips: 0, km: 0, fare: 0, extra: 0, due: 0, average: 0 };
      lines.set(party.key, line);
    }
    return line;
  };
  for (const p of data.payments) if (p.parties) lineOf(p.parties[kind]).revenue += p.amount;
  for (const t of data.trips) {
    const line = lineOf(partiesOf(t)[kind]);
    line.trips += 1;
    line.km += t.distance.km;
    line.fare += t.fare;
    line.extra += t.extraKmCharge + t.extraHourCharge;
    line.due += t.due;
  }
  const list = Array.from(lines.values());
  const total = list.reduce((sum, l) => sum + Math.max(0, l.revenue), 0);
  return list
    .map((l) => ({
      ...l,
      revenue: round(l.revenue),
      share: total ? Math.round((Math.max(0, l.revenue) / total) * 1000) / 10 : 0,
      km: Math.round(l.km * 10) / 10,
      fare: round(l.fare),
      extra: round(l.extra),
      due: round(l.due),
      average: l.trips ? round(l.fare / l.trips) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue || b.fare - a.fare || a.label.localeCompare(b.label));
}

/** Only the payments and trips of one customer, lorry or rider. */
export function entityRevenue(data: RevenueData, kind: EntityKind, key: string): RevenueData {
  return {
    payments: data.payments.filter((p) => p.parties?.[kind].key === key),
    trips: data.trips.filter((t) => partiesOf(t)[kind].key === key),
  };
}

/** Net revenue per label, highest first. */
export function revenueBy(payments: Payment[], label: (p: Payment) => string): Array<{ label: string; value: number }> {
  const sums = new Map<string, number>();
  for (const p of payments) sums.set(label(p), (sums.get(label(p)) || 0) + p.amount);
  return Array.from(sums, ([name, value]) => ({ label: name, value: round(value) })).sort((a, b) => b.value - a.value);
}

/** The largest few, with everything else as one "Other" part. */
export function topWithOther(items: Array<{ label: string; value: number }>, count = 5) {
  const positive = items.filter((i) => i.value > 0);
  if (positive.length <= count + 1) return positive;
  const rest = positive.slice(count);
  return [...positive.slice(0, count), { label: `Other (${rest.length})`, value: round(rest.reduce((s, i) => s + i.value, 0)), other: true }];
}

export interface TimeBucket {
  key: string;
  label: string;
  value: number;
}

const DAY = 86400000;
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Net revenue per day, or per month when the days are more than 31. Empty days are kept. */
export function revenueOverTime(payments: Payment[], from: number, to: number, now = Date.now()): { by: "day" | "month"; buckets: TimeBucket[] } {
  const times = payments.map((p) => p.at).filter((t) => t > 0);
  if (!times.length) return { by: "day", buckets: [] };
  const latest = times.reduce((a, b) => Math.max(a, b));
  const earliest = times.reduce((a, b) => Math.min(a, b));
  const first = todayYmd(from > 0 ? from : earliest);
  const last = todayYmd(Math.max(latest, Math.min(to - 1, now)));
  const byDay = (dayStart(last) - dayStart(first)) / DAY < 31;
  const buckets = new Map<string, TimeBucket>();
  if (byDay) {
    for (let t = dayStart(first); t <= dayStart(last); t += DAY) {
      const key = todayYmd(t);
      buckets.set(key, { key, label: `${Number(key.slice(8))} ${MONTH_NAMES[Number(key.slice(5, 7)) - 1]}`, value: 0 });
    }
  } else {
    for (let y = Number(first.slice(0, 4)), m = Number(first.slice(5, 7)); ; m === 12 ? ((y += 1), (m = 1)) : (m += 1)) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      if (key > last.slice(0, 7)) break;
      buckets.set(key, { key, label: `${MONTH_NAMES[m - 1]} ${y}`, value: 0 });
    }
  }
  let undated = 0;
  for (const p of payments) {
    const bucket = buckets.get(todayYmd(p.at).slice(0, byDay ? 10 : 7));
    if (bucket) bucket.value = round(bucket.value + p.amount);
    else undated = round(undated + p.amount);
  }
  // Old payments saved without a date still count, so the chart adds up to the total
  if (undated) buckets.set("", { key: "", label: "No date", value: undated });
  return { by: byDay ? "day" : "month", buckets: Array.from(buckets.values()) };
}

export interface ChannelLine {
  label: "Online" | "Office";
  hires: number;
  income: number;
  /** Percent of all booking income shown. */
  share: number;
  fares: number;
  due: number;
  average: number;
}

/** Income and hires of website bookings beside those the office entered. */
export function compareChannels(data: RevenueData): ChannelLine[] {
  const paid = data.payments.filter((p) => p.parties);
  const total = paid.reduce((s, p) => s + p.amount, 0);
  return (["Online", "Office"] as const).map((label) => {
    const online = label === "Online";
    const income = round(paid.reduce((s, p) => (p.online === online ? s + p.amount : s), 0));
    const trips = data.trips.filter((t) => t.online === online);
    const fares = round(trips.reduce((s, t) => s + t.fare, 0));
    return {
      label, income, fares,
      hires: trips.length,
      share: total > 0 ? Math.round((income / total) * 1000) / 10 : 0,
      due: round(trips.reduce((s, t) => s + t.due, 0)),
      average: trips.length ? round(fares / trips.length) : 0,
    };
  });
}
