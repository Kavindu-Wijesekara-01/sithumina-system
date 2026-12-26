"use client";

import { createContext, useContext } from "react";

/** Goes to the booking in the list that holds it, with its details open. */
export const OpenBooking = createContext<((id: string) => void) | null>(null);

/** A booking number. Every place that shows one uses this. */
export default function BookingLink({ id, className = "" }: { id: string; className?: string }) {
  const open = useContext(OpenBooking);
  if (!open || !id) return <span className={`font-mono ${className}`}>{id}</span>;
  return (
    <button
      type="button"
      data-booking-link={id}
      onClick={() => open(id)}
      className={`cursor-pointer text-left font-mono underline decoration-gray-300 underline-offset-2 ${className}`}
    >
      {id}
    </button>
  );
}
