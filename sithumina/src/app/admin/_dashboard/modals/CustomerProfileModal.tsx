"use client";

import { useMemo, useState } from "react";
import { phonesMatch } from "@/lib/phone-utils";
import { outstandingAmount, paymentEntries, todayYmd } from "@/lib/ledger";
import PieChart from "@/components/admin/PieChart";
import BookingLink from "@/components/admin/BookingLink";
import RemovedBookingsTable from "../bookings/RemovedBookingsTable";
import type { Admin } from "../state/useAdminDashboard";

export default function CustomerProfileModal({ admin }: { admin: Admin }) {
 const { bookings, customerProfileTarget, removedBookings, setCustomerProfileTarget } = admin;
 const [filterMode, setFilterMode] = useState<"year" | "range">("year");
 const currentYear = todayYmd().slice(0, 4);
 const [selectedYear, setSelectedYear] = useState<string>(currentYear);
 const [dateFrom, setDateFrom] = useState<string>("");
 const [dateTo, setDateTo] = useState<string>("");

 const customerBookings = useMemo(() => {
 if (!customerProfileTarget) return [];
 return bookings
 .filter(
 (b) =>
 b.status !== "cancelled" &&
 phonesMatch(b.customerPhone, customerProfileTarget.phone)
 )
 .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
 }, [bookings, customerProfileTarget]);

 const removed = removedBookings.filter((r) => customerProfileTarget && phonesMatch(r.customerPhone, customerProfileTarget.phone));

 const availableYears = useMemo(() => {
 const years = new Set<string>([currentYear]);
 for (const b of customerBookings) {
 const d = b.date || (b.createdAt ? todayYmd(b.createdAt) : "");
 if (d && d.length >= 4) years.add(d.slice(0, 4));
 }
 return Array.from(years).sort((a, b) => b.localeCompare(a));
 }, [customerBookings, currentYear]);

 const overallStats = useMemo(() => {
 let totalOrders = customerBookings.length;
 let unpaidOrders = 0;
 let totalPending = 0;
 for (const b of customerBookings) {
 const due = outstandingAmount(b);
 if (due > 0) {
 unpaidOrders += 1;
 totalPending += due;
 }
 }
 return { totalOrders, unpaidOrders, totalPending };
 }, [customerBookings]);

 const filteredBookings = useMemo(() => {
 return customerBookings.filter((b) => {
 const day = b.date || (b.createdAt ? todayYmd(b.createdAt) : "");
 if (!day) return false;
 if (filterMode === "year") {
 if (selectedYear === "all") return true;
 return day.startsWith(selectedYear);
 }
 if (dateFrom && day < dateFrom) return false;
 if (dateTo && day > dateTo) return false;
 return true;
 });
 }, [customerBookings, filterMode, selectedYear, dateFrom, dateTo]);

 const periodStats = useMemo(() => {
 let totalFare = 0;
 let totalPaid = 0;
 let totalPending = 0;
 for (const b of filteredBookings) {
 const fare = Number(b.quotedAmount) || 0;
 const paid = paymentEntries(b).reduce((s, e) => s + e.amount, 0);
 const due = outstandingAmount(b);
 totalFare += fare;
 totalPaid += paid;
 totalPending += due;
 }
 return {
 count: filteredBookings.length,
 totalFare,
 totalPaid,
 totalPending,
 };
 }, [filteredBookings]);

 if (!customerProfileTarget) return null;

 return (
 <div
 className="fixed inset-0 z-[100000] bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
 onClick={() => setCustomerProfileTarget(null)}
 >
 <div
 className="w-full max-w-4xl bg-white rounded-lg border border-gray-300 shadow-xl overflow-hidden flex flex-col my-auto max-h-[90vh]"
 onClick={(e) => e.stopPropagation()}
 >
 <div className="px-5 py-3.5 bg-gray-900 text-white flex items-center justify-between shrink-0">
 <div className="flex items-center gap-3">
 <h2 className="text-base font-bold">{customerProfileTarget.name}</h2>
 <span className="text-xs font-mono text-gray-300">{customerProfileTarget.phone}</span>
 {customerProfileTarget.idNumber && (
 <span className="text-xs font-mono px-2 py-0.5 rounded bg-white/10 text-amber-300">
 {customerProfileTarget.idNumber}
 </span>
 )}
 </div>
 <button
 type="button"
 aria-label="Close customer profile"
 onClick={() => setCustomerProfileTarget(null)}
 className="text-gray-300 hover:text-white font-bold text-base px-2 py-0.5 cursor-pointer"
 >
 ✕
 </button>
 </div>

 <div className="p-5 overflow-y-auto flex flex-col gap-4">
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
 <div className="p-3.5 rounded-lg border border-gray-200 bg-gray-50">
 <span className="block text-xs font-semibold text-gray-600">Total Orders</span>
 <span className="block text-xl font-bold font-mono text-gray-900 mt-1">
 {overallStats.totalOrders}
 </span>
 </div>
 <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50">
 <span className="block text-xs font-semibold text-amber-900">Pending Orders</span>
 <span className="block text-xl font-bold font-mono text-amber-950 mt-1">
 {overallStats.unpaidOrders}
 </span>
 </div>
 <div className="p-3.5 rounded-lg border border-red-300 bg-red-50">
 <span className="block text-xs font-semibold text-red-900">Pending Balance</span>
 <span className="block text-xl font-bold font-mono text-red-700 mt-1">
 Rs. {overallStats.totalPending.toLocaleString()}
 </span>
 </div>
 </div>

 <div className="p-4 rounded-lg border border-gray-200 bg-white flex flex-col gap-3">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <span className="text-sm font-bold text-gray-900">Revenue Breakdown</span>
 <div className="flex flex-wrap items-center gap-2">
 <button
 type="button"
 onClick={() => setFilterMode("year")}
 className={`px-3 py-1 rounded-md border text-xs font-semibold cursor-pointer ${
 filterMode === "year"
 ? "bg-gray-900 text-white border-gray-900"
 : "bg-white text-gray-700 border-gray-300"
 }`}
 >
 Yearly
 </button>
 <button
 type="button"
 onClick={() => setFilterMode("range")}
 className={`px-3 py-1 rounded-md border text-xs font-semibold cursor-pointer ${
 filterMode === "range"
 ? "bg-gray-900 text-white border-gray-900"
 : "bg-white text-gray-700 border-gray-300"
 }`}
 >
 Date Range
 </button>
 </div>
 </div>

 {filterMode === "year" ? (
 <div className="flex items-center gap-2">
 <label className="text-xs font-semibold text-gray-700">Year</label>
 <select
 value={selectedYear}
 onChange={(e) => setSelectedYear(e.target.value)}
 className="px-2.5 py-1.5 rounded-md border border-gray-300 bg-white text-xs font-semibold text-gray-900"
 >
 <option value="all">All Years</option>
 {availableYears.map((yr) => (
 <option key={yr} value={yr}>
 {yr}
 </option>
 ))}
 </select>
 </div>
 ) : (
 <div className="flex flex-wrap items-center gap-2">
 <label className="text-xs font-semibold text-gray-700">From</label>
 <input
 type="date"
 value={dateFrom}
 onChange={(e) => setDateFrom(e.target.value)}
 className="px-2.5 py-1 rounded-md border border-gray-300 bg-white text-xs font-mono text-gray-900"
 />
 <label className="text-xs font-semibold text-gray-700">To</label>
 <input
 type="date"
 value={dateTo}
 onChange={(e) => setDateTo(e.target.value)}
 className="px-2.5 py-1 rounded-md border border-gray-300 bg-white text-xs font-mono text-gray-900"
 />
 </div>
 )}

 <div className="pt-2 border-t border-gray-100 flex flex-col gap-3">
 <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-gray-700">
 <span>
 Orders: <strong className="font-mono text-gray-900">{periodStats.count}</strong>
 </span>
 <span>
 Total: <strong className="font-mono text-gray-900">Rs. {periodStats.totalFare.toLocaleString()}</strong>
 </span>
 <span>
 Paid: <strong className="font-mono text-emerald-700">Rs. {periodStats.totalPaid.toLocaleString()}</strong>
 </span>
 <span>
 Pending: <strong className="font-mono text-red-700">Rs. {periodStats.totalPending.toLocaleString()}</strong>
 </span>
 </div>

 <PieChart
 size={150}
 emptyText="No revenue in selected period"
 slices={[
 { label: "Paid Revenue", value: periodStats.totalPaid, color: "#059669" },
 { label: "Pending Balance", value: periodStats.totalPending, color: "#DC2626" },
 ]}
 />
 </div>
 </div>

 <div className="shrink-0 border border-gray-200 rounded-lg overflow-hidden">
 <div className="px-3.5 py-2 bg-gray-100 border-b border-gray-200 text-xs font-bold text-gray-800">
 Orders ({filteredBookings.length})
 </div>
 {filteredBookings.length === 0 ? (
 <div className="p-4 text-center text-xs text-gray-500">No orders in this period.</div>
 ) : (
 <div className="overflow-x-auto max-h-56 overflow-y-auto">
 <table className="w-full text-left text-xs border-collapse">
 <thead className="bg-gray-50 border-b border-gray-200 text-gray-700">
 <tr>
 <th className="px-3 py-2 font-semibold">ID</th>
 <th className="px-3 py-2 font-semibold">Date</th>
 <th className="px-3 py-2 font-semibold">Route</th>
 <th className="px-3 py-2 font-semibold text-right">Total</th>
 <th className="px-3 py-2 font-semibold text-right">Pending</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-gray-100">
 {filteredBookings.map((b) => {
 const due = outstandingAmount(b);
 return (
 <tr key={b.id}>
 <td className="px-3 py-2 font-bold text-gray-900"><BookingLink id={b.id} /></td>
 <td className="px-3 py-2 font-mono text-gray-700">{b.date || "—"}</td>
 <td className="px-3 py-2 text-gray-800">
 {b.pickupCity} → {b.deliveryCity}
 </td>
 <td className="px-3 py-2 font-mono text-right text-gray-900">
 Rs. {(Number(b.quotedAmount) || 0).toLocaleString()}
 </td>
 <td className={`px-3 py-2 font-mono text-right font-bold ${due > 0 ? "text-red-700" : "text-emerald-700"}`}>
 {due > 0 ? `Rs. ${due.toLocaleString()}` : "Paid"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
{removed.length > 0 && (
 <div className="flex shrink-0 flex-col gap-2">
 <h3 className="text-xs font-bold text-gray-800">Deleted Bookings ({removed.length})</h3>
 <RemovedBookingsTable rows={removed} customer={false} />
 </div>
 )}
        </div>
      </div>
    </div>
  );
}
