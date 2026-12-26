"use client";

import type { Dispatch, SetStateAction } from "react";
import { stopRideTotals } from "@/lib/stop-ride";
import type { ManualBookingForm } from "../shared";

export const directTotals = (form: ManualBookingForm) =>
  stopRideTotals(
    { id: "", quotedAmount: Number(form.quotedAmount) || 0 },
    {
      extraKm: Number(form.direct?.extraKm),
      extraHours: Number(form.direct?.extraHours),
      extraKmRate: Number(form.extraKmRate),
      extraHourRate: Number(form.extraHourRate),
    }
  );

/** The extra km and hours of a ride that is already over, and its total. */
export default function DirectRideFields({ form, setForm }: {
  form: ManualBookingForm;
  setForm: Dispatch<SetStateAction<ManualBookingForm>>;
}) {
  const direct = form.direct!;
  const fare = directTotals(form);
  const paid =
    form.paymentStatusMode === "success" ? fare.total : form.paymentStatusMode === "partial" ? Number(form.advanceAmount) || 0 : 0;
  const rows: Array<[string, number]> = [
    ["Booking Price", fare.base],
    ["Extra KM Charge", fare.extraKmCharge],
    ["Extra Hour Charge", fare.extraHourCharge],
    ["Total", fare.total],
    ["Paid", paid],
    ["Balance", Math.max(0, fare.total - paid)],
  ];
  const input = (label: string, key: "extraKm" | "extraHours" | "note", step?: string) => (
    <label className={`block text-xs font-medium text-gray-700 ${step ? "" : "sm:col-span-2"}`}>
      {label}
      <input
        type={step ? "number" : "text"}
        min={step ? "0" : undefined}
        step={step}
        value={direct[key]}
        onChange={(e) => setForm((p) => ({ ...p, direct: p.direct && { ...p.direct, [key]: e.target.value } }))}
        className="mt-1 w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
      />
    </label>
  );
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {input("Extra KM", "extraKm", "0.1")}
        {input("Extra Hours", "extraHours", "0.5")}
        {input("Extra Charge Note", "note")}
      </div>
      <dl data-direct-totals className="m-0 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900">
        {rows.map(([label, value]) => (
          <div key={label} className={`flex justify-between py-0.5 ${label === "Total" ? "font-bold" : ""}`}>
            <dt>{label}</dt>
            <dd className="m-0 font-mono">Rs. {value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
