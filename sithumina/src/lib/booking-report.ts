/**
 * Figures for the All Bookings "Reports" tab: every finished hire, whether it is
 * still waiting for payment or fully paid. Cancelled bookings are never counted.
 *
 *  - A hire is dated by the Sri Lanka calendar day it ended (its scheduled day
 *    when no end time was recorded), so the browser's timezone never matters.
 *  - Paid and pending amounts come from the payment ledger, so they agree with
 *    the Revenue figures: pending = fare - paid, never below zero.
 *  - External owners collect their own fares. Those are never company money, so
 *    for every set of hires: fare = paid + pending + collected by owners.
 *
 * Pure code, no Firebase.
 */
import { isOnlineBooking } from "./online-bookings";
import {
  isExternalBooking,
  outstandingAmount,
  paymentEntries,
  todayYmd,
  tripFinishedAt,
} from "./ledger";
import { baseFare, rideUsage } from "./stop-ride";
import { bookingsForEntity, tripDistance, type DayRange, type Distance, type MetricBooking } from "./trip-metrics";
import { tripDirectionLabel, tripDirectionOf, type TripDirection } from "./trip-direction";

export interface ReportBooking extends MetricBooking {
  customerName?: string;
  customerPhone?: string;
  tripDirection?: string;
  startTime?: string;
  endTime?: string;
  estimatedHours?: number;
  extraHours?: number;
  extraKmRate?: number;
  extraHourRate?: number;
  extraKmCharge?: number;
  extraHourCharge?: number;
  extraChargeAmount?: number;
  source?: string;
}

export interface ReportDriver {
  id: string;
  name?: string;
  phone?: string;
}

export interface ReportOwner {
  id: string;
  name?: string;
  plateNumber?: string;
}

/** A booking as read from Firestore, with the older field names filled in. */
export function normaliseBooking(docId: string, data: Record<string, unknown>): ReportBooking {
  const text = (...values: unknown[]) => String(values.find((v) => typeof v === "string" && v.trim()) || "").trim();
  const createdAt = Number(data.createdAt) || 0;
  const dates = Array.isArray(data.dates) ? (data.dates as string[]) : [];
  return {
    ...(data as object),
    id: String(data.id || data.trackingId || docId),
    customerName: text(data.customerName, data.name),
    customerPhone: text(data.customerPhone, data.phone),
    pickupCity: text(data.pickupCity, data.pickup),
    deliveryCity: text(data.deliveryCity, data.destination),
    assignedPlate: text(data.assignedPlate, data.selectedVehiclePlate),
    date: text(data.date, dates[0]) || (createdAt ? todayYmd(createdAt) : ""),
    createdAt,
  };
}

/** One booking per ID. Later sources win, so pass the freshest list last. */
export function mergeBookings<T extends { id: string }>(...sources: T[][]): T[] {
  const byId = new Map<string, T>();
  for (const source of sources) for (const b of source) byId.set(b.id, b);
  return Array.from(byId.values());
}

/** The same rule that puts a booking under Pending Payment or Completed Bookings. */
export function isHireFinished(b: ReportBooking): boolean {
  if (b.status === "cancelled") return false;
  return b.status === "delivered" || b.status === "completed" || Boolean(b.rideEndedAt);
}

export function hireDay(b: ReportBooking): string {
  const at = tripFinishedAt(b);
  return at ? todayYmd(at) : "";
}

export type HireStatus = "paid" | "part_paid" | "unpaid" | "not_quoted" | "owner_collected";

export const HIRE_STATUS_LABEL: Record<HireStatus, string> = {
  paid: "Paid",
  part_paid: "Part paid",
  unpaid: "Unpaid",
  not_quoted: "Not quoted",
  owner_collected: "Owner collected",
};

