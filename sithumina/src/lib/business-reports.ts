/**
 * The office's simple tables: money customers owe, customers who stopped coming,
 * lorries side by side, filling stations, idle days and month against month.
 * Pure code, no Firebase.
 */
import { hireRow, type HireRow, type ReportBooking } from "./booking-report";
import { fuelCost, fuelHistory, plateKey, type FuelRecord } from "./fuel";
import { dayStart, isExternalBooking, isTripFinished, todayYmd } from "./ledger";
import { partiesOf, type Party, type Payment } from "./revenue-breakdown";

const DAY = 86400000;
const cents = (n: number) => Math.round(n * 100) / 100;
const daysBetween = (from: string, to: string) => Math.round((dayStart(to) - dayStart(from)) / DAY);
const isDay = (v: unknown): v is string => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));

/* ------------------------------------------------------------- Outstanding */

export interface OwingCustomer {
  customer: Party;
  hires: Array<HireRow & { days: number }>;
  /** Owed by the age of the hire: 0-30, 31-60, 61-90 and over 90 days. */
  ages: [number, number, number, number];
  total: number;
  oldest: number;
}

/** What each customer owes for finished company hires, largest first. */
export function owingCustomers(trips: HireRow[], today: string): OwingCustomer[] {
  const list = new Map<string, OwingCustomer>();
  for (const t of trips) {
    if (t.due <= 0) continue;
    const customer = partiesOf(t).customer;
    const line = list.get(customer.key) || { customer, hires: [], ages: [0, 0, 0, 0], total: 0, oldest: 0 };
    const days = t.day ? Math.max(0, daysBetween(t.day, today)) : 0;
    const age = days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3;
    line.hires.push({ ...t, days });
    line.ages[age] = cents(line.ages[age] + t.due);
    line.total = cents(line.total + t.due);
    line.oldest = Math.max(line.oldest, days);
    list.set(customer.key, line);
  }
  for (const line of list.values()) line.hires.sort((a, b) => b.days - a.days);
  return Array.from(list.values()).sort((a, b) => b.total - a.total);
}

/* ------------------------------------------- Customers who stopped coming */

export interface LostCustomer {
  customer: Party;
  hires: number;
  /** Usual number of days between the days they hired on. */
  every: number;
  last: string;
  days: number;
  fares: number;
}

/**
 * Customers who hired on three or more days and have now been away for more than
 * 30 days and more than twice their usual gap. One with an open booking is still coming.
 */
export function lostCustomers(bookings: ReportBooking[], today: string): LostCustomer[] {
  const list = new Map<string, { customer: Party; hires: number; days: Set<string>; fares: number; open: boolean }>();
  for (const b of bookings) {
    if (b.status === "cancelled") continue;
    const hire = hireRow(b);
    const customer = partiesOf(hire).customer;
    if (!customer.key) continue;
    const line = list.get(customer.key) || { customer, hires: 0, days: new Set<string>(), fares: 0, open: false };
    if (isTripFinished(b)) {
      line.hires += 1;
      if (hire.day) line.days.add(hire.day);
      if (!hire.external) line.fares += hire.fare;
    } else line.open = true;
    list.set(customer.key, line);
  }
  const lost: LostCustomer[] = [];
  for (const line of list.values()) {
    if (line.open || line.days.size < 3) continue;
    const days = Array.from(line.days).sort();
    const last = days[days.length - 1];
    const every = daysBetween(days[0], last) / (days.length - 1);
    const away = daysBetween(last, today);
    if (away <= Math.max(30, every * 2)) continue;
    lost.push({ customer: line.customer, hires: line.hires, every: Math.max(1, Math.round(every)), last, days: away, fares: cents(line.fares) });
  }
  return lost.sort((a, b) => b.fares - a.fares);
}

/* ------------------------------------------------------------ Fuel by lorry */

export interface LorryFuel {
  plate: string;
  key: string;
  /** Full tank to full tank, ending in the period. Null without one. */
  kmPerLitre: number | null;
  costPerKm: number | null;
  litres: number;
  cost: number;
  /** The two meter readings compared. */
  fromDate: string;
  toDate: string;
  meterKm: number | null;
  hireKm: number;
  hires: number;
  hiresWithoutKm: number;
  /** Driven, by the meter, beyond the km of the hires. */
  otherKm: number | null;
}

