/**
 * A ride entered after it is over. The fare, extras, payment and times are
 * worked out here, the same way Stop Ride does, so it needs no start or stop.
 * Pure code, no Firebase.
 */
import type { BookingActionInput } from "@/actions/types";
import { getSriLankaTimestampForDateTime, validateScheduleTimeAndDates } from "./booking-schedule";
import { todayYmd } from "./ledger";
import { stopRideTotals } from "./stop-ride";

const round = (n: number) => Math.round(n * 100) / 100;

export function directBooking(input: BookingActionInput, { ownerCollects, now = Date.now() }: { ownerCollects: boolean; now?: number }) {
  const fail = (error: string) => ({ ok: false as const, error });
  const direct = input.direct!;
  const price = Number(input.quotedAmount);
  if (!Number.isFinite(price) || price <= 0) return fail("Enter the booking price.");

  const dates = input.dates?.length ? input.dates : [input.date];
  const time = validateScheduleTimeAndDates(input.date, input.startTime, input.endDate || dates[dates.length - 1], input.endTime, dates);
  if (!time.valid) return fail(time.error);
  if (time.endTs > now) return fail("Direct Booking is for a ride that is already over. Check the date and end time.");

  const fare = stopRideTotals({ id: "", quotedAmount: price }, { ...direct, extraKmRate: input.extraKmRate, extraHourRate: input.extraHourRate });
  if ((fare.extraKm > 0 && !fare.extraKmRate) || (fare.extraHours > 0 && !fare.extraHourRate)) {
    return fail("Enter the rate for the extra km or hours.");
  }

  const paid = round(Number(direct.paidAmount) || 0);
  if (paid < 0 || paid > fare.total) return fail("The amount paid cannot be more than the total.");
  const pendingAmount = round(fare.total - paid);
  // Income is counted on the day the money came in
  let paidAt = 0;
  if (paid > 0) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(direct.paidOn) || direct.paidOn > todayYmd(now)) return fail("Check the payment date.");
    paidAt = direct.paidOn === time.endDate ? time.endTs : getSriLankaTimestampForDateTime(direct.paidOn, "12:00") || 0;
    paidAt = Math.min(paidAt, now);
  }

  // The entered times cover the whole ride, so the extra hours are not part of the booked hours
  const bookedHours = round((time.endTs - time.startTs) / 3600000 - fare.extraHours);
  const estimatedHours = Number(input.estimatedHours) || (fare.extraHours > 0 && bookedHours > 0 ? bookedHours : undefined);
  const note = String(direct.extraChargeNote || "").trim();

  return {
    ok: true as const,
    fields: {
      date: time.startDate,
      startTime: time.startTime,
      estimatedHours,
      status: (pendingAmount > 0 && !ownerCollects ? "delivered" : "completed") as "delivered" | "completed",
      quotedAmount: fare.total,
      advanceAmount: paid,
      pendingAmount,
      paymentSlipStatus: (pendingAmount > 0 ? "cash_pending" : "manual_approved") as "cash_pending" | "manual_approved",
      paymentApprovedAt: paidAt,
      record: {
        baseQuotedAmount: fare.base,
        rideStartedAt: time.startTs,
        rideEndedAt: time.endTs,
        driverTripStatus: "completed" as const,
        ...(fare.extraCharge > 0
          ? {
              extraKm: fare.extraKm,
              extraHours: fare.extraHours,
              extraKmCharge: fare.extraKmCharge,
              extraHourCharge: fare.extraHourCharge,
              extraChargeAmount: fare.extraCharge,
            }
          : {}),
        ...(note ? { extraChargeNote: note } : {}),
      },
    },
  };
}
