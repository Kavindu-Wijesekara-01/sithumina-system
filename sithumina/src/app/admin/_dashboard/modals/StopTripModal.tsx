"use client";

import { useEffect, useState } from "react";
import { endRideAction } from "@/actions";
import { paymentEntries } from "@/lib/ledger";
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
 const [submitting, setSubmitting] = useState(false);

 useEffect(() => {
 if (!stopTripBooking) return;
 setExtraKm(stopTripBooking.extraKm ? String(stopTripBooking.extraKm) : "");
 setExtraHours(stopTripBooking.extraHours ? String(stopTripBooking.extraHours) : "");
 setExtraKmRate(stopTripBooking.extraKmRate ? String(stopTripBooking.extraKmRate) : "");
 setExtraHourRate(stopTripBooking.extraHourRate ? String(stopTripBooking.extraHourRate) : "");
 setExtraChargeNote(stopTripBooking.extraChargeNote || "");
 }, [stopTripBooking]);

 if (!stopTripBooking) return null;

 const baseTotal =
 typeof stopTripBooking.baseQuotedAmount === "number" && stopTripBooking.baseQuotedAmount > 0
 ? stopTripBooking.baseQuotedAmount
 : Number(stopTripBooking.quotedAmount) || 0;
 const alreadyPaid = paymentEntries(stopTripBooking).reduce((sum, e) => sum + e.amount, 0);
 const initialBalance = Math.max(0, baseTotal - alreadyPaid);

 const kmNum = Math.max(0, Number(extraKm) || 0);
 const hrNum = Math.max(0, Number(extraHours) || 0);
 const kmRateNum = Math.max(0, Number(extraKmRate) || 0);
 const hrRateNum = Math.max(0, Number(extraHourRate) || 0);

 const extraKmCharge = Math.round(kmNum * kmRateNum * 100) / 100;
 const extraHourCharge = Math.round(hrNum * hrRateNum * 100) / 100;
 const totalExtra = Math.round((extraKmCharge + extraHourCharge) * 100) / 100;
 const newTotal = Math.round((baseTotal + totalExtra) * 100) / 100;
 const newBalance = Math.max(0, Math.round((newTotal - alreadyPaid) * 100) / 100);

 const handleConfirmStop = async (e: React.FormEvent) => {
 e.preventDefault();
 setSubmitting(true);
 setActionLoading(stopTripBooking.id);
 try {
 const res = await endRideAction(stopTripBooking.id, {
 extraKm: kmNum,
 extraHours: hrNum,
 extraKmRate: kmRateNum,
 extraHourRate: hrRateNum,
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
 ? `Trip stopped. Moved to Completed (Pending Rs. ${newBalance.toLocaleString()}).`
 : "Trip stopped. Moved to Completed (Paid).",
 "success"
 );
 } else {
 showToast(res.error || "Failed to stop trip.", "error");
 }
 } catch {
 showToast("Error stopping trip.", "error");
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
 <h2 className="text-base font-bold">Stop Trip · {stopTripBooking.id}</h2>
 <button
 type="button"
 aria-label="Close stop trip modal"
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
 <span className="block text-gray-600">Original Total</span>
 <span className="block font-mono font-bold text-gray-900 mt-0.5">
 Rs. {baseTotal.toLocaleString()}
 </span>
 </div>
 <div className="p-2.5 rounded-md border border-gray-200 bg-white">
 <span className="block text-gray-600">Already Paid</span>
 <span className="block font-mono font-bold text-emerald-700 mt-0.5">
 Rs. {alreadyPaid.toLocaleString()}
 </span>
 </div>
 <div className="p-2.5 rounded-md border border-gray-200 bg-white">
 <span className="block text-gray-600">Current Balance</span>
 <span className="block font-mono font-bold text-amber-800 mt-0.5">
 Rs. {initialBalance.toLocaleString()}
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

 <div className="p-3.5 rounded-md bg-amber-50 border border-amber-300 text-xs flex flex-col gap-1.5">
 {totalExtra > 0 && (
 <div className="flex items-center justify-between text-amber-950">
 <span>Extra Charges Added</span>
 <strong className="font-mono">+ Rs. {totalExtra.toLocaleString()}</strong>
 </div>
 )}
 <div className="flex items-center justify-between text-gray-900 font-bold text-sm">
 <span>New Total</span>
 <span className="font-mono">Rs. {newTotal.toLocaleString()}</span>
 </div>
 <div className="flex items-center justify-between text-red-800 font-bold text-sm">
 <span>New Balance Due</span>
 <span className="font-mono">Rs. {newBalance.toLocaleString()}</span>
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
 disabled={submitting}
 className="px-5 py-2 rounded-md bg-gray-900 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
 >
 {submitting ? "Stopping..." : "Confirm Stop Trip"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
