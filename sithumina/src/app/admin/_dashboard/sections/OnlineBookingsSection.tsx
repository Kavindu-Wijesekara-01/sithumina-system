"use client";

import type { ReactNode } from "react";
import { helpersLabel } from "@/lib/helpers-needed";
import { tripDirectionLabel } from "@/lib/trip-direction";
import { RowButton } from "../bookings/BookingRow";
import { formatBookingDateTime } from "../shared";
import type { Admin } from "../state/useAdminDashboard";

/** Bookings from the website that wait for the office to accept or reject them. */
export default function OnlineBookingsSection({ admin }: { admin: Admin }) {
  const { actionLoading, activeNav, handleAcceptOnlineBooking, loadingBookings, newOnlineBookings, updateBooking } = admin;
  if (activeNav !== "online_bookings") return null;

  if (loadingBookings || newOnlineBookings.length === 0) {
    return (
      <div className="rounded-lg border border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
        {loadingBookings ? "Loading..." : "No new online bookings."}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {newOnlineBookings.map((b) => {
        const days = b.dates && b.dates.length > 1 ? `${b.dates[0]} to ${b.dates[b.dates.length - 1]}` : b.date;
        const details: Array<[string, ReactNode]> = [
          ["Customer", b.customerName],
          ["Phone", b.customerPhone],
          ["NIC", b.customerIdNumber],
          ["Pickup", b.pickupCity],
          ["Drop-off", b.deliveryCity],
          ["Trip Type", tripDirectionLabel(b.tripDirection)],
          ["Date", days],
          ["Days", b.daysNeeded],
          ["Lorry", [b.assignedPlate, b.vehicleType].filter(Boolean).join(" · ")],
          ["Goods", b.cargoNature],
          ["Weight", b.cargoWeight],
          ["Helpers", helpersLabel(b)],
          ["Notes", b.packageDetails],
        ];
        return (
          <div key={b.id} data-booking-card={b.id} className="scroll-mt-24 rounded-lg border border-gray-300 bg-white p-4 text-sm text-gray-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-semibold">{b.id}</span>
              <span className="text-xs text-gray-600">{formatBookingDateTime(b.createdAt)?.display}</span>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
              {details.filter(([, value]) => value).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs text-gray-600">{label}</dt>
                  <dd className="font-semibold break-words">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex justify-end gap-2">
              <RowButton disabled={actionLoading === b.id} onClick={() => updateBooking(b.id, "cancelled")}>Reject</RowButton>
              <RowButton primary disabled={actionLoading === b.id} onClick={() => handleAcceptOnlineBooking(b)}>Accept</RowButton>
            </div>
          </div>
        );
      })}
    </div>
  );
}
