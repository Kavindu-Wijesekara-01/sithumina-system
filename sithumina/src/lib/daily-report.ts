/**
 * The office's daily book: fuel bought and income received on each day, with
 * running totals. Income is the same payment lines as Finance, so the last
 * running total always equals the Finance revenue of those days. Pure code, no Firebase.
 */
import type { HireRow } from "./booking-report";
import { fuelCost, type FuelRecord } from "./fuel";
import { dayStart, todayYmd } from "./ledger";
import type { Payment } from "./revenue-breakdown";

const DAY = 86400000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface DailyRow {
  /** YYYY-MM-DD, or "" for old payments saved without a date. */
  day: string;
  weekday: string;
  weekend: boolean;
  /** A day that has not come yet stays blank. */
  future: boolean;
  cost: number;
  costTotal: number;
  litres: number;
  litresTotal: number;
  income: number;
  incomeTotal: number;
  hires: number;
  payments: Payment[];
  fills: FuelRecord[];
  trips: HireRow[];
}

export interface DailyReport {
  rows: DailyRow[];
  cost: number;
  litres: number;
  income: number;
  hires: number;
}

/** `from` and `to` are milliseconds, `to` exclusive, as from `periodRange`. */
export function dailyReport(
  data: { payments: Payment[]; trips: HireRow[]; fuel: FuelRecord[] },
  from: number,
  to: number,
  now = Date.now()
): DailyReport {
  const today = todayYmd(now);
  const dayOf = (p: Payment) => (p.at > 0 ? todayYmd(p.at) : "");
  const known = [...data.payments.map(dayOf), ...data.trips.map((t) => t.day), ...data.fuel.map((f) => f.date)].filter(Boolean);
  const first = from > 0 ? todayYmd(from) : known.reduce((a, b) => (b < a ? b : a), today);
  const last = to < Number.MAX_SAFE_INTEGER ? todayYmd(to - 1) : known.reduce((a, b) => (b > a ? b : a), today);

  const rows = new Map<string, DailyRow>();
  const add = (day: string) => {
    const weekday = day ? new Date(`${day}T00:00:00Z`).getUTCDay() : -1;
    rows.set(day, {
      day, weekday: WEEKDAYS[weekday] || "", weekend: weekday === 0 || weekday === 6, future: day > today,
      cost: 0, costTotal: 0, litres: 0, litresTotal: 0, income: 0, incomeTotal: 0, hires: 0, payments: [], fills: [], trips: [],
    });
  };
  if (from <= 0 && (data.payments.some((p) => !dayOf(p)) || data.trips.some((t) => !t.day))) add("");
  for (let t = dayStart(first); t <= dayStart(last); t += DAY) add(todayYmd(t));

  for (const p of data.payments) rows.get(dayOf(p))?.payments.push(p);
  for (const t of data.trips) rows.get(t.day)?.trips.push(t);
  for (const f of data.fuel) rows.get(f.date)?.fills.push(f);

  // Whole cents and millilitres, so long columns never drift
  let cost = 0;
  let litres = 0;
  let income = 0;
  let hires = 0;
  const sum = (values: number[], unit: number) => values.reduce((s, v) => s + Math.round(v * unit), 0);
  for (const row of rows.values()) {
    const dayCost = sum(row.fills.map(fuelCost), 100);
    const dayLitres = sum(row.fills.map((f) => f.litres), 1000);
    const dayIncome = sum(row.payments.map((p) => p.amount), 100);
    cost += dayCost;
    litres += dayLitres;
    income += dayIncome;
    hires += row.trips.length;
    Object.assign(row, {
      cost: dayCost / 100, costTotal: cost / 100,
      litres: dayLitres / 1000, litresTotal: litres / 1000,
      income: dayIncome / 100, incomeTotal: income / 100,
      hires: row.trips.length,
    });
    row.payments.sort((a, b) => b.amount - a.amount);
    row.trips.sort((a, b) => b.fare - a.fare);
    row.fills.sort((a, b) => fuelCost(b) - fuelCost(a));
    if (row.fills.length || row.payments.length || row.trips.length) row.future = false;
  }
  return { rows: Array.from(rows.values()), cost: cost / 100, litres: litres / 1000, income: income / 100, hires };
}
