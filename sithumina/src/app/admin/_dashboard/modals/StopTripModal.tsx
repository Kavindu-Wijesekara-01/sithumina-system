"use client";

import { useEffect, useState } from "react";
import { endRideAction } from "@/actions";
import { stopRideTotals } from "@/lib/stop-ride";
import type { Admin } from "../state/useAdminDashboard";

export default function StopTripModal({ admin }: { admin: Admin }) {
 const {
 setActionLoading,
 setActiveNav,
 setAllBookingsTab,
 setBookings,
 setStopTripBooking,
 showToast,
 stopTripBooking,
 } = admin;

 const [extraKm, setExtraKm] = useState("");
 const [extraHours, setExtraHours] = useState("");
 const [extraKmRate, setExtraKmRate] = useState("");
 const [extraHourRate, setExtraHourRate] = useState("");
 const [extraChargeNote, setExtraChargeNote] = useState("");
 // The inputs last added to the total with Confirm Extra Charges
 const [confirmed, setConfirmed] = useState("");
 const [submitting, setSubmitting] = useState(false);

 useEffect(() => {
 if (!stopTripBooking) return;
 setExtraKm(stopTripBooking.extraKm ? String(stopTripBooking.extraKm) : "");
 setExtraHours(stopTripBooking.extraHours ? String(stopTripBooking.extraHours) : "");
 setExtraKmRate(stopTripBooking.extraKmRate ? String(stopTripBooking.extraKmRate) : "");
 setExtraHourRate(stopTripBooking.extraHourRate ? String(stopTripBooking.extraHourRate) : "");
 setExtraChargeNote(stopTripBooking.extraChargeNote || "");
 setConfirmed("");
 }, [stopTripBooking]);

 if (!stopTripBooking) return null;

 const entered = stopRideTotals(stopTripBooking, {
 extraKm: Number(extraKm),
 extraHours: Number(extraHours),
 extraKmRate: Number(extraKmRate),
 extraHourRate: Number(extraHourRate),
 });
 const enteredKey = [entered.extraKm, entered.extraHours, entered.extraKmRate, entered.extraHourRate].join("|");
 const hasExtras = entered.extraKm > 0 || entered.extraHours > 0;
 const missingRate =
 (entered.extraKm > 0 && entered.extraKmRate <= 0) || (entered.extraHours > 0 && entered.extraHourRate <= 0);
 const needsConfirm = hasExtras && confirmed !== enteredKey;
 // Extras count in the total only once they are confirmed
 const shown = needsConfirm ? stopRideTotals(stopTripBooking, {}) : entered;

 const handleConfirmStop = async (e: React.FormEvent) => {
 e.preventDefault();
 if (needsConfirm) return;
 setSubmitting(true);
 setActionLoading(stopTripBooking.id);
 try {
 const res = await endRideAction(stopTripBooking.id, {
 extraKm: entered.extraKm,
 extraHours: entered.extraHours,
 extraKmRate: entered.extraKmRate,
 extraHourRate: entered.extraHourRate,
 extraChargeNote: extraChargeNote.trim(),
 });
 if (res.success) {
 setBookings((prev) =>
 prev.map((item) => (item.id === stopTripBooking.id ? res.data.booking : item))
 );
 setStopTripBooking(null);
 setActiveNav("all_bookings");
 setAllBookingsTab("completed");
 showToast(
 res.data.isPaymentPending
 ? `Ride stopped. Moved to Completed (Pending Rs. ${entered.balance.toLocaleString()}).`
 : "Ride stopped. Moved to Completed (Paid).",
 "success"
 );
 } else {
 showToast(res.error || "Failed to stop ride.", "error");
 }
 } catch {
 showToast("Error stopping ride.", "error");
 } finally {
 setSubmitting(false);
 setActionLoading(null);
 }
 };

 return (
 <div
 className="fixed inset-0 z-[100000] bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
 onClick={() => setStopTripBooking(null)}
 >
 <div
 className="w-full max-w-lg bg-white rounded-lg border border-gray-300 shadow-xl overflow-hidden flex flex-col my-auto"
 onClick={(e) => e.stopPropagation()}
 >
 <div className="px-5 py-3.5 bg-gray-900 text-white flex items-center justify-between">
 <h2 className="text-base font-bold">Stop Ride · {stopTripBooking.id}</h2>
 <button
 type="button"
 aria-label="Close stop ride modal"
 onClick={() => setStopTripBooking(null)}
 className="text-gray-300 hover:text-white font-bold text-base px-2 py-0.5 cursor-pointer"
 >
 ✕
 </button>
 </div>

 <form onSubmit={handleConfirmStop} className="p-5 flex flex-col gap-4">
 <div className="p-3 rounded-md bg-gray-50 border border-gray-200 text-xs flex flex-col gap-1">
 <div className="font-bold text-gray-900">
 {stopTripBooking.customerName} ({stopTripBooking.customerPhone})
 </div>
 <div className="text-gray-700">
 {stopTripBooking.pickupCity} → {stopTripBooking.deliveryCity}
 </div>
 </div>

 <div className="grid grid-cols-3 gap-2.5 text-xs">
 <div className="p-2.5 rounded-md border border-gray-200 bg-white">
 <span className="block text-gray-600">Booking Price</span>
 <span className="block font-mono font-bold text-gray-900 mt-0.5">
 Rs. {entered.base.toLocaleString()}
 </span>
 </div>
 <div className="p-2.5 rounded-md border border-gray-200 bg-white">
 <span className="block text-gray-600">Already Paid</span>
 <span className="block font-mono font-bold text-emerald-700 mt-0.5">
 Rs. {entered.paid.toLocaleString()}
 </span>
 </div>
 <div className="p-2.5 rounded-md border border-gray-200 bg-white">
 <span className="block text-gray-600">Current Balance</span>
 <span className="block font-mono font-bold text-amber-800 mt-0.5">
 Rs. {Math.max(0, entered.base - entered.paid).toLocaleString()}
 </span>
 </div>
 </div>

 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-semibold text-gray-700 mb-1">Extra KM</label>
 <input
 type="number"
 min="0"
 step="0.1"
 value={extraKm}
 onChange={(e) => setExtraKm(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-mono text-gray-900 focus:border-gray-900 focus:outline-none"
 />
 </div>
 <div>
 <label className="block text-xs font-semibold text-gray-700 mb-1">Rate per Extra KM (LKR)</label>
 <input
 type="number"
 min="0"
 step="1"
 value={extraKmRate}
 onChange={(e) => setExtraKmRate(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-mono text-gray-900 focus:border-gray-900 focus:outline-none"
 />
 </div>
 <div>
 <label className="block text-xs font-semibold text-gray-700 mb-1">Extra Hours</label>
 <input
 type="number"
 min="0"
 step="0.5"
 value={extraHours}
 onChange={(e) => setExtraHours(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-mono text-gray-900 focus:border-gray-900 focus:outline-none"
 />
 </div>
 <div>
 <label className="block text-xs font-semibold text-gray-700 mb-1">Rate per Extra Hour (LKR)</label>
 <input
 type="number"
 min="0"
 step="1"
 value={extraHourRate}
 onChange={(e) => setExtraHourRate(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-mono text-gray-900 focus:border-gray-900 focus:outline-none"
 />
 </div>
 </div>

 <div>
 <label className="block text-xs font-semibold text-gray-700 mb-1">Extra Charge Note</label>
 <input
 type="text"
 value={extraChargeNote}
 onChange={(e) => setExtraChargeNote(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
 />
 </div>

 {hasExtras && (
 <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
 <span className="font-semibold text-gray-900">
 {missingRate ? "Enter the rate for the extra km or hours" : `Extra Charges: Rs. ${entered.extraCharge.toLocaleString()}`}
 </span>
 <button
 type="button"
 disabled={missingRate || !needsConfirm}
 onClick={() => setConfirmed(enteredKey)}
 className="px-4 py-2 rounded-md bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:cursor-default disabled:opacity-50"
 >
 {needsConfirm ? "Confirm Extra Charges" : "Added to Total"}
 </button>
 </div>
 )}

 <div className="p-3.5 rounded-md bg-amber-50 border border-amber-300 text-xs flex flex-col gap-1.5">
 {shown.extraCharge > 0 && (
 <div className="flex items-center justify-between text-amber-950">
 <span>Extra Charges Added</span>
 <strong className="font-mono">+ Rs. {shown.extraCharge.toLocaleString()}</strong>
 </div>
 )}
 <div className="flex items-center justify-between text-gray-900 font-bold text-sm">
 <span>Total Price</span>
 <span className="font-mono">Rs. {shown.total.toLocaleString()}</span>
 </div>
 <div className="flex items-center justify-between text-red-800 font-bold text-sm">
 <span>Balance Due</span>
 <span className="font-mono">Rs. {shown.balance.toLocaleString()}</span>
 </div>
 </div>

 <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-200">
 <button
 type="button"
 onClick={() => setStopTripBooking(null)}
 className="px-4 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-900 cursor-pointer"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={submitting || needsConfirm}
 className="px-5 py-2 rounded-md bg-gray-900 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
 >
 {submitting ? "Stopping..." : "Stop Ride"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