export interface HireRow {
  id: string;
  /** Booked on the website. */
  online: boolean;
  day: string;
  endedAt: number;
  customerName: string;
  customerPhone: string;
  pickup: string;
  delivery: string;
  tripDirection: TripDirection;
  distance: Distance;
  /** The company rider, or the outside owner of an external hire. */
  personKey: string;
  personName: string;
  plate: string;
  plateKey: string;
  external: boolean;
  isReturn: boolean;
  /** Booked, extra and total km and hours. `distance` is the total. */
  usage: ReturnType<typeof rideUsage>;
  extraKmRate: number;
  extraHourRate: number;
  /** The price agreed at booking: fare = basePrice + extraKmCharge + extraHourCharge. */
  basePrice: number;
  extraKmCharge: number;
  extraHourCharge: number;
  /** The total price, with extra charges. */
  fare: number;
  paid: number;
  due: number;
  ownerCollected: number;
  /** Net commission charged to the owner's wallet for this hire. */
  commission: number;
  status: HireStatus;
  /** A company hire that still needs money or a fare. */
  pending: boolean;
}

const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};
const round = (n: number) => Math.round(n * 100) / 100;
const vehicleKey = (v: unknown) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const phoneKey = (v: unknown) => String(v || "").replace(/\D/g, "").slice(-9);
const nameKey = (v: unknown) => String(v || "").trim().toLowerCase();
const realName = (v: unknown) => {
  const name = String(v || "").trim();
  return name && name !== "Driver" && name !== "Unassigned" ? name : "";
};

/** Older records may name a rider without an ID; find the registered rider for them. */
function riderOf(b: ReportBooking, drivers: ReportDriver[]): { key: string; name: string } {
  const id = String(b.assignedDriverId || "").trim();
  const name = realName(b.assignedDriverName);
  const phone = phoneKey(b.assignedDriverPhone);
  const known = id
    ? drivers.find((d) => d.id === id)
    : phone
      ? drivers.find((d) => phoneKey(d.phone) === phone)
      : name
        ? drivers.find((d) => nameKey(d.name) === nameKey(name))
        : undefined;
  const key = id || known?.id || (name ? `name:${nameKey(name)}` : phone ? `phone:${phone}` : "");
  return { key, name: realName(known?.name) || name || id };
}

export function hireRow(
  b: ReportBooking,
  context: { drivers?: ReportDriver[]; owners?: ReportOwner[]; commission?: Map<string, number> } = {}
): HireRow {
  const external = isExternalBooking(b);
  // Stored amounts may be text on old records
  const clean = {
    ...b,
    quotedAmount: money(b.quotedAmount),
    advanceAmount: money(b.advanceAmount),
    pendingAmount: money(b.pendingAmount),
  };
  const fare = clean.quotedAmount;
  const paid = external ? 0 : round(paymentEntries(clean).reduce((sum, e) => sum + e.amount, 0));
  const due = external ? 0 : round(outstandingAmount(clean));
  const status: HireStatus =
    fare <= 0 ? "not_quoted" : external ? "owner_collected" : due <= 0 ? "paid" : paid > 0 ? "part_paid" : "unpaid";
  const owner = external ? context.owners?.find((o) => o.id === b.externalOwnerId) : undefined;
  const person = external
    ? { key: String(b.externalOwnerId), name: owner?.name || realName(b.assignedDriverName) || String(b.externalOwnerId) }
    : riderOf(b, context.drivers || []);
  const plate = String(b.assignedPlate || b.selectedVehiclePlate || "").trim().toUpperCase();

  return {
    id: b.id,
    online: isOnlineBooking(b),
    day: hireDay(b),
    endedAt: Number(b.rideEndedAt) || 0,
    customerName: b.customerName || "",
    customerPhone: b.customerPhone || "",
    pickup: b.pickupCity || "",
    delivery: b.deliveryCity || "",
    tripDirection: tripDirectionOf(b.tripDirection),
    distance: tripDistance(b),
    personKey: person.key,
    personName: person.name,
    plate,
    plateKey: vehicleKey(plate),
    external,
    isReturn: b.tripRole === "return",
    usage: rideUsage(b),
    extraKmRate: money(b.extraKmRate),
    extraHourRate: money(b.extraHourRate),
    basePrice: baseFare(clean),
    extraKmCharge: money(b.extraKmCharge),
    extraHourCharge: money(b.extraHourCharge),
    fare,
    paid,
    due,
    ownerCollected: external ? fare : 0,
    commission: external ? round(Math.max(0, context.commission?.get(b.id) || 0)) : 0,
    status,
    pending: !external && (due > 0 || fare <= 0),
  };
}

export type ReportMode = "all" | "rider" | "lorry" | "owner";

