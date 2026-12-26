"use client";

import { normalizePlate } from "@/lib/phone-utils";
import { companyRiders } from "@/components/admin/UsualLorryHint";
import type { Admin } from "../state/useAdminDashboard";
import { TripDirectionSelect } from "@/components/TripDirection";
import HelpersField from "./HelpersField";
import LocationPicker from "@/components/LocationPicker";
import { drivenKm } from "@/lib/ledger";
import { bookedHours, stopRideTotals } from "@/lib/stop-ride";

const input =
 "w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-900 focus:outline-none focus:border-gray-900";

export default function EditBookingModal({ admin }: { admin: Admin }) {
 const {
 bankAccounts,
 drivers,
 editingBookingLoading,
 editingBookingModal,
 fleetVehicles,
 getOutsideDriverForPlate,
 handleSaveEditBooking,
 setEditingBookingModal,
 } = admin;

 const modal = editingBookingModal;
 const finished = modal?.booking.status === "delivered" || modal?.booking.status === "completed";
 const external = Boolean(modal?.booking.externalOwnerId);
 const fare = stopRideTotals(
 { id: modal?.id || "", quotedAmount: Number(modal?.bookingPrice) || 0 },
 finished
 ? {
 extraKm: Number(modal?.extraKm),
 extraHours: Number(modal?.extraHours),
 extraKmRate: Number(modal?.extraKmRate),
 extraHourRate: Number(modal?.extraHourRate),
 }
 : {}
 );
 const due = Math.max(0, fare.total - (Number(modal?.paidAmount) || 0));
 type TextField =
 | "customerName" | "customerPhone" | "customerIdNumber" | "rideStarted" | "rideEnded" | "extraKm" | "extraHours"
 | "extraChargeNote" | "paymentMethod" | "paymentBankUsed" | "finalPaymentMethod" | "finalPaymentBankUsed"
 | "estimatedHours" | "extraKmRate" | "extraHourRate" | "endDate" | "bookingPrice" | "paidAmount";
 const field = (key: TextField, label: string, type = "text", step?: string) => (
 <div>
 <label htmlFor={`edit-${key}`} className="block text-xs font-bold text-gray-700 mb-1">{label}</label>
 <input
 id={`edit-${key}`}
 type={type}
 min={type === "number" ? "0" : undefined}
 step={step}
 value={modal?.[key] || ""}
 onChange={(e) => setEditingBookingModal((p) => (p ? { ...p, [key]: e.target.value } : null))}
 className={input}
 />
 </div>
 );
 const methodFields = (method: "paymentMethod" | "finalPaymentMethod", bank: "paymentBankUsed" | "finalPaymentBankUsed", label: string) => {
 const saved = modal?.[bank] || "";
 const banks = bankAccounts.filter((a) => a.active).map((a) => `${a.bankName} - ${a.accountNumber} (${a.accountName})`);
 return (
 <>
 <div>
 <label htmlFor={`edit-${method}`} className="block text-xs font-bold text-gray-700 mb-1">{label}</label>
 <select
 id={`edit-${method}`}
 value={modal?.[method] || ""}
 onChange={(e) => setEditingBookingModal((p) => (p ? { ...p, [method]: e.target.value } : null))}
 className={input}
 >
 {!modal?.[method] && <option value="">Not recorded</option>}
 <option value="cash_manual">Cash</option>
 <option value="bank_transfer">Bank Transfer</option>
 {modal?.[method] === "bank_slip" && <option value="bank_slip">Bank Slip</option>}
 </select>
 </div>
 {modal?.[method] && modal[method] !== "cash_manual" && (
 <div>
 <label htmlFor={`edit-${bank}`} className="block text-xs font-bold text-gray-700 mb-1">{label} Bank</label>
 <select
 id={`edit-${bank}`}
 value={saved}
 onChange={(e) => setEditingBookingModal((p) => (p ? { ...p, [bank]: e.target.value } : null))}
 className={input}
 >
 <option value="">Not recorded</option>
 {Array.from(new Set([saved, ...banks])).filter(Boolean).map((name) => (
 <option key={name} value={name}>{name}</option>
 ))}
 </select>
 </div>
 )}
 </>
 );
 };

 return (
 <>
 {editingBookingModal && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 overflow-y-auto">
 <div className="w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-gray-300 overflow-hidden flex flex-col my-8 max-h-[90vh]">
 {/* Header */}
 <div className="px-6 py-4 bg-gray-900 text-white flex items-center justify-between shrink-0">
 <div className="flex items-center gap-2.5">
 <h3 className="text-base font-bold">
 Edit Booking · <span className="font-mono text-yellow-400">{editingBookingModal.id}</span>
 </h3>
 </div>
 <button
 type="button"
 onClick={() => setEditingBookingModal(null)}
 className="text-gray-400 hover:text-white text-lg font-bold p-1 cursor-pointer"
 >
 ✕
 </button>
 </div>
 {/* Form Body */}
 <form onSubmit={handleSaveEditBooking} className="p-6 overflow-y-auto flex flex-col gap-4 text-sm text-gray-900">
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
 {field("customerName", "Customer Name *")}
 {field("customerPhone", "Customer Phone *", "tel")}
 {field("customerIdNumber", "NIC / ID")}
 </div>
 {/* Pickup & Delivery Cities */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Pickup City *</label>
 <input
 type="text"
 required
 autoComplete="off"
 aria-label="Edit pickup location"
 value={editingBookingModal.pickupCity}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, pickupCity: e.target.value, pickupPoint: null } : null)}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-medium text-gray-900 focus:outline-none focus:border-gray-900"
 />
 <LocationPicker
 label="Pickup location"
 address={editingBookingModal.pickupCity}
 pin={editingBookingModal.pickupPoint}
 showStatus={false}
 onChange={(pin) => setEditingBookingModal((p) => p ? { ...p, pickupPoint: pin ? { ...pin, exact: true } : null } : null)}
 />
 </div>
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Delivery City *</label>
 <input
 type="text"
 required
 autoComplete="off"
 aria-label="Edit delivery destination"
 value={editingBookingModal.deliveryCity}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, deliveryCity: e.target.value, deliveryPoint: null } : null)}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-medium text-gray-900 focus:outline-none focus:border-gray-900"
 />
 <LocationPicker
 label="Delivery destination"
 address={editingBookingModal.deliveryCity}
 pin={editingBookingModal.deliveryPoint}
 showStatus={false}
 onChange={(pin) => setEditingBookingModal((p) => p ? { ...p, deliveryPoint: pin ? { ...pin, exact: true } : null } : null)}
 />
 </div>
 </div>
 <TripDirectionSelect
 name="edit-trip-direction"
 value={editingBookingModal.tripDirection}
 onChange={(tripDirection) => setEditingBookingModal((p) => p ? { ...p, tripDirection } : null)}
 />
 {/* Distance in KM (Required) & Dates */}
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center justify-between">
 <span className="text-red-700 font-bold">Distance (KM){editingBookingModal.booking.status === "pending" ? "" : " *"}</span>
 <span className="text-xs bg-amber-100 text-amber-900 font-mono px-1 rounded">
 {editingBookingModal.booking.status === "pending" ? "Optional while pending" : "Required"}
 </span>
 </label>
 <input
 type="number"
 required={editingBookingModal.booking.status !== "pending"}
 min="0.1"
 step="0.1"
 value={editingBookingModal.distanceKm}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, distanceKm: e.target.value } : null)}
 className="w-full px-3 py-2 rounded-lg border border-amber-400 bg-white font-mono font-bold text-gray-900 focus:outline-none focus:border-gray-900"
 />
 </div>
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Trip Date *</label>
 <input
 type="date"
 required
 value={editingBookingModal.date}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, date: e.target.value } : null)}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-medium text-gray-900 focus:outline-none focus:border-gray-900"
 />
 </div>
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Multi-day Journey?</label>
 <div className="flex items-center gap-2 pt-2">
 <input
 type="checkbox"
 id="editMultiDate"
 checked={Boolean(editingBookingModal.isMultiDate)}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, isMultiDate: e.target.checked } : null)}
 className="w-4 h-4 rounded text-gray-900"
 />
 <label htmlFor="editMultiDate" className="text-xs font-medium cursor-pointer">
 Multi-Day Trip
 </label>
 </div>
 </div>
 </div>
 {editingBookingModal.isMultiDate && (
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{field("endDate", "End Date", "date")}</div>
 )}
 {/* Times */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Start Time *</label>
 <input
 type="time"
 required
 value={editingBookingModal.startTime}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, startTime: e.target.value } : null)}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-mono font-semibold text-gray-900 focus:outline-none focus:border-gray-900"
 />
 </div>
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">
 End Time{editingBookingModal.booking.status === "pending" ? " (optional while pending)" : " *"}
 </label>
 <input
 type="time"
 required={editingBookingModal.booking.status !== "pending"}
 value={editingBookingModal.endTime}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, endTime: e.target.value } : null)}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-mono font-semibold text-gray-900 focus:outline-none focus:border-gray-900"
 />
 </div>
 </div>
 {/* Lorry and Rider Selection */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Assigned Lorry *</label>
 <select
 value={editingBookingModal.assignedPlate}
 onChange={(e) => {
 const selPlate = e.target.value;
 const matched = fleetVehicles.find((v) => normalizePlate(v.plate) === normalizePlate(selPlate));
 const outsideInfo = getOutsideDriverForPlate(selPlate);
 const isOut = Boolean(
 outsideInfo ||
 (matched && ((matched as any).isOutsideLorry || (matched as any).ownershipType === "outside"))
 );
 setEditingBookingModal((p) => p ? {
 ...p,
 assignedPlate: selPlate,
 assignedLorryId: matched?.id || p.assignedLorryId,
 ...(isOut && matched ? {
 assignedDriverId: matched.driverId || "",
 assignedDriverName: matched.driverName || "",
 assignedDriverPhone: matched.driverPhone || "",
 } : {}),
 } : null);
 }}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-mono font-semibold text-gray-900 focus:outline-none focus:border-gray-900"
 >
 {editingBookingModal.assignedPlate
 ? !fleetVehicles.some((v) => v.plate === editingBookingModal.assignedPlate) && (
 <option value={editingBookingModal.assignedPlate}>{editingBookingModal.assignedPlate}</option>
 )
 : <option value="">Select Lorry</option>}
 {fleetVehicles.map((v) => (
 <option key={v.id || v.plate} value={v.plate}>
 {v.plate} — {v.vehicleType}
 </option>
 ))}
 </select>
 </div>
 {/* Rider: Outside vehicle permanently locked */}
 {Boolean(
 editingBookingModal.assignedPlate &&
 (getOutsideDriverForPlate(editingBookingModal.assignedPlate) ||
 fleetVehicles.some(
 (v) =>
 normalizePlate(v.plate) === normalizePlate(editingBookingModal.assignedPlate) &&
 ((v as any).isOutsideLorry || (v as any).ownershipType === "outside")
 ))
 ) ? (() => {
 const outsideInfo = getOutsideDriverForPlate(editingBookingModal.assignedPlate);
 const displayDriverName = outsideInfo?.driverName || editingBookingModal.assignedDriverName || "Permanent Driver";
 const displayDriverId = outsideInfo?.driverId || editingBookingModal.assignedDriverId || "";
 const displayDriverPhone = outsideInfo?.driverPhone || editingBookingModal.assignedDriverPhone || "";
 return (
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center justify-between">
 <span>Assigned Rider *</span>
 <span className="text-xs font-bold text-amber-700">Assigned Driver</span>
 </label>
 <div className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-sm text-amber-950 flex items-center justify-between">
 <div className="flex items-center gap-1.5 font-bold truncate">
 <span>{displayDriverName}</span>
 {displayDriverId && (
 <span className="px-1.5 py-0.5 rounded bg-gray-900 text-yellow-400 font-mono text-xs">
 {displayDriverId}
 </span>
 )}
 </div>
 <span className="font-mono text-xs text-amber-800">
 {displayDriverPhone}
 </span>
 </div>
 </div>
 );
 })() : (
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Assigned Rider *</label>
 <select
 value={editingBookingModal.assignedDriverName}
 onChange={(e) => {
 const drv = drivers.find((d) => d.name === e.target.value);
 setEditingBookingModal((p) => p ? {
 ...p,
 assignedDriverId: drv?.driverId || "",
 assignedDriverName: drv?.name || e.target.value,
 assignedDriverPhone: drv?.phone || "",
 } : null);
 }}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-medium text-gray-900 focus:outline-none focus:border-gray-900"
 >
 <option value="">Select Rider</option>
 {companyRiders(drivers, editingBookingModal.assignedDriverName).map((d) => (
 <option key={d.id || d.driverId} value={d.name}>
 {d.name} ({d.driverId})
 </option>
 ))}
 </select>
 </div>
 )}
 </div>
 {finished && (
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 {field("rideStarted", "Ride Started", "datetime-local")}
 {field("rideEnded", "Ride Ended", "datetime-local")}
 </div>
 )}
 {/* Hours, extra km and hours */}
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
 {field("estimatedHours", "Booked Hours", "number", "0.5")}
 {!finished && field("extraKmRate", "Extra Charge / KM (LKR)", "number", "any")}
 {!finished && field("extraHourRate", "Extra Charge / Hour (LKR)", "number", "any")}
 {finished && (
 <>
 <div>
 <span className="block text-xs font-bold text-gray-700 mb-1">Total KM</span>
 <div className="px-3 py-2 rounded-lg bg-gray-200 font-semibold">
 {drivenKm({
 distanceKm: Number(editingBookingModal.distanceKm),
 extraKm: fare.extraKm,
 actualDistanceKm:
 Number(editingBookingModal.distanceKm) === (editingBookingModal.booking.distanceKm || 0) &&
 fare.extraKm === (editingBookingModal.booking.extraKm || 0)
 ? editingBookingModal.booking.actualDistanceKm
 : undefined,
 })} km
 </div>
 </div>
 <div>
 <span className="block text-xs font-bold text-gray-700 mb-1">Total Hours</span>
 <div className="px-3 py-2 rounded-lg bg-gray-200 font-semibold">
 {(() => {
 const hours = bookedHours({
 estimatedHours: Number(editingBookingModal.estimatedHours),
 date: editingBookingModal.date,
 dates: editingBookingModal.isMultiDate && editingBookingModal.endDate ? [editingBookingModal.date, editingBookingModal.endDate] : undefined,
 startTime: editingBookingModal.startTime,
 endTime: editingBookingModal.endTime,
 });
 return hours ? `${Math.round((hours + fare.extraHours) * 100) / 100} h` : "-";
 })()}
 </div>
 </div>
 {field("extraKm", "Extra KM", "number", "0.1")}
 {field("extraKmRate", "Charge per Extra KM (LKR)", "number", "any")}
 <div>
 <span className="block text-xs font-bold text-gray-700 mb-1">Extra KM Charge</span>
 <div className="px-3 py-2 rounded-lg bg-gray-200 font-semibold">Rs. {fare.extraKmCharge.toLocaleString()}</div>
 </div>
 {field("extraHours", "Extra Hours", "number", "0.5")}
 {field("extraHourRate", "Charge per Extra Hour (LKR)", "number", "any")}
 <div>
 <span className="block text-xs font-bold text-gray-700 mb-1">Extra Hour Charge</span>
 <div className="px-3 py-2 rounded-lg bg-gray-200 font-semibold">Rs. {fare.extraHourCharge.toLocaleString()}</div>
 </div>
 <div className="sm:col-span-3">{field("extraChargeNote", "Extra Charge Note")}</div>
 </>
 )}
 </div>
 {/* Price and payment */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
 {field("bookingPrice", "Booking Price (LKR)", "number", "any")}
 {finished && (
 <div>
 <span className="block text-xs font-bold text-gray-700 mb-1">Total Price</span>
 <div data-testid="edit-total" className="px-3 py-2 rounded-lg bg-gray-200 font-semibold">Rs. {fare.total.toLocaleString()}</div>
 </div>
 )}
 {!external && field("paidAmount", "Paid (LKR)", "number", "any")}
 {!external && (
 <div>
 <span className="block text-xs font-bold text-gray-700 mb-1">Pending</span>
 <div className="px-3 py-2 rounded-lg bg-gray-200 font-semibold">Rs. {due.toLocaleString()}</div>
 </div>
 )}
 {finished && !external && methodFields("paymentMethod", "paymentBankUsed", "Payment Method")}
 {finished && !external && Boolean(editingBookingModal.booking.finalPaymentAt) &&
 methodFields("finalPaymentMethod", "finalPaymentBankUsed", "Balance Payment Method")}
 </div>
 {/* Cargo Nature & Notes */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Nature of Goods</label>
 <input
 type="text"
 value={editingBookingModal.cargoNature}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, cargoNature: e.target.value } : null)}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-900 focus:outline-none"
 />
 </div>
 <div>
 <label className="block text-xs font-bold text-gray-700 mb-1">Additional Notes</label>
 <input
 type="text"
 value={editingBookingModal.packageDetails}
 onChange={(e) => setEditingBookingModal((p) => p ? { ...p, packageDetails: e.target.value } : null)}
 className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-900 focus:outline-none"
 />
 </div>
 </div>
 <HelpersField
 needed={editingBookingModal.helpersNeeded}
 count={editingBookingModal.helpersCount}
 label="text-xs font-bold text-gray-700"
 onChange={(next) => setEditingBookingModal((p) => (p ? { ...p, ...next } : null))}
 />
 {/* Actions */}
 <div className="pt-3 border-t border-gray-200 flex items-center justify-end gap-3 shrink-0">
 <button
 type="button"
 onClick={() => setEditingBookingModal(null)}
 className="px-4 py-2 rounded-xl text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 cursor-pointer"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={editingBookingLoading}
 className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gray-900 hover:bg-black cursor-pointer disabled:opacity-50"
 >
 {editingBookingLoading ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
