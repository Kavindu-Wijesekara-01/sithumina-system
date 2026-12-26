"use client";

import SignInForm from "@/components/auth/SignInForm";
import BookingCard, { bookingGroup, type BookingGroup } from "@/components/customer/BookingCard";
import RemovedBookings from "@/components/RemovedBookings";
import { todayYmd } from "@/lib/ledger";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { StoredBooking, PaymentSlipStatus } from "@/lib/server-store";
import { phonesMatch, normalizePlate, normalizePhoneNumber } from "@/lib/phone-utils";
import { db } from "@/lib/firebase";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { subscribePublicFleet } from "@/lib/db-services";
import {
  BankAccountSetting,
  subscribePaymentBankAccounts,
} from "@/lib/payment-settings";
import { Lorry } from "@/lib/mock-lorries";
import { PageBody, PageHeader } from "@/components/PageHeader";
import { tripFields } from "@/lib/trip-state";

const GROUPS: Array<{ key: "all" | BookingGroup; en: string; si: string }> = [
  { key: "all", en: "All", si: "සියල්ල" },
  { key: "active", en: "Active", si: "දැනට ඇති" },
  { key: "completed", en: "Completed", si: "අවසන්" },
  { key: "cancelled", en: "Cancelled", si: "අවලංගු" },
];

function isRealDriverName(val: unknown): string {
  const s = String(val || "").trim();
  return s && s !== "Driver" && s !== "Unassigned" ? s : "";
}

