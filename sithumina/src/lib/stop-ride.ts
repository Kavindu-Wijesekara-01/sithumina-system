/**
 * The fare of a ride being stopped, with any extra km and hours added.
 * The Stop Ride dialog and the server both use this, so what the office
 * confirms on screen is exactly what is saved. Pure code, no Firebase.
 */
import { drivenKm, paymentEntries, type LedgerBooking } from "./ledger";
import type { BookingPaymentMethod, PaymentSlipStatus } from "./server-store";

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

interface UsageBooking {
  distanceKm?: number;
  actualDistanceKm?: number;
  extraKm?: number;
  estimatedHours?: number;
  extraHours?: number;
  date?: string;
  dates?: string[];
  startTime?: string;
  endTime?: string;
}

/** The hours agreed for the trip: as entered, or from its scheduled start and end. 0 when neither is known. */
export function bookedHours(b: UsageBooking): number {
  if (positive(b.estimatedHours)) return positive(b.estimatedHours);
  const first = b.date || b.dates?.[0];
  const last = b.dates?.length ? b.dates[b.dates.length - 1] : first;
  if (!first || !last || !b.startTime || !b.endTime) return 0;
  const hours = (Date.parse(`${last}T${b.endTime}Z`) - Date.parse(`${first}T${b.startTime}Z`)) / 3600000;
  return round(positive(hours));
}

/** Booked, extra and total km and hours. A total is 0 when the booked figure is not known. */
export function rideUsage(b: UsageBooking) {
  const hours = bookedHours(b);
  const extraHours = positive(b.extraHours);
  return {
    bookedKm: positive(b.distanceKm),
    extraKm: positive(b.extraKm),
    totalKm: drivenKm(b),
    bookedHours: hours,
    extraHours,
    totalHours: hours ? round(hours + extraHours) : 0,
  };
}

interface PaymentPatch {
  advanceAmount?: number;
  pendingAmount?: number;
  finalPaymentAt?: number;
  finalPaymentMethod?: BookingPaymentMethod;
  paymentApprovedAt?: number;
  paymentSlipStatus?: PaymentSlipStatus;
}

/**
 * The payment fields to save when the office corrects the total or the amount
 * paid. Nothing changes when both are as before, so editing other details never
 * turns a paid booking back into a pending one.
 */
export function paymentAfterEdit(b: LedgerBooking, total: number, paid: number, now = Date.now()): PaymentPatch {
  const before = round(paymentEntries(b).reduce((sum, e) => sum + e.amount, 0));
  if (total === round(positive(b.quotedAmount)) && paid === before) return {};
  const pendingAmount = Math.max(0, round(total - paid));
  const approvedAt = positive(b.paymentApprovedAt) || positive(b.finalPaymentAt) || now;
  if (pendingAmount > 0) {
    const settled = b.paymentSlipStatus === "approved" || b.paymentSlipStatus === "manual_approved";
    return {
      advanceAmount: paid,
      pendingAmount,
      finalPaymentAt: 0,
      ...(paid > 0 ? { paymentApprovedAt: approvedAt } : {}),
      ...(settled ? { paymentSlipStatus: "cash_pending" as const } : {}),
    };
  }
  const done = { pendingAmount: 0, paymentApprovedAt: approvedAt, paymentSlipStatus: "manual_approved" as const };
  const advance = positive(b.advanceAmount);
  if (b.finalPaymentAt && advance > 0 && advance < total) return done;
  if (before > 0 && before < paid) {
    const method = (b.finalPaymentMethod || b.paymentMethod || "cash_manual") as BookingPaymentMethod;
    return { ...done, advanceAmount: before, finalPaymentAt: now, finalPaymentMethod: method };
  }
  return { ...done, advanceAmount: total };
}
