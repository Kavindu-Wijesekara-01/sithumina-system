"use client";

import { useState } from "react";
import EntityReport from "@/components/admin/EntityReport";
import FuelReport from "@/components/admin/FuelReport";
import RevenuePanel from "@/components/admin/RevenuePanel";
import type { PeriodValue } from "@/components/admin/ui";
import type { EntityKind } from "@/lib/revenue-breakdown";
import type { Admin } from "../state/useAdminDashboard";
import TripBookingsSection from "../sections/TripBookingsSection";
import ComplaintsSection from "../sections/ComplaintsSection";
import InquiriesSection from "../sections/InquiriesSection";
import CustomersSection from "../sections/CustomersSection";
import FuelSection from "../sections/FuelSection";
import FleetSection from "../sections/FleetSection";
import VehicleMaintenanceSection from "../sections/VehicleMaintenanceSection";
import IndividualBookingsSection from "../sections/IndividualBookingsSection";
import OnlineBookingsSection from "../sections/OnlineBookingsSection";
import ExternalOwnersSection from "../sections/ExternalOwnersSection";
import OverviewSection from "../sections/OverviewSection";
import RidersSection from "../sections/RidersSection";
import SettingsSection from "../sections/SettingsSection";
import TopupSlipsSection from "../sections/TopupSlipsSection";
import RegistrationsSection from "../sections/RegistrationsSection";

/** The sections with a Report tab beside their usual page. */
const REPORT_TABS: Record<string, { list: string; kind?: EntityKind }> = {
  customers: { list: "Customers", kind: "customer" },
  fleet: { list: "Lorries", kind: "lorry" },
  riders: { list: "Riders", kind: "rider" },
  fuel: { list: "Fuel Records" },
};
const SECTION_OF = { customer: "customers", lorry: "fleet", rider: "riders" } as const;

