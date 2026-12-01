import React from "react";
import { primaryBookingOf, sharedLoadLabel, type SharedLoadFields } from "@/lib/shared-load";

/** For office and driver screens: this load was added to a running primary trip. */
export function SharedLoadBadge({ booking }: { booking: SharedLoadFields }) {
  const primary = primaryBookingOf(booking);
  if (!primary) return null;
  return (
    <span className="inline-block w-fit rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800">
      {sharedLoadLabel(primary)}
    </span>
  );
}