export interface ReportFilter {
  mode: ReportMode;
  /** Rider ID, plate or owner ID. Empty means every one of that kind. */
  selected: string;
}

export const emptyRange = (r: DayRange) => Boolean(r.from && r.to && r.from > r.to);

/** The finished hires of the chosen days and rider, lorry or owner, newest first. */
export function reportRows(
  bookings: ReportBooking[],
  range: DayRange,
  filter: ReportFilter,
  context: { drivers?: ReportDriver[]; owners?: ReportOwner[]; commission?: Map<string, number> } = {}
): HireRow[] {
  if (emptyRange(range)) return [];
  const finished = mergeBookings(bookings).filter((b) => {
    if (!isHireFinished(b)) return false;
    if (!range.from && !range.to) return true;
    const day = hireDay(b);
    return Boolean(day) && (!range.from || day >= range.from) && (!range.to || day <= range.to);
  });

  const { mode, selected } = filter;
  let chosen = finished;
  if (mode !== "all" && selected) {
    if (mode === "rider") {
      const rider = context.drivers?.find((d) => d.id === selected);
      // Riders known only by name on old records are selected by the same key as their rows
      chosen = selected.includes(":")
        ? finished.filter((b) => !isExternalBooking(b) && riderOf(b, context.drivers || []).key === selected)
        : bookingsForEntity({ kind: "rider", id: selected, phone: rider?.phone, name: rider?.name }, finished);
    } else if (mode === "lorry") {
      chosen = bookingsForEntity({ kind: "lorry", plate: selected }, finished);
    } else {
      const owner = context.owners?.find((o) => o.id === selected);
      chosen = bookingsForEntity({ kind: "owner", id: selected, plate: owner?.plateNumber || "" }, finished);
    }
  }

  const rows = chosen.map((b) => hireRow(b, context));
  const wanted = rows.filter((r) =>
    mode === "owner" ? r.external : mode === "rider" ? !r.external && r.personKey : mode === "lorry" ? !r.external && r.plateKey : true
  );
  return wanted.sort(
    (a, b) => b.day.localeCompare(a.day) || b.endedAt - a.endedAt || b.id.localeCompare(a.id, undefined, { numeric: true })
  );
}

export interface ReportTotals {
  hires: number;
  /** Fully paid company hires and external hires. */
  completed: number;
  pending: number;
  notQuoted: number;
  km: number;
  estimatedKm: number;
  unknownKm: number;
  extraKm: number;
  extraHours: number;
  basePrice: number;
  extraKmCharge: number;
  extraHourCharge: number;
  fare: number;
  paid: number;
  due: number;
  ownerCollected: number;
  ownerHires: number;
  commission: number;
  /** External hires with a fare but no commission on the wallet. */
  uncharged: number;
}

export function reportTotals(rows: HireRow[]): ReportTotals {
  const t: ReportTotals = {
    hires: rows.length, completed: 0, pending: 0, notQuoted: 0, km: 0, estimatedKm: 0, unknownKm: 0,
    extraKm: 0, extraHours: 0, basePrice: 0, extraKmCharge: 0, extraHourCharge: 0,
    fare: 0, paid: 0, due: 0, ownerCollected: 0, ownerHires: 0, commission: 0, uncharged: 0,
  };
  for (const r of rows) {
    if (r.pending) t.pending += 1;
    else t.completed += 1;
    if (r.status === "not_quoted") t.notQuoted += 1;
    t.km += r.distance.km;
    if (r.distance.source === "estimated") t.estimatedKm += 1;
    if (r.distance.source === "none") t.unknownKm += 1;
    t.extraKm += r.usage.extraKm;
    t.extraHours += r.usage.extraHours;
    t.basePrice += r.basePrice;
    t.extraKmCharge += r.extraKmCharge;
    t.extraHourCharge += r.extraHourCharge;
    t.fare += r.fare;
    t.paid += r.paid;
    t.due += r.due;
    t.ownerCollected += r.ownerCollected;
    if (r.external) {
      t.ownerHires += 1;
      t.commission += r.commission;
      if (r.fare > 0 && r.commission <= 0) t.uncharged += 1;
    }
  }
  t.km = Math.round(t.km * 10) / 10;
  for (const key of ["extraKm", "extraHours", "basePrice", "extraKmCharge", "extraHourCharge", "fare", "paid", "due", "ownerCollected", "commission"] as const) t[key] = round(t[key]);
  return t;
}