/**
 * Meter km against hire km, for lorries fuelled on the chosen days (`first` or
 * `last` "" for no limit). Measured from the last reading before them, when there
 * is one, to the last reading in them; hires after the first reading's day count.
 */
export function fuelByLorry(records: FuelRecord[], trips: HireRow[], first: string, last: string): LorryFuel[] {
  const plates = new Map<string, string>();
  for (const r of records) if (plateKey(r.plate) && !plates.has(plateKey(r.plate))) plates.set(plateKey(r.plate), r.plate);
  const inside = (day: string) => (!first || day >= first) && (!last || day <= last);
  const rows: LorryFuel[] = [];
  for (const [key, plate] of plates) {
    const { fills, intervals } = fuelHistory(records, plate);
    const now = fills.filter((f) => inside(f.date));
    if (!now.length) continue;
    const before = first ? fills.filter((f) => f.date < first) : [];
    const start = before[before.length - 1] || now[0];
    const end = now[now.length - 1];
    const meterKm = end.meterReading > start.meterReading ? Math.round((end.meterReading - start.meterReading) * 10) / 10 : null;
    const mine = meterKm === null ? [] : trips.filter((t) => t.plateKey === key && t.day > start.date && t.day <= end.date);
    const hireKm = Math.round(mine.reduce((s, t) => s + t.distance.km, 0) * 10) / 10;
    const full = intervals.filter((i) => inside(i.toDate)).reduce((s, i) => ({ km: s.km + i.km, litres: s.litres + i.litres, cost: s.cost + i.cost }), { km: 0, litres: 0, cost: 0 });
    rows.push({
      plate, key,
      kmPerLitre: full.litres ? cents(full.km / full.litres) : null,
      costPerKm: full.km ? cents(full.cost / full.km) : null,
      litres: Math.round(now.reduce((s, f) => s + f.litres, 0) * 1000) / 1000,
      cost: cents(now.reduce((s, f) => s + fuelCost(f), 0)),
      fromDate: start.date,
      toDate: end.date,
      meterKm,
      hireKm,
      hires: mine.length,
      hiresWithoutKm: mine.filter((t) => !t.distance.km).length,
      otherKm: meterKm === null ? null : Math.round((meterKm - hireKm) * 10) / 10,
    });
  }
  return rows;
}

/* -------------------------------------------------------- Filling stations */

export interface StationFuel {
  station: string;
  fills: number;
  litres: number;
  cost: number;
  average: number;
  lowest: number;
  highest: number;
  lastPrice: number;
  lastDate: string;
}

export function fuelByStation(records: FuelRecord[]): StationFuel[] {
  const list = new Map<string, FuelRecord[]>();
  for (const r of records) {
    const key = String(r.station || "").trim().replace(/\s+/g, " ").toLowerCase();
    list.set(key, [...(list.get(key) || []), r]);
  }
  return Array.from(list, ([key, fills]): StationFuel => {
    const newest = fills.reduce((a, r) => (r.date > a.date || (r.date === a.date && r.createdAt > a.createdAt) ? r : a));
    const prices = fills.map((r) => fuelCost(r) / r.litres);
    const litres = fills.reduce((s, r) => s + r.litres, 0);
    const cost = fills.reduce((s, r) => s + fuelCost(r), 0);
    return {
      station: key ? String(newest.station).trim().replace(/\s+/g, " ") : "Not recorded",
      fills: fills.length,
      litres: Math.round(litres * 1000) / 1000,
      cost: cents(cost),
      average: cents(cost / litres),
      lowest: cents(Math.min(...prices)),
      highest: cents(Math.max(...prices)),
      lastPrice: cents(fuelCost(newest) / newest.litres),
      lastDate: newest.date,
    };
  });
}

/* --------------------------------------------------------------- Idle days */

/**
 * Days without a hire for each lorry. A hire keeps the lorry busy from the day it
 * started to the day it ended; days to come are not counted.
 */
