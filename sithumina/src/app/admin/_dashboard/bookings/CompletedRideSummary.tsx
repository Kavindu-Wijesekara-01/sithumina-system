import type { StoredBooking } from "@/lib/server-store";
import { isExternalBooking, outstandingAmount, paymentEntries } from "@/lib/ledger";
import { tripDistance } from "@/lib/trip-metrics";
import { baseFare, rideDuration } from "@/lib/stop-ride";
import { formatBookingDateTime } from "../shared";

const rs = (n: number) => `Rs. ${n.toLocaleString()}`;

/** The whole record of a finished ride: times, people, distance and money. */
export default function CompletedRideSummary({ booking: b, driver }: { booking: StoredBooking; driver: string }) {
  const external = isExternalBooking(b);
  const total = Number(b.quotedAmount) || 0;
  const paid = external ? 0 : paymentEntries(b).reduce((sum, e) => sum + e.amount, 0);
  const due = outstandingAmount(b);
  const extra = Number(b.extraChargeAmount) || 0;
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
    ["Distance", distance.source === "none" ? "-" : `${distance.source === "estimated" ? "~" : ""}${distance.km.toLocaleString()} km`],
    ["Customer", [b.customerName, b.customerPhone].filter(Boolean).join(" · ") || "-"],
    ["Driver", driver || "Not assigned"],
    ["Lorry", b.assignedPlate || "Not assigned"],
    ["Payment", status, due > 0 ? "text-red-700" : "text-emerald-700"],
    ["Booking Price", rs(baseFare(b))],
    ["Extra KM", b.extraKm ? `${b.extraKm} km × ${rs(b.extraKmRate || 0)} = ${rs(b.extraKmCharge || 0)}` : "-"],
    ["Extra Hours", b.extraHours ? `${b.extraHours} h × ${rs(b.extraHourRate || 0)} = ${rs(b.extraHourCharge || 0)}` : "-"],
    ["Extra Charges", extra > 0 ? `+ ${rs(extra)}` : "-"],
    ["Total Price", rs(total)],
    ["Paid", external ? "By owner" : rs(paid), "text-emerald-700"],
    ["Pending", rs(due), due > 0 ? "text-red-700" : undefined],
    ...(b.extraChargeNote ? ([["Extra Charge Note", b.extraChargeNote]] as Array<[string, string]>) : []),
  ];

  return (
    <dl
      data-testid="ride-summary"
      className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-3 border-b border-gray-200 bg-white px-3.5 py-3 sm:px-4 text-xs"
    >
      {items.map(([label, value, tone]) => (
        <div key={label} className="min-w-0">
          <dt className="text-gray-500">{label}</dt>
          <dd className={`mt-0.5 font-semibold break-words ${tone || "text-gray-900"}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