export interface BreakdownLine extends ReportTotals {
  key: string;
  label: string;
  /** Lorries a rider drove, or riders who drove a lorry. */
  others: string[];
}

/** Totals per rider (or owner) or per lorry. Every row lands in exactly one line. */
export function breakdown(rows: HireRow[], by: "person" | "lorry"): BreakdownLine[] {
  const groups = new Map<string, HireRow[]>();
  for (const r of rows) {
    const key = by === "person" ? r.personKey : r.plateKey;
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }
  return Array.from(groups, ([key, list]) => {
    const first = list[0];
    const label =
      by === "person"
        ? key
          ? `${first.personName}${key.includes(":") || first.personName === key ? "" : ` (${key})`}`
          : "No rider recorded"
        : first.plate || "No lorry recorded";
    const others = Array.from(new Set(list.map((r) => (by === "person" ? r.plate : r.personName)).filter(Boolean))).sort();
    return { key, label, others, ...reportTotals(list) };
  }).sort((a, b) => b.fare - a.fare || a.label.localeCompare(b.label));
}

/** Excel runs cells starting with these as formulas; phone numbers also lose their leading zero. */
function csvCell(value: string | number): string {
  let text = String(value ?? "");
  if (typeof value === "string") {
    if (/^(\+\d[\d ]*|0\d[\d ]*)$/.test(text)) return `"=""${text}"""`;
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

const timeInSriLanka = (ts: number) =>
  ts ? new Date(ts).toLocaleTimeString("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit" }) : "";

/** One line per hire, then a TOTAL line under a blank row. */
export function reportCsv(rows: HireRow[]): string {
  const headings = [
    "Booking ID", "Date", "Ended (Sri Lanka time)", "Customer Name", "Customer Phone", "Pickup", "Destination",
    "Trip Type", "Booked KM", "Extra KM", "Total KM", "Distance Basis", "Booked Hours", "Extra Hours", "Total Hours", "Rider / Outside Owner", "Rider / Owner ID", "Vehicle Plate", "Hire Type",
    "Booking Price (Rs)", "Extra KM Charge (Rs)", "Extra Hour Charge (Rs)", "Total Price (Rs)", "Paid (Rs)", "Pending (Rs)", "Collected by Owner (Rs)", "20% Commission Charged (Rs)", "Status",
  ];
  const basis = { recorded: "Recorded", estimated: "Estimated from route", none: "Not available" } as const;
  const lines: Array<Array<string | number>> = rows.map((r) => [
    r.id,
    r.day,
    timeInSriLanka(r.endedAt),
    r.customerName,
    r.customerPhone,
    r.pickup,
    r.delivery,
    tripDirectionLabel(r.tripDirection),
    r.usage.bookedKm || "",
    r.usage.extraKm || "",
    r.distance.source === "none" ? "" : r.distance.km,
    basis[r.distance.source],
    r.usage.bookedHours || "",
    r.usage.extraHours || "",
    r.usage.totalHours || "",
    r.personName,
    r.personKey.includes(":") ? "" : r.personKey,
    r.plate,
    `${r.external ? "Outside owner" : "Company"}${r.isReturn ? " (return load)" : ""}`,
    r.basePrice,
    r.extraKmCharge || "",
    r.extraHourCharge || "",
    r.fare,
    r.paid,
    r.due,
    r.ownerCollected,
    r.commission,
    HIRE_STATUS_LABEL[r.status],
  ]);
  const t = reportTotals(rows);
  const total = [
    "TOTAL", "", "", `${t.hires} hires`, "", "", "", "", "", t.extraKm, t.km, "", "", t.extraHours, "", "", "", "", "",
    t.basePrice, t.extraKmCharge, t.extraHourCharge, t.fare, t.paid, t.due, t.ownerCollected, t.commission, `${t.completed} completed, ${t.pending} pending`,
  ];
  const text = [headings, ...lines, [], total].map((line) => line.map(csvCell).join(",")).join("\r\n");
  // The byte order mark makes Excel read the file as UTF-8
  return "﻿" + text;
}