export default function CustomerPortalPage() {
  const { locale } = useLanguage();
  const { profile, logout } = useAuth();

  const [fleetVehicles, setFleetVehicles] = useState<Lorry[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountSetting[]>([]);
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | BookingGroup>("all");

  useEffect(() => {
    setMounted(true);

    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const urlTab = sp.get("tab") || sp.get("mode") || sp.get("role");
      if (urlTab === "employee") {
        // Old links to the owners' tab; owners have their own page now
        router.replace("/manage");
      }
    }

    const unsubFleet = subscribePublicFleet((vehicles) => {
      setFleetVehicles(vehicles);
    });
    const unsubBanks = subscribePaymentBankAccounts((accs) => {
      setBankAccounts(accs);
    });
    return () => {
      unsubFleet();
      unsubBanks();
    };
  }, [router]);

  // Customer bookings state
  const [myBookings, setMyBookings] = useState<StoredBooking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [loadedPhoneKey, setLoadedPhoneKey] = useState<string | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const fsMapRef = useRef<Map<string, StoredBooking>>(new Map());
  const srvMapRef = useRef<Map<string, StoredBooking>>(new Map());

  const emitMergedBookings = useCallback((phoneKey: string) => {
    const merged = new Map<string, StoredBooking>();
    srvMapRef.current.forEach((b, id) => merged.set(id, b));
    fsMapRef.current.forEach((b, id) => {
      const existing = merged.get(id);
      if (!existing || (b.updatedAt || 0) >= (existing.updatedAt || 0)) {
        merged.set(id, {
          ...b,
          startTime: b.startTime || existing?.startTime || "",
          endTime: b.endTime || existing?.endTime || "",
          assignedDriverId: b.assignedDriverId || existing?.assignedDriverId || "",
          assignedPlate: b.assignedPlate || existing?.assignedPlate || "",
          assignedLorryId: b.assignedLorryId || existing?.assignedLorryId || "",
          assignedDriverName:
            isRealDriverName(b.assignedDriverName) || isRealDriverName(existing?.assignedDriverName) || "",
          assignedDriverPhone: b.assignedDriverPhone || existing?.assignedDriverPhone || "",
          quotedAmount: b.quotedAmount !== undefined ? b.quotedAmount : existing?.quotedAmount,
          baseQuotedAmount: b.baseQuotedAmount !== undefined ? b.baseQuotedAmount : existing?.baseQuotedAmount,
          estimatedHours: b.estimatedHours !== undefined ? b.estimatedHours : existing?.estimatedHours,
          extraKmRate: b.extraKmRate !== undefined ? b.extraKmRate : existing?.extraKmRate,
          extraHourRate: b.extraHourRate !== undefined ? b.extraHourRate : existing?.extraHourRate,
          extraKm: b.extraKm !== undefined ? b.extraKm : existing?.extraKm,
          extraHours: b.extraHours !== undefined ? b.extraHours : existing?.extraHours,
          extraKmCharge: b.extraKmCharge !== undefined ? b.extraKmCharge : existing?.extraKmCharge,
          extraHourCharge: b.extraHourCharge !== undefined ? b.extraHourCharge : existing?.extraHourCharge,
          extraChargeAmount: b.extraChargeAmount !== undefined ? b.extraChargeAmount : existing?.extraChargeAmount,
          extraChargeNote: b.extraChargeNote !== undefined ? b.extraChargeNote : existing?.extraChargeNote,
          quoteNote: b.quoteNote !== undefined ? b.quoteNote : existing?.quoteNote,
          paymentMethod: b.paymentMethod || existing?.paymentMethod,
          paymentSlipId:
            b.paymentSlipStatus === "deleted"
              ? ""
              : b.paymentSlipId !== undefined
                ? b.paymentSlipId
                : existing?.paymentSlipId,
          paymentSlipName:
            b.paymentSlipStatus === "deleted"
              ? ""
              : b.paymentSlipName !== undefined
                ? b.paymentSlipName
                : existing?.paymentSlipName,
          paymentSlipType:
            b.paymentSlipStatus === "deleted"
              ? ""
              : b.paymentSlipType !== undefined
                ? b.paymentSlipType
                : existing?.paymentSlipType,
          paymentSlipStatus: b.paymentSlipStatus || existing?.paymentSlipStatus,
          paymentRejectReason:
            b.paymentRejectReason !== undefined ? b.paymentRejectReason : existing?.paymentRejectReason,
        });
      }
    });
    const list = Array.from(merged.values()).sort(
      (a, b) => (b.createdAt || b.updatedAt || 0) - (a.createdAt || a.updatedAt || 0)
    );
    setMyBookings(list);
    setLoadingBookings(false);
    setLoadedPhoneKey(phoneKey);
  }, []);

  // Server action fetcher (authoritative merge + manual refresh)
  const fetchFromServerStore = useCallback(
    async (customerPhone: string) => {
      try {
        setLoadingBookings(true);
        const { getCustomerBookingsAction } = await import("@/actions");
        const res = await getCustomerBookingsAction(customerPhone);
        if (res.success && Array.isArray(res.data)) {
          const nextMap = new Map<string, StoredBooking>();
          res.data.forEach((b) => nextMap.set(b.id, b));
          srvMapRef.current = nextMap;
        }
      } catch {
        // silent
      } finally {
        emitMergedBookings(customerPhone);
      }
    },
    [emitMergedBookings]
  );

  // ---- Real-time Firestore + Server Store synchronized subscription for customer bookings ----
  const subscribeCustomerBookings = useCallback(
    (customerPhone: string) => {
      if (!customerPhone) return () => { };
      let active = true;
      fsMapRef.current = new Map();
      srvMapRef.current = new Map();
      setLoadingBookings(true);

      // Fire server-store/authoritative query in parallel so updates arrive immediately even before snapshot settles
      void (async () => {
        try {
          const { getCustomerBookingsAction } = await import("@/actions");
          const res = await getCustomerBookingsAction(customerPhone);
          if (!active) return;
          if (res.success && Array.isArray(res.data)) {
            const nextSrv = new Map<string, StoredBooking>();
            res.data.forEach((b) => nextSrv.set(b.id, b));
            srvMapRef.current = nextSrv;
            emitMergedBookings(customerPhone);
          }
        } catch {
          // non-blocking
        }
      })();

      try {
        // Rules allow a customer to read only their own bookings
        const colRef = query(collection(db, "bookings"), where("customerPhone", "==", customerPhone));
        const unsub = onSnapshot(
          colRef,
          (snap) => {
            if (!active) return;
            const nextFs = new Map<string, StoredBooking>();
            snap.forEach((d) => {
              const data = d.data();
              const rawPhone = String(data.customerPhone || data.phone || "").trim();
              if (!phonesMatch(rawPhone, customerPhone)) return;

              const resolvedId = String(data.id || data.trackingId || d.id);
              const existing = nextFs.get(resolvedId);
              const docUpdatedAt = Number(data.updatedAt) || Number(data.createdAt) || 0;
              if (existing && (existing.updatedAt || 0) > docUpdatedAt) return;

              const resolvedDate =
                data.date ||
                (Array.isArray(data.dates) && data.dates[0]) ||
                todayYmd(data.createdAt || Date.now());
              const resolvedDates =
                Array.isArray(data.dates) && data.dates.length > 0
                  ? data.dates
                  : resolvedDate
                    ? [resolvedDate]
                    : [];

              nextFs.set(resolvedId, {
                id: resolvedId,
                customerName: data.customerName || data.name || "Customer",
                customerPhone: rawPhone,
                pickupCity: data.pickupCity || data.pickup || "",
                deliveryCity: data.deliveryCity || data.destination || "",
                date: resolvedDate,
                dates: resolvedDates,
                startTime: data.startTime ? String(data.startTime).trim() : "",
                endTime: data.endTime ? String(data.endTime).trim() : "",
                vehicleType: data.vehicleType || "Lorry",
                packageDetails: data.packageDetails || data.notes || "",
                status: data.status || "pending",
                assignedLorryId: data.assignedLorryId || "",
                assignedDriverId: data.assignedDriverId ? String(data.assignedDriverId).trim() : "",
                assignedDriverName: isRealDriverName(data.assignedDriverName),
                assignedDriverPhone: String(data.assignedDriverPhone || "").trim(),
                assignedPlate: data.assignedPlate || data.selectedVehiclePlate || "",
                bookingType:
                  data.bookingType ||
                  (data.assignedPlate || data.selectedVehiclePlate ? "individual_vehicle" : "live_lorry"),
                cargoNature: data.cargoNature || "",
                daysNeeded: data.daysNeeded || resolvedDates.length || 1,
                cargoWeight: data.cargoWeight || data.weight || "",
                helpersCount: data.helpersCount ?? "0",
                quotedAmount:
                  typeof data.quotedAmount === "number" && !Number.isNaN(data.quotedAmount)
                    ? data.quotedAmount
                    : undefined,
                baseQuotedAmount:
                  typeof data.baseQuotedAmount === "number" && !Number.isNaN(data.baseQuotedAmount)
                    ? data.baseQuotedAmount
                    : undefined,
                estimatedHours: Number(data.estimatedHours) > 0 ? Number(data.estimatedHours) : undefined,
                extraKmRate: Number(data.extraKmRate) > 0 ? Number(data.extraKmRate) : undefined,
                extraHourRate: Number(data.extraHourRate) > 0 ? Number(data.extraHourRate) : undefined,
                extraKm: Number(data.extraKm) > 0 ? Number(data.extraKm) : undefined,
                extraHours: Number(data.extraHours) > 0 ? Number(data.extraHours) : undefined,
                extraKmCharge: Number(data.extraKmCharge) > 0 ? Number(data.extraKmCharge) : undefined,
                extraHourCharge: Number(data.extraHourCharge) > 0 ? Number(data.extraHourCharge) : undefined,
                extraChargeAmount: Number(data.extraChargeAmount) > 0 ? Number(data.extraChargeAmount) : undefined,
                extraChargeNote: data.extraChargeNote ? String(data.extraChargeNote) : undefined,
                quotedAt: Number(data.quotedAt) || undefined,
                quoteNote: data.quoteNote ? String(data.quoteNote) : undefined,
                paymentMethod: data.paymentMethod || undefined,
                paymentBankUsed: data.paymentBankUsed ? String(data.paymentBankUsed) : undefined,
                paymentSlipId: data.paymentSlipId ? String(data.paymentSlipId) : "",
                paymentSlipName: data.paymentSlipName ? String(data.paymentSlipName) : "",
                paymentSlipType: data.paymentSlipType ? String(data.paymentSlipType) : "",
                paymentSlipSize: Number(data.paymentSlipSize) || undefined,
                paymentSlipUploadedAt: Number(data.paymentSlipUploadedAt) || undefined,
                paymentSlipStatus: (data.paymentSlipStatus as PaymentSlipStatus) || "none",
                paymentRejectReason: data.paymentRejectReason ? String(data.paymentRejectReason) : "",
                paymentApprovedAt: Number(data.paymentApprovedAt) || undefined,
                paymentSlipDeletedAt: Number(data.paymentSlipDeletedAt) || undefined,
                customerIdNumber: data.customerIdNumber || data.idNumber || "",
                ...tripFields(data),
                advanceAmount: Number(data.advanceAmount) || undefined,
                pendingAmount: Number(data.pendingAmount) || undefined,
                finalPaymentMethod: data.finalPaymentMethod || undefined,
                finalPaymentBankUsed: data.finalPaymentBankUsed ? String(data.finalPaymentBankUsed) : undefined,
                finalPaymentAt: Number(data.finalPaymentAt) || undefined,
                actualDistanceKm: Number(data.actualDistanceKm) || undefined,
                distanceKm: typeof data.distanceKm === "number" ? data.distanceKm : (Number(data.distanceKm) || undefined),
                createdAt: Number(data.createdAt) || 0,
                updatedAt: docUpdatedAt,
              });
            });
            fsMapRef.current = nextFs;
            emitMergedBookings(customerPhone);
          },
          () => {
            if (!active) return;
            void fetchFromServerStore(customerPhone);
          }
        );
        return () => {
          active = false;
          unsub();
        };
      } catch {
        void fetchFromServerStore(customerPhone);
        return () => {
          active = false;
        };
      }
    },
    [emitMergedBookings, fetchFromServerStore]
  );

  useEffect(() => {
    if (profile?.phone) {
      unsubRef.current?.();
      unsubRef.current = subscribeCustomerBookings(profile.phone);
    } else {
      unsubRef.current?.();
      unsubRef.current = null;
      setMyBookings([]);
      setLoadingBookings(false);
      setLoadedPhoneKey(null);
      setStatusFilter("all");
    }
    return () => {
      unsubRef.current?.();
    };
  }, [profile?.phone, subscribeCustomerBookings]);

  const isBookingsLoading =
    Boolean(profile?.phone) &&
    (loadingBookings || loadedPhoneKey !== profile?.phone);

  const handleSignOut = async () => {
    unsubRef.current?.();
    unsubRef.current = null;
    setMyBookings([]);
    setLoadedPhoneKey(null);
    setLoadingBookings(false);
    setStatusFilter("all");
    await logout();
  };

  const displayName = useMemo(() => {
    const rawProfileName = (profile?.name || "").trim();
    if (
      rawProfileName &&
      rawProfileName !== "Valued Customer" &&
      rawProfileName !== "Customer"
    ) {
      return rawProfileName;
    }
    const bookingName = myBookings.find(
      (b) =>
        b.customerName &&
        b.customerName !== "Valued Customer" &&
        b.customerName !== "Customer"
    )?.customerName;
    return bookingName || (locale === "en" ? "Customer" : "පාරිභෝගිකයා");
  }, [profile?.name, myBookings, locale]);

  const countOf = (key: "all" | BookingGroup) =>
    key === "all" ? myBookings.length : myBookings.filter((b) => bookingGroup(b) === key).length;
  const shownGroups = GROUPS.filter((g) => countOf(g.key) > 0);
  const shownBookings = statusFilter === "all" ? myBookings : myBookings.filter((b) => bookingGroup(b) === statusFilter);
  const activeBanks = bankAccounts.some((a) => a.active) ? bankAccounts.filter((a) => a.active) : bankAccounts;

  const vehicleOf = (b: StoredBooking) => {
    const plate = normalizePlate(b.assignedPlate);
    const id = (b.assignedLorryId || "").trim().toLowerCase();
    return fleetVehicles.find((v) => (plate ? normalizePlate(v.plate) === plate : Boolean(id) && (v.id || "").toLowerCase() === id));
  };

  const en = locale === "en";
  return (
    <main className="w-full">
      <PageHeader first={en ? "My" : "මගේ"} last={en ? "bookings." : "වෙන්කිරීම්."} truck="maximo-tent" />
      <PageBody>
        {!mounted || profile?.role !== "customer" ? (
          <SignInForm role="customer" />
        ) : (
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="ui-title truncate">{displayName}</h2>
                <p className="m-0 text-[14px] tabular-nums text-[#6F6A5A]">{profile.phone}</p>
              </div>
              <div className="flex gap-2">
                <Link href="/book-vehicle" className="ui-btn">
                  {en ? "Book a vehicle" : "වාහනයක් වෙන්කරන්න"}
                </Link>
                <button type="button" onClick={handleSignOut} className="ui-btn-plain">
                  {en ? "Sign out" : "ඉවත් වන්න"}
                </button>
              </div>
            </div>

            {!isBookingsLoading && shownGroups.length > 2 && (
              <div className="flex flex-wrap gap-2">
                {shownGroups.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    aria-pressed={statusFilter === g.key}
                    onClick={() => setStatusFilter(g.key)}
                    className={`min-h-[40px] cursor-pointer rounded-full border px-4 text-[14px] font-semibold ${
                      statusFilter === g.key ? "border-[#1D1B16] bg-[#1D1B16] text-white" : "border-[#DDD8C6] bg-white text-[#26231B]"
                    }`}
                  >
                    {g[en ? "en" : "si"]} {countOf(g.key)}
                  </button>
                ))}
              </div>
            )}

            {isBookingsLoading ? (
              <p className="m-0 text-[15px] text-[#6F6A5A]">{en ? "Loading..." : "පූරණය වෙමින්..."}</p>
            ) : myBookings.length === 0 ? (
              <p className="ui-card m-0 p-6 text-[15px]">{en ? "You have no bookings yet." : "තවම වෙන්කිරීම් නැත."}</p>
            ) : (
              shownBookings.map((b, i) => (
                <BookingCard
                  key={b.id}
                  booking={b}
                  vehicle={vehicleOf(b)}
                  banks={activeBanks}
                  locale={locale}
                  customerName={displayName}
                  startOpen={i === 0 || b.status === "awaiting_payment"}
                  onChange={(changes) => setMyBookings((prev) => prev.map((x) => (x.id === b.id ? { ...x, ...changes } : x)))}
                />
              ))
            )}

            <RemovedBookings
              signedIn
              refreshKey={myBookings.map((b) => `${b.id}:${b.status}`).join()}
              show={statusFilter === "all" || statusFilter === "cancelled"}
              locale={locale}
            />
          </div>
        )}
      </PageBody>
    </main>
  );
}
