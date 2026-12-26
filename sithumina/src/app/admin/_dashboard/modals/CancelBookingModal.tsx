"use client";

import { useState } from "react";
import type { Admin } from "../state/useAdminDashboard";

const REASONS = ["No vehicle available", "Price disagreement", "Customer cancelled", "Customer unreachable", "Duplicate booking"];

/** Asks why a booking is rejected or cancelled. The customer sees the reason. */
export default function CancelBookingModal({ admin }: { admin: Admin }) {
  const { cancelRequest, setCancelRequest } = admin;
  const [reason, setReason] = useState("");
  if (!cancelRequest) return null;

  const close = (answer: string) => {
    cancelRequest.answer(answer);
    setCancelRequest(null);
    setReason("");
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 p-4">
      <form
        role="dialog"
        aria-label="Reject Booking"
        onSubmit={(e) => {
          e.preventDefault();
          close(reason.trim());
        }}
        className="flex w-full max-w-md flex-col gap-4 rounded-lg border border-gray-300 bg-white p-5"
      >
        <h2 className="text-base font-bold text-gray-900">Reject {cancelRequest.id}</h2>
        <label className="text-sm font-medium text-gray-800">
          Reason (shown to the customer) *
          <textarea
            required
            minLength={3}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
          />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {REASONS.map((r) => (
            <button key={r} type="button" onClick={() => setReason(r)} className="cursor-pointer rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-900">
              {r}
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => close("")} className="cursor-pointer rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-900">
            Back
          </button>
          <button type="submit" disabled={reason.trim().length < 3} className="cursor-pointer rounded-md bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            Reject Booking
          </button>
        </div>
      </form>
    </div>
  );
}
