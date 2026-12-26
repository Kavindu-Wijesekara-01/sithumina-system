"use client";

import { useEffect, useRef } from "react";
import BookingReports from "@/components/admin/BookingReports";
import RemovedBookingsTable from "../bookings/RemovedBookingsTable";
import type { Admin } from "../state/useAdminDashboard";

export default function TripBookingsSection({ admin }: { admin: Admin }) {
 const {
 activeNav,
 allBookingsTab,
 bookings,
 clockTick,
 completedBookings,
 completedFilter,
 filteredRemovedBookings,
 removedBookings,
 removedSearch,
 setCompletedFilter,
 setRemovedSearch,
 completedDateFrom,
 completedDateTo,
 completedPaymentMethodFilter,
 completedSearch,
 completedStats,
 drivers,
 exportCompletedBookingsToCSV,
 fleetVehicles,
 filteredCompletedBookings,
 filteredOngoingBookings,
 filteredPendingPaymentBookings,
 loadOlderBookings,
 loadingBookings,
 olderBookings,
 ongoingBookings,
 ongoingSearch,
 outsideEmployees,
 pendingPaymentBookings,
 renderBookingDispatchCard,
 setAllBookingsTab,
 setCompletedDateFrom,
 setCompletedDateTo,
 setCompletedPaymentMethodFilter,
 setCompletedSearch,
 setOngoingSearch,
 showToast,
 } = admin;

 // Only recent bookings are loaded at first; a search has to cover all of them
 const searching = (allBookingsTab === "completed" || allBookingsTab === "pending_payment") && completedSearch.trim().length > 1;
 // A customer's record also needs every booking
 const needsAll = activeNav === "customers" || (activeNav === "all_bookings" && searching);
 const olderFailed = useRef(false);
 useEffect(() => {
 if (!needsAll) {
 olderFailed.current = false;
 return;
 }
 if (loadingBookings || olderBookings !== "more" || olderFailed.current) return;
 const timer = setTimeout(async () => {
 if (!olderFailed.current) olderFailed.current = !(await loadOlderBookings());
 }, 400);
 return () => clearTimeout(timer);
 }, [needsAll, loadingBookings, olderBookings, loadOlderBookings]);

 const totalCompletedCount = completedBookings.length + pendingPaymentBookings.length;

 return (
 <>
 {activeNav === "all_bookings" && (
 <div className="flex flex-col gap-4">
 {/* Navigation Tabs: Ongoing, Completed (Paid & Pending), Reports */}
 <div className="bg-white border border-gray-300 rounded-xl p-1.5 flex flex-wrap items-center gap-2">
 <button
 type="button"
 onClick={() => setAllBookingsTab("ongoing")}
 className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
 allBookingsTab === "ongoing"
 ? "bg-emerald-600 text-white"
 : "text-emerald-900 hover:bg-emerald-50"
 }`}
 >
 <span>Ongoing Bookings</span>
 <span
 className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
 allBookingsTab === "ongoing" ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"
 }`}
 >
 {ongoingBookings.length}
 </span>
 </button>
 <button
 type="button"
 onClick={() => setAllBookingsTab("completed")}
 className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
 allBookingsTab === "completed" || allBookingsTab === "pending_payment"
 ? "bg-blue-600 text-white"
 : "text-blue-900 hover:bg-blue-50"
 }`}
 >
 <span>Completed Bookings</span>
 <span
 className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
 allBookingsTab === "completed" || allBookingsTab === "pending_payment"
 ? "bg-white/20 text-white"
 : "bg-blue-100 text-blue-900"
 }`}
 >
 {totalCompletedCount}
 </span>
 </button>
 <button
 type="button"
 onClick={() => setAllBookingsTab("removed")}
 className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
 allBookingsTab === "removed"
 ? "bg-gray-900 text-white"
 : "text-gray-800 hover:bg-gray-100"
 }`}
 >
 <span>Deleted Bookings</span>
 <span
 className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
 allBookingsTab === "removed" ? "bg-white/20 text-white" : "bg-gray-100 text-gray-800"
 }`}
 >
 {removedBookings.length}
 </span>
 </button>
 <button
 type="button"
 onClick={() => setAllBookingsTab("reports")}
 className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
 allBookingsTab === "reports"
 ? "bg-gray-900 text-white"
 : "text-gray-800 hover:bg-gray-100"
 }`}
 >
 <span>Reports</span>
 </button>
 </div>

 {/* TAB 1: ONGOING BOOKINGS */}
 {allBookingsTab === "ongoing" && (
 <div className="flex flex-col gap-4">
 <div className="bg-white border border-gray-300 rounded-lg p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
 <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
 <span>Ongoing Bookings</span>
 <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-mono font-bold">
 {ongoingBookings.length}
 </span>
 </h2>
 <div className="flex items-center gap-2">
 <label htmlFor="ongoing-search-input" className="text-xs font-semibold text-gray-700">
 Search
 </label>
 <input
 id="ongoing-search-input"
 type="text"
 aria-label="Search ongoing bookings"
 value={ongoingSearch}
 onChange={(e) => setOngoingSearch(e.target.value)}
 className="px-3 py-1.5 rounded-md border border-gray-300 bg-white text-xs text-gray-900 focus:outline-none focus:border-gray-900 w-64 max-w-full"
 />
 {ongoingSearch && (
 <button
 type="button"
 onClick={() => setOngoingSearch("")}
 className="px-2 py-1.5 text-xs text-gray-500 hover:text-gray-900 font-bold cursor-pointer"
 >
 ✕
 </button>
 )}
 </div>
 </div>

 <div className="flex flex-col gap-3">
 {loadingBookings ? (
 <div className="p-8 text-center bg-white border border-gray-300 rounded-lg text-sm text-gray-500 font-medium">
 Loading bookings...
 </div>
 ) : filteredOngoingBookings.length === 0 ? (
 <div className="p-8 text-center bg-white border border-gray-300 rounded-lg text-sm text-gray-500">
 {ongoingSearch.trim() ? "No matching bookings." : "No ongoing bookings."}
 </div>
 ) : (
 filteredOngoingBookings.map((b) => renderBookingDispatchCard(b, "ongoing"))
 )}
 </div>
 </div>
 )}

 {/* TAB 2: COMPLETED BOOKINGS (PAID & PENDING CLEARLY SEPARATED) */}
 {(allBookingsTab === "completed" || allBookingsTab === "pending_payment") && (
 <div className="flex flex-col gap-4">
 <div className="bg-white border border-gray-300 rounded-lg p-3.5 sm:p-4 flex flex-col gap-3">
 <div className="flex flex-wrap items-center justify-between gap-3">
 <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
 <span>Completed Bookings</span>
 <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-xs font-mono font-bold">
 {totalCompletedCount}
 </span>
 </h2>
 <div className="flex flex-wrap items-center gap-1.5">
 <button
 type="button"
 onClick={() => setCompletedFilter("all")}
 className={`px-3 py-1.5 rounded-md border text-xs font-bold cursor-pointer ${
 completedFilter === "all"
 ? "bg-gray-900 text-white border-gray-900"
 : "bg-white text-gray-700 border-gray-300"
 }`}
 >
 All ({totalCompletedCount})
 </button>
 <button
 type="button"
 onClick={() => setCompletedFilter("pending")}
 className={`px-3 py-1.5 rounded-md border text-xs font-bold cursor-pointer ${
 completedFilter === "pending"
 ? "bg-amber-600 text-white border-amber-600"
 : "bg-white text-amber-900 border-amber-300"
 }`}
 >
 Pending ({pendingPaymentBookings.length})
 </button>
 <button
 type="button"
 onClick={() => setCompletedFilter("paid")}
 className={`px-3 py-1.5 rounded-md border text-xs font-bold cursor-pointer ${
 completedFilter === "paid"
 ? "bg-emerald-600 text-white border-emerald-600"
 : "bg-white text-emerald-900 border-emerald-300"
 }`}
 >
 Paid ({completedBookings.length})
 </button>
 </div>
 </div>

 {/* Summary Cards */}
 <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
 <div className="bg-white border border-gray-200 rounded-lg p-3">
 <span className="text-xs font-bold text-gray-500 block">Paid Bookings</span>
 <span className="text-lg font-semibold text-emerald-700 font-mono">{completedStats.totalCount}</span>
 </div>
 <div className="bg-white border border-amber-300 rounded-lg p-3 bg-amber-50/40">
 <span className="text-xs font-bold text-amber-900 block">Pending Bookings</span>
 <span className="text-lg font-semibold text-amber-800 font-mono">{pendingPaymentBookings.length}</span>
 </div>
 <div className="bg-white border border-gray-200 rounded-lg p-3">
 <span className="text-xs font-bold text-gray-500 block">Total Distance (KM)</span>
 <span className="text-lg font-semibold text-gray-900 font-mono">{completedStats.totalKm.toLocaleString()} km</span>
 </div>
 <div className="bg-white border border-gray-200 rounded-lg p-3">
 <span className="text-xs font-bold text-gray-500 block">Collected Revenue</span>
 <span className="text-lg font-semibold text-blue-900 font-mono">Rs. {completedStats.totalRevenue.toLocaleString()}</span>
 </div>
 </div>

 {/* Filters */}
 <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
 <div className="flex flex-wrap items-center gap-2">
 <label htmlFor="completed-search-input" className="text-xs font-semibold text-gray-700">
 Search
 </label>
 <input
 id="completed-search-input"
 type="text"
 aria-label="Search completed bookings"
 value={completedSearch}
 onChange={(e) => setCompletedSearch(e.target.value)}
 className="px-3 py-1.5 rounded-md border border-gray-300 bg-white text-xs text-gray-900 focus:outline-none focus:border-gray-900 w-72 max-w-full"
 />
 <select
 aria-label="Filter by payment method"
 value={completedPaymentMethodFilter}
 onChange={(e) => setCompletedPaymentMethodFilter(e.target.value)}
 className="px-2.5 py-1.5 rounded-md border border-gray-300 bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-gray-900"
 >
 <option value="all">All Payment Methods</option>
 <option value="cash_manual">Cash</option>
 <option value="bank_transfer">Bank Transfer</option>
 <option value="online">Online</option>
 </select>
 <input
 type="date"
 aria-label="Completed from date"
 value={completedDateFrom}
 onChange={(e) => setCompletedDateFrom(e.target.value)}
 className="px-2 py-1 rounded border border-gray-300 bg-white font-mono text-gray-900 text-xs focus:border-gray-900 focus:outline-none"
 />
 <span className="text-gray-400 font-bold">–</span>
 <input
 type="date"
 aria-label="Completed to date"
 value={completedDateTo}
 onChange={(e) => setCompletedDateTo(e.target.value)}
 className="px-2 py-1 rounded border border-gray-300 bg-white font-mono text-gray-900 text-xs focus:border-gray-900 focus:outline-none"
 />
 {(completedDateFrom || completedDateTo || completedSearch || completedPaymentMethodFilter !== "all") && (
 <button
 type="button"
 onClick={() => {
 setCompletedDateFrom("");
 setCompletedDateTo("");
 setCompletedSearch("");
 setCompletedPaymentMethodFilter("all");
 }}
 className="px-2 py-1 rounded border border-gray-300 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold cursor-pointer"
 >
 ✕ Clear
 </button>
 )}
 </div>
 <button
 type="button"
 onClick={exportCompletedBookingsToCSV}
 className="px-3 py-1.5 rounded-lg border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
 >
 Export CSV
 </button>
 </div>
 </div>

 {searching && olderBookings === "loading" && (
 <p role="status" className="px-1 text-xs font-semibold text-gray-600">Searching older bookings...</p>
 )}

 {/* Section A: Completed - Pending Payment */}
 {(completedFilter === "all" || completedFilter === "pending") && (
 <div className="flex flex-col gap-2.5">
 <div className="flex items-center gap-2 px-1">
 <h3 className="text-sm font-bold text-amber-900">Pending Payment</h3>
 <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-mono font-bold">
 {filteredPendingPaymentBookings.length}
 </span>
 </div>
 {filteredPendingPaymentBookings.length === 0 ? (
 <div className="p-5 text-center bg-white border border-gray-200 rounded-lg text-xs text-gray-500">
 No pending payment bookings.
 </div>
 ) : (
 filteredPendingPaymentBookings.map((b) => renderBookingDispatchCard(b, "pending_payment"))
 )}
 </div>
 )}

 {/* Section B: Completed - Paid */}
 {(completedFilter === "all" || completedFilter === "paid") && (
 <div className="flex flex-col gap-2.5">
 <div className="flex items-center gap-2 px-1">
 <h3 className="text-sm font-bold text-emerald-900">Paid</h3>
 <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-xs font-mono font-bold">
 {filteredCompletedBookings.length}
 </span>
 </div>
 {loadingBookings ? (
 <div className="p-6 text-center bg-white border border-gray-300 rounded-lg text-sm text-gray-500">
 Loading completed bookings...
 </div>
 ) : filteredCompletedBookings.length === 0 ? (
 <div className="p-5 text-center bg-white border border-gray-200 rounded-lg text-xs text-gray-500">
 No paid completed bookings.
 </div>
 ) : (
 <>
 {filteredCompletedBookings.map((b) => renderBookingDispatchCard(b, "completed"))}
 {olderBookings !== "end" && (
 <button
 type="button"
 disabled={olderBookings === "loading"}
 onClick={loadOlderBookings}
 className="mt-2 self-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm disabled:opacity-50 cursor-pointer"
 >
 {olderBookings === "loading" ? "Loading..." : "Load older bookings"}
 </button>
 )}
 </>
 )}
 </div>
 )}
 </div>
 )}

 {/* TAB: CANCELLED AND DELETED BOOKINGS */}
 {allBookingsTab === "removed" && (
 <div className="flex flex-col gap-3">
 <div className="flex items-center gap-2">
 <label htmlFor="removed-search-input" className="text-xs font-semibold text-gray-700">
 Search
 </label>
 <input
 id="removed-search-input"
 type="text"
 value={removedSearch}
 onChange={(e) => setRemovedSearch(e.target.value)}
 className="w-72 max-w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 focus:border-gray-900 focus:outline-none"
 />
 {removedSearch && (
 <button
 type="button"
 aria-label="Clear search"
 onClick={() => setRemovedSearch("")}
 className="cursor-pointer px-2 py-1.5 text-xs font-bold text-gray-500 hover:text-gray-900"
 >
 ✕
 </button>
 )}
 </div>
 {filteredRemovedBookings.length === 0 ? (
 <div className="rounded-lg border border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
 {removedSearch.trim() ? "No matching bookings." : "No deleted bookings."}
 </div>
 ) : (
 <RemovedBookingsTable rows={filteredRemovedBookings} link={false} />
 )}
 </div>
 )}

 {/* TAB 3: REPORTS */}
 {allBookingsTab === "reports" && (
            <BookingReports
              bookings={bookings}
              drivers={drivers}
              vehicles={fleetVehicles}
              owners={outsideEmployees}
              now={clockTick}
              showToast={showToast}
            />
          )}
        </div>
      )}
    </>
  );
}
