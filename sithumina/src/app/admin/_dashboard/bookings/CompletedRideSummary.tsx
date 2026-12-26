import type { StoredBooking } from "@/lib/server-store";
import { isExternalBooking, outstandingAmount, paymentEntries } from "@/lib/ledger";
import { tripDistance } from "@/lib/trip-metrics";
import { baseFare, rideDuration, rideUsage } from "@/lib/stop-ride";
import { formatBookingDateTime } from "../shared";

const rs = (n: number) => `Rs. ${n.toLocaleString()}`;

/** The whole record of a finished ride: times, people, distance and money. */
export default function CompletedRideSummary({
  booking: b,
  driver,
  onEdit,
}: {
  booking: StoredBooking;
  driver: string;
  onEdit: () => void;
}) {
  const external = isExternalBooking(b);
  const total = Number(b.quotedAmount) || 0;
  const paid = external ? 0 : paymentEntries(b).reduce((sum, e) => sum + e.amount, 0);
  const due = outstandingAmount(b);
  const usage = rideUsage(b);
  const km = (n: number) => (n ? `${n.toLocaleString()} km` : "-");
  const hours = (n: number) => (n ? `${n.toLocaleString()} h` : "-");
  const distance = tripDistance(b);
  const status = external
    ? "Owner Collected"
    : total <= 0
      ? "Not Quoted"
      : due <= 0
        ? "Paid"
        : paid > 0
          ? "Part Paid"
          : "Not Paid";

  const items: Array<[label: string, value: string, tone?: string]> = [
    ["Ride Started", formatBookingDateTime(b.rideStartedAt)?.display || "Not recorded"],
    ["Ride Ended", formatBookingDateTime(b.rideEndedAt)?.display || "Not recorded"],
    ["Duration", rideDuration(b.rideStartedAt, b.rideEndedAt) || "-"],
    ["Payment", status, due > 0 ? "text-red-700" : "text-emerald-700"],
    ["Customer", b.customerName || "-"],
    ["Phone", b.customerPhone || "-"],
    ["Driver", driver || "Not assigned"],
    ["Lorry", b.assignedPlate || "Not assigned"],
    ["Booked KM", km(usage.bookedKm)],
    ["Extra KM", km(usage.extraKm)],
    ["Total KM", distance.source === "none" ? "-" : `${distance.source === "estimated" ? "~" : ""}${km(distance.km)}`],
    ["Extra KM Charge", b.extraKmCharge ? `${b.extraKm} km × ${rs(b.extraKmRate || 0)} = ${rs(b.extraKmCharge)}` : "-"],
    ["Booked Hours", hours(usage.bookedHours)],
    ["Extra Hours", hours(usage.extraHours)],
    ["Total Hours", hours(usage.totalHours)],
    ["Extra Hour Charge", b.extraHourCharge ? `${b.extraHours} h × ${rs(b.extraHourRate || 0)} = ${rs(b.extraHourCharge)}` : "-"],
    ["Booking Price", rs(baseFare(b))],
    ["Total Price", rs(total)],
    ["Paid", external ? "By owner" : rs(paid), "text-emerald-700"],
    ["Pending", rs(due), due > 0 ? "text-red-700" : undefined],
    ...(b.extraChargeNote ? ([["Extra Charge Note", b.extraChargeNote]] as Array<[string, string]>) : []),
  ];

  return (
    <div className="border-b border-gray-200 bg-white px-3.5 py-3 sm:px-4 text-xs">
    <dl data-testid="ride-summary" className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-3">
      {items.map(([label, value, tone]) => (
        <div key={label} className="min-w-0">
          <dt className="text-gray-500">{label}</dt>
          <dd className={`mt-0.5 font-semibold break-words ${tone || "text-gray-900"}`}>{value}</dd>
        </div>
      ))}
    </dl>
      <button
        type="button"
        onClick={onEdit}
        className="mt-3 rounded-md border border-gray-900 bg-white px-4 py-2 text-xs font-bold text-gray-900 cursor-pointer"
      >
        Edit All Details
      </button>
    </div>
  );
}
