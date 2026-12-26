/**
 * Fuel use of each lorry, worked out between two full tanks.
 *
 * A full tank is the only moment the amount in the tank is known. So the fuel a
 * lorry burned between two full tanks is every litre put in after the first one,
 * up to and including the second: part fills in between are added to it.
 * Pure code, no Firebase.
 */

export interface FuelRecord {
  id: string;
  plate: string;
  date: string; // YYYY-MM-DD
  meterReading: number;
  litres: number;
  pricePerLitre: number;
  /** The amount on the bill. Older records have none: litres x price. */
  totalCost?: number;
  fullTank: boolean;
  /** The filling station. */
  station?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/** "more": burned clearly more fuel per km than before. "price": only the fuel price made it dearer. */
export type FuelStatus = "first" | "normal" | "better" | "more" | "price";

export interface FuelInterval {
  /** The ID of the full tank that closes the interval. */
  id: string;
  sequence: number;
  fromDate: string;
  toDate: string;
  fromMeter: number;
  toMeter: number;
  km: number;
  /** Fills counted, with the closing full tank. */
  fills: number;
  litres: number;
  cost: number;
  kmPerLitre: number;
  litresPerKm: number;
  costPerKm: number;
  pricePerLitre: number;
  /** Change in km per litre against the interval before, in percent. */
  changePct: number | null;
  /** Km per litre over all earlier intervals. */
  averageBefore: number | null;
  /** Rs per km against the interval before, split into its two causes. priceEffect + useEffect = costChange. */
  costChange: number | null;
  priceEffect: number | null;
  useEffect: number | null;
  status: FuelStatus;
  reason: string;
}

export interface FuelHistory {
  plate: string;
  fills: FuelRecord[];
  intervals: FuelInterval[];
  /** Fills after the last full tank, waiting for the next one. */
  open: { fills: number; litres: number; cost: number };
  hasFullTank: boolean;
  latestMeter: number | null;
}

/** A lorry burning 10% more or less fuel per km than before is worth pointing out. */
const MARGIN = 0.1;

export const plateKey = (v: string) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;

/** What a fill cost, to the cent: the bill when it was entered. */
export const fuelCost = (r: Pick<FuelRecord, "litres" | "pricePerLitre" | "totalCost">) =>
  r.totalCost && r.totalCost > 0 ? round(r.totalCost) : round(r.litres * r.pricePerLitre);

export const byTime = (a: FuelRecord, b: FuelRecord) =>
  a.date.localeCompare(b.date) || a.meterReading - b.meterReading || a.createdAt - b.createdAt;

/** Why a fill cannot be right: the meter only ever goes up. "" when it fits. */
export function meterProblem(record: Pick<FuelRecord, "id" | "plate" | "date" | "meterReading">, all: FuelRecord[]): string {
  const others = all.filter((r) => r.id !== record.id && plateKey(r.plate) === plateKey(record.plate));
  const before = others.filter((r) => r.date < record.date).reduce((max, r) => Math.max(max, r.meterReading), 0);
  if (record.meterReading < before) return `The meter reading must be at least ${before.toLocaleString()} km, the reading before this date.`;
  const later = others.filter((r) => r.date > record.date).map((r) => r.meterReading);
  const after = later.length ? Math.min(...later) : Infinity;
  if (record.meterReading > after) return `The meter reading must be at most ${after.toLocaleString()} km, the reading after this date.`;
  return "";
}

/** Why a record must not be saved. "" when it is fine. */
export function fuelProblem(
  record: Pick<FuelRecord, "id" | "plate" | "date" | "meterReading" | "litres">,
  all: FuelRecord[],
  today: string
): string {
  if (record.date > today) return "The date is in the future.";
  const same = all.some(
    (r) =>
      r.id !== record.id &&
      plateKey(r.plate) === plateKey(record.plate) &&
      r.date === record.date &&
      r.meterReading === record.meterReading &&
      r.litres === record.litres
  );
  if (same) return "This fuel record is already saved.";
  return meterProblem(record, all);
}

/** A result no lorry gives, which is nearly always a typing mistake. "" when it looks right. */
export function fuelDoubt(record: FuelRecord, all: FuelRecord[]): string {
  const history = fuelHistory([...all.filter((r) => r.id !== record.id), record], record.plate);
  const at = history.fills.findIndex((r) => r.id === record.id);
  const before = history.fills[at - 1];
  const run = before ? record.meterReading - before.meterReading : 0;
  if (run > 5000) return `The meter is ${run.toLocaleString()} km more than the reading before it.`;
  const interval = history.intervals.find((i) => i.id === record.id);
  if (!interval) return "";
  const usual = interval.averageBefore;
  const odd = usual
    ? interval.kmPerLitre > usual * 2 || interval.kmPerLitre < usual / 2
    : interval.kmPerLitre > 25 || interval.kmPerLitre < 1;
  return odd ? `This gives ${interval.kmPerLitre} km per litre${usual ? `. The usual is ${usual}` : ""}.` : "";
}

const rs = (n: number) => `Rs. ${Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

function verdict(current: FuelInterval, previous: FuelInterval | undefined): Pick<FuelInterval, "status" | "reason"> {
  if (!previous || current.costChange === null || current.priceEffect === null || current.averageBefore === null) {
    return { status: "first", reason: "First full tank to full tank" };
  }
  const usedMore =
    current.kmPerLitre < previous.kmPerLitre * (1 - MARGIN) || current.kmPerLitre < current.averageBefore * (1 - MARGIN);
  // Bills are rounded, so the same price can differ by a cent or two
  const priceUp = current.pricePerLitre > previous.pricePerLitre * 1.001;
  const priceNote = priceUp
    ? `The fuel price also went up by ${rs(current.pricePerLitre - previous.pricePerLitre)} per litre.`
    : "";
  if (usedMore) return { status: "more", reason: ["The lorry used more fuel per km.", priceNote].filter(Boolean).join(" ") };
  // Dearer per km, and the price explains more of it than the lorry does
  if (priceUp && current.costChange > previous.costPerKm * 0.01 && current.priceEffect >= current.costChange / 2) {
    return {
      status: "price",
      reason: `The fuel price went up by ${rs(current.pricePerLitre - previous.pricePerLitre)} per litre. Not a vehicle problem.`,
    };
  }
  if (current.kmPerLitre > previous.kmPerLitre * (1 + MARGIN)) {
    return { status: "better", reason: "The lorry used less fuel per km." };
  }
  return { status: "normal", reason: "About the same fuel use as before." };
}

/** Every fill and full-tank interval of one lorry, oldest first. */
export function fuelHistory(records: FuelRecord[], plate: string): FuelHistory {
  const fills = records.filter((r) => plateKey(r.plate) === plateKey(plate)).sort(byTime);
  const intervals: FuelInterval[] = [];
  let start: FuelRecord | null = null;
  let full: FuelRecord | null = null;
  let open = { fills: 0, litres: 0, cost: 0 };

  for (let i = 0; i < fills.length; i += 1) {
    const fill = fills[i];
    if (start) {
      open.fills += 1;
      open.litres += fill.litres;
      open.cost += fuelCost(fill);
    }
    if (fill.fullTank) full = fill;
    // Everything filled on one meter reading was burned before it, whatever order it was typed in
    if (!full || fills[i + 1]?.meterReading === fill.meterReading) continue;
    const end: FuelRecord = full;
    full = null;
    const km = start ? round(end.meterReading - start.meterReading, 1) : 0;
    if (start && km <= 0) continue;
    if (start && open.litres > 0) {
      const previous = intervals[intervals.length - 1];
      const usePerKm = open.litres / km;
      const price = open.cost / open.litres;
      const before = intervals.reduce((t, i) => ({ km: t.km + i.km, litres: t.litres + i.litres }), { km: 0, litres: 0 });
      const previousUse = previous ? previous.litres / previous.km : 0;
      const previousPrice = previous ? previous.cost / previous.litres : 0;
      const interval: FuelInterval = {
        id: end.id,
        sequence: intervals.length + 1,
        fromDate: start.date,
        toDate: end.date,
        fromMeter: start.meterReading,
        toMeter: end.meterReading,
        km,
        fills: open.fills,
        litres: round(open.litres, 3),
        cost: round(open.cost),
        kmPerLitre: round(km / open.litres),
        litresPerKm: round(usePerKm, 3),
        costPerKm: round(open.cost / km),
        pricePerLitre: round(price),
        changePct: previous ? round((km / open.litres / (previous.km / previous.litres) - 1) * 100, 1) : null,
        averageBefore: before.litres ? round(before.km / before.litres) : null,
        costChange: previous ? round(usePerKm * price - previousUse * previousPrice) : null,
        priceEffect: previous ? round(((price - previousPrice) * (usePerKm + previousUse)) / 2) : null,
        useEffect: previous ? round(((usePerKm - previousUse) * (price + previousPrice)) / 2) : null,
        status: "first",
        reason: "",
      };
      intervals.push({ ...interval, ...verdict(interval, previous) });
    }
    start = end;
    open = { fills: 0, litres: 0, cost: 0 };
  }

  return {
    plate,
    fills,
    intervals,
    open: { fills: open.fills, litres: round(open.litres, 3), cost: round(open.cost) },
    hasFullTank: Boolean(start),
    latestMeter: fills.length ? Math.max(...fills.map((f) => f.meterReading)) : null,
  };
}
