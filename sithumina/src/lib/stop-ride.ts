/**
 * The fare of a ride being stopped, with any extra km and hours added.
 * The Stop Ride dialog and the server both use this, so what the office
 * confirms on screen is exactly what is saved. Pure code, no Firebase.
 */
import { paymentEntries, type LedgerBooking } from "./ledger";

export interface StopRideExtras {
  extraKm?: number;
  extraHours?: number;
  extraKmRate?: number;
  extraHourRate?: number;
}

const round = (n: number) => Math.round(n * 100) / 100;
const positive = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * The fare before extras. Taken from the current total, so a fare edited during
 * the ride counts; the amount saved when the booking was made may be out of date.
 */
export function baseFare(b: { quotedAmount?: number; extraChargeAmount?: number }): number {
  return round(Math.max(0, positive(b.quotedAmount) - positive(b.extraChargeAmount)));
}

export function stopRideTotals(b: LedgerBooking & { extraChargeAmount?: number }, extras: StopRideExtras) {
  const extraKm = positive(extras.extraKm);
  const extraHours = positive(extras.extraHours);
  const extraKmRate = positive(extras.extraKmRate);
  const extraHourRate = positive(extras.extraHourRate);
  const extraKmCharge = round(extraKm * extraKmRate);
  const extraHourCharge = round(extraHours * extraHourRate);
  const extraCharge = round(extraKmCharge + extraHourCharge);
  const base = baseFare(b);
  const paid = round(paymentEntries(b).reduce((sum, e) => sum + e.amount, 0));
  const total = round(base + extraCharge);
  return {
    extraKm, extraHours, extraKmRate, extraHourRate, extraKmCharge, extraHourCharge, extraCharge,
    base, paid, total, balance: Math.max(0, round(total - paid)),
  };
}

/** "3 h 20 min", or "" when the ride has no start or end time. */
export function rideDuration(startedAt?: number, endedAt?: number): string {
  if (!startedAt || !endedAt || endedAt < startedAt) return "";
  const minutes = Math.round((endedAt - startedAt) / 60000);
  const h = Math.floor(minutes / 60);
  return h ? `${h} h ${minutes % 60} min` : `${minutes} min`;
}