export default function ContentView({ admin }: { admin: Admin }) {
 const {
 activeNav,
 allBookingsTab,
 bookings,
 drivers,
 individualBookings,
 loadingBookings,
 openAssignModal,
 outsideEmployees,
 pendingOnlineCount,
 setActiveNav,
 setStatusFilter,
 slipReviewCount,
 totalPendingCount,
 } = admin;

 // Every report shows the same days, so a name can be followed from one to the next
 const [range, setRange] = useState<PeriodValue>({ period: "month", from: "", to: "" });
 const [reportOn, setReportOn] = useState<Record<string, boolean>>({});
 const [picked, setPicked] = useState<Record<EntityKind, string>>({ customer: "", lorry: "", rider: "" });
 const tab = REPORT_TABS[activeNav];
 const showReport = Boolean(tab && reportOn[activeNav]);
 const source = { bookings, owners: outsideEmployees, drivers };
 const openEntity = (kind: EntityKind, key: string) => {
 setPicked((p) => ({ ...p, [kind]: key }));
 setReportOn((r) => ({ ...r, [SECTION_OF[kind]]: true }));
 setActiveNav(SECTION_OF[kind]);
 window.scrollTo({ top: 0 });
 };

 return (
 <main
 className={`p-4 sm:p-6 lg:p-8 flex flex-col gap-6 w-full mx-auto ${
 // The report and revenue tables need the extra width
 activeNav === "revenue" || showReport || (activeNav === "all_bookings" && allBookingsTab === "reports") ? "max-w-[110rem]" : "max-w-7xl"
 }`}
 >
 {/* ========================================================= */}
 {/* HIGH-VISIBILITY ALERT BANNER FOR NEW BOOKINGS */}
 {/* ========================================================= */}
 {!loadingBookings && totalPendingCount > 0 && (
 <div className="px-4 py-3.5 rounded-lg bg-white border border-gray-300 flex flex-wrap items-center justify-between gap-3">
 <h3 className="text-sm font-bold text-gray-900">
 Action Required ({totalPendingCount} Pending)
 </h3>
 <div className="flex flex-wrap items-center gap-2">
 {slipReviewCount > 0 && (
 <button
 onClick={() => {
 setActiveNav("individual_bookings");
 setStatusFilter("payment_submitted");
 }}
 className="px-3.5 py-2 rounded-md bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 cursor-pointer"
 >
 Review Payment Slips ({slipReviewCount})
 </button>
 )}
 {individualBookings.filter((b) => b.status === "pending").length > 0 && (
 <button
 onClick={() => {
 setActiveNav("individual_bookings");
 setStatusFilter("pending");
 }}
 className="px-3.5 py-2 rounded-md border border-gray-300 bg-white text-gray-900 text-sm font-semibold hover:bg-gray-50 cursor-pointer"
 >
 Pending Quotes ({individualBookings.filter((b) => b.status === "pending").length})
 </button>
 )}
 {pendingOnlineCount > 0 && (
 <button
 onClick={() => {
 setActiveNav("all_bookings");
 }}
 className="px-3.5 py-2 rounded-md border border-gray-300 bg-white text-gray-900 text-sm font-semibold hover:bg-gray-50 cursor-pointer"
 >
 Pending Online Bookings ({pendingOnlineCount})
 </button>
 )}
 </div>
 </div>
 )}
 {/* ========================================================= */}
 {/* TAB 1: DASHBOARD OVERVIEW */}
 {/* ========================================================= */}
 {tab && (
 <div role="tablist" className="flex gap-2">
 {[false, true].map((report) => (
 <button
 key={String(report)}
 type="button"
 role="tab"
 aria-selected={showReport === report}
 onClick={() => setReportOn((r) => ({ ...r, [activeNav]: report }))}
 className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold ${
 showReport === report ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-900"
 }`}
 >
 {report ? "Report" : tab.list}
 </button>
 ))}
 </div>
 )}
 {showReport && tab.kind && (
 <EntityReport
 key={tab.kind}
 kind={tab.kind}
 source={source}
 range={range}
 onRange={setRange}
 picked={picked[tab.kind]}
 onPick={(key) => setPicked((p) => ({ ...p, [tab.kind!]: key }))}
 open={openEntity}
 />
 )}
 {showReport && activeNav === "fuel" && <FuelReport source={source} range={range} onRange={setRange} open={openEntity} />}
 <OverviewSection admin={admin} />
 {/* ========================================================= */}
 {/* TAB: ALL BOOKINGS (ONGOING, PENDING PAYMENT & COMPLETED) */}
 {/* ========================================================= */}
 <TripBookingsSection admin={admin} />
 {/* ========================================================= */}
 {/* TAB 2: INDIVIDUAL VEHICLE BOOKINGS */}
 {/* ========================================================= */}
 <IndividualBookingsSection admin={admin} />
 {/* ========================================================= */}
 {/* TAB 3: ONLINE / LIVE LORRY BOOKINGS */}
 {/* ========================================================= */}
 <OnlineBookingsSection admin={admin} />
 {/* ========================================================= */}
 {/* TAB: SIMPLE CUSTOMER LIST */}
 {/* ========================================================= */}
 {!showReport && <CustomersSection admin={admin} />}
 {/* ========================================================= */}
 {/* TAB: COMPLAINTS & DELETION REASONS AUDIT */}
 {/* ========================================================= */}
 <ComplaintsSection admin={admin} />
 {/* ========================================================= */}
 {/* TAB: REVENUE (INDIVIDUAL + LIVE LORRY) */}
 {/* ========================================================= */}
 {activeNav === "revenue" && <RevenuePanel bookings={bookings} owners={outsideEmployees} drivers={drivers} />}
          {/* ========================================================= */}
          {/* TAB 4: FLEET LORRIES MANAGEMENT (Add Lorry)               */}
          {/* ========================================================= */}
          {!showReport && <FleetSection admin={admin} />}
          {/* ========================================================= */}
          {/* TAB: VEHICLE MAINTENANCE & SPARE PARTS                    */}
          {/* ========================================================= */}
          <VehicleMaintenanceSection admin={admin} />
          {!showReport && <FuelSection admin={admin} />}
          {/* ========================================================= */}
          {/* TAB 5: RIDERS & DRIVERS REGISTRY                          */}
          {/* ========================================================= */}
          {!showReport && <RidersSection admin={admin} />}
          {/* ========================================================= */}
          {/* TAB 6: SYSTEM & PAYMENT SETTINGS (Bank Accounts & Slips)  */}
          {/* ========================================================= */}
          <SettingsSection admin={admin} />
          {/* ========================================================= */}
          {/* TAB 7: VEHICLE & PARTNER REGISTRATIONS                    */}
          {/* ========================================================= */}
          <RegistrationsSection admin={admin} />
          {/* ========================================================= */}
          {/* TAB: OUTSIDE EMPLOYEES & FLEET PARTNERS                   */}
          {/* ========================================================= */}
          <ExternalOwnersSection admin={admin} />
          {/* ========================================================= */}
          {/* TAB: TOP-UP BANK SLIPS                                     */}
          {/* ========================================================= */}
          <TopupSlipsSection admin={admin} />
          {/* ========================================================= */}
          {/* TAB 8: CONTACT INQUIRIES &amp; SUPPORT                        */}
          {/* ========================================================= */}
          <InquiriesSection admin={admin} />
        </main>
  );
}
