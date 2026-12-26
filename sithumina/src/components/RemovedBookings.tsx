"use client";

/** Bookings the office deleted, with the reason, so the customer is not left guessing. */
import { useEffect, useState } from "react";
import { getMyBookingNoticesAction } from "@/actions/bookings";
import type { BookingNotice } from "@/lib/cancellations";
import { tripDirectionLabel } from "@/lib/trip-direction";

export default function RemovedBookings({
  signedIn,
  refreshKey,
  show,
  locale,
}: {
  signedIn: boolean;
  /** Changes whenever the customer's bookings change. */
  refreshKey: string;
  show: boolean;
  locale: string;
}) {
  const [notices, setNotices] = useState<BookingNotice[]>([]);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    getMyBookingNoticesAction()
      .then((res) => {
        if (current && res.success) setNotices(res.data);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [signedIn, refreshKey]);

  // Cancelled bookings still have their own card; only deleted ones are listed here
  const removed = notices.filter((n) => n.type === "deleted");
  if (!signedIn || !show || removed.length === 0) return null;

  return (
    <section className="ui-card p-5">
      <h3 className="ui-title !text-[22px]">
        {locale === "en" ? "Removed by our office" : "කාර්යාලය විසින් ඉවත් කළ වෙන්කිරීම්"}
      </h3>
      <ul className="m-0 mt-2 list-none divide-y divide-[#EFEBDD] p-0">
        {removed.map((n) => (
          <li key={n.bookingId} className="py-3 text-[14px] text-[#26231B]">
            <span className="font-semibold">
              {n.pickupCity ? `${n.pickupCity} → ${n.deliveryCity}` : n.bookingId}
            </span>
            <span className="block text-[#6F6A5A]">
              {[n.pickupCity ? n.bookingId : "", n.date, tripDirectionLabel(n.tripDirection)].filter(Boolean).join(" · ")}
            </span>
            <span className="block">
              {locale === "en" ? "Reason: " : "හේතුව: "}
              {n.reason}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