export function idleDays(bookings: ReportBooking[], keys: string[], first: string, last: string, today: string): Map<string, { days: number; idle: number }> {
  const hires = new Map<string, Array<[string, string]>>();
  let earliest = today;
  for (const b of bookings) {
    const finished = isTripFinished(b);
    if (b.status === "cancelled" || isExternalBooking(b) || (!finished && !b.rideStartedAt)) continue;
    const planned = isDay(b.date) ? b.date : "";
    const end = b.rideEndedAt ? todayYmd(b.rideEndedAt) : finished ? planned : today;
    if (!end) continue;
    const start = b.rideStartedAt ? todayYmd(b.rideStartedAt) : planned || end;
    const span: [string, string] = [start < end ? start : end, end];
    const key = plateKey(b.assignedPlate || b.selectedVehiclePlate || "");
    if (!key) continue;
    hires.set(key, [...(hires.get(key) || []), span]);
    if (span[0] < earliest) earliest = span[0];
  }
  const from = first || earliest;
  const to = !last || last > today ? today : last;
  const result = new Map<string, { days: number; idle: number }>();
  const days = from <= to ? daysBetween(from, to) + 1 : 0;
  for (const key of keys) {
    const busy = new Set<string>();
    for (const [start, end] of hires.get(key) || []) {
      const a = start > from ? start : from;
      const b = end < to ? end : to;
      if (a > b) continue;
      for (let t = dayStart(a); t <= dayStart(b); t += DAY) busy.add(todayYmd(t));
    }
    result.set(key, { days, idle: days - busy.size });
  }
  return result;
}

/* ------------------------------------------------------- Month against month */

export interface MonthRow {
  month: string;
  hires: number;
  income: number;
  fuel: number;
  afterFuel: number;
  /** The part of the income that came from website bookings. */
  online: number;
  /** Percent against the month before; for this month, against the same days of it. */
  change: number | null;
  target: number;
  reached: number | null;
}

export interface MonthReport {
  rows: MonthRow[];
  /** Day of the month reached so far. */
  day: number;
  now: number;
  sameDays: number;
  previous: number;
  target: number;
}

export const previousMonth = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);

/** A target holds from its month until another one is set. */
export function targetFor(targets: Record<string, number>, month: string): number {
  const set = Object.keys(targets).filter((m) => m <= month).sort();
  return set.length ? Number(targets[set[set.length - 1]]) || 0 : 0;
}

/** This month first. Months before the first record are left out. */
export function monthReport(
  data: { payments: Payment[]; trips: HireRow[]; fuel: FuelRecord[] },
  targets: Record<string, number>,
  today: string,
  count = 12
): MonthReport {
  const income = new Map<string, number>();
  const online = new Map<string, number>();
  const hires = new Map<string, number>();
  const fuel = new Map<string, number>();
  const add = (map: Map<string, number>, month: string, n: number) => map.set(month, cents((map.get(month) || 0) + n));
  const day = Number(today.slice(8));
  const thisMonth = today.slice(0, 7);
  const lastMonth = previousMonth(thisMonth);
  let sameDays = 0;
  for (const p of data.payments) {
    if (!(p.at > 0)) continue;
    const on = todayYmd(p.at);
    add(income, on.slice(0, 7), p.amount);
    if (p.online) add(online, on.slice(0, 7), p.amount);
    if (on.slice(0, 7) === lastMonth && Number(on.slice(8)) <= day) sameDays += p.amount;
  }
  sameDays = cents(sameDays);
  for (const t of data.trips) if (t.day) add(hires, t.day.slice(0, 7), 1);
  for (const f of data.fuel) add(fuel, f.date.slice(0, 7), fuelCost(f));

  const known = [...income.keys(), ...hires.keys(), ...fuel.keys()].sort();
  const rows: MonthRow[] = [];
  for (let month = thisMonth, i = 0; i < count && (i === 0 || month >= (known[0] || thisMonth)); month = previousMonth(month), i += 1) {
    const now = income.get(month) || 0;
    // The oldest month shown has nothing loaded before it to compare with
    const before = month === thisMonth ? sameDays : i < count - 1 ? income.get(previousMonth(month)) || 0 : 0;
    const target = targetFor(targets, month);
    rows.push({
      month,
      hires: hires.get(month) || 0,
      income: now,
      online: online.get(month) || 0,
      fuel: fuel.get(month) || 0,
      afterFuel: cents(now - (fuel.get(month) || 0)),
      change: before > 0 ? Math.round((now / before - 1) * 1000) / 10 : null,
      target,
      reached: target > 0 ? Math.round((now / target) * 1000) / 10 : null,
    });
  }
  return { rows, day, now: income.get(thisMonth) || 0, sameDays, previous: income.get(lastMonth) || 0, target: targetFor(targets, thisMonth) };
}
