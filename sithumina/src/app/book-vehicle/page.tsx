"use client";

import { addDaysToYYYYMMDD, getDatesBetween } from "@/lib/booking-schedule";
import { todayYmd } from "@/lib/ledger";
import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { Lorry } from "@/lib/mock-lorries";
import { Booking, subscribePublicFleet } from "@/lib/db-services";
import {
  createBookingAction,
  trackBookingAction,
} from "@/actions";
import LocationPicker, { type Pin } from "@/components/LocationPicker";
import PlaceInput from "@/components/PlaceInput";
import type { MapPoint } from "@/lib/geo-places";
import { TripDirectionBadge, TripDirectionSelect } from "@/components/TripDirection";
import type { TripDirection } from "@/lib/trip-direction";
import { PageBody, PageHeader } from "@/components/PageHeader";
import { busFeatures, busSeats, isBus, tidySize, tidyWeight, vehicleName } from "@/lib/vehicle-text";
import { normalizePhoneNumber } from "@/lib/phone-utils";
import {
  getCutoutImageForLorry,
  getVehicleImages,
  ModernVehicleCard,
  PLACEHOLDER_VEHICLE_IMAGE,
} from "@/components/ModernVehicleCard";

type ViewState = "fleet" | "detail" | "booking-form" | "booking-success" | "track";

function BookVehicleContent() {
  const { locale } = useLanguage();
  const { profile } = useAuth();
  const searchParams = useSearchParams();

  const queryPlate = searchParams.get("plate");
  const queryLorryId = searchParams.get("lorryId");
  const queryMode = searchParams.get("mode");

  const [view, setView] = useState<ViewState>("fleet");
  const [kind, setKind] = useState<"lorry" | "bus">(searchParams.get("type") === "bus" ? "bus" : "lorry");

  // Each view starts at its top, not where the last one was scrolled to
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  // Fleet state
  const [fleet, setFleet] = useState<Lorry[]>([]);
  const [fleetLoading, setFleetLoading] = useState(true);
  const [fleetError, setFleetError] = useState(false);
  const [fleetReloadTick, setFleetReloadTick] = useState(0);
  const [selectedVehicle, setSelectedVehicle] = useState<Lorry | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const [pickupPin, setPickupPin] = useState<Pin | null>(null);
  const [dropPin, setDropPin] = useState<Pin | null>(null);
  // Positions of the typed places; a map pin overrides them
  const [pickupPoint, setPickupPoint] = useState<MapPoint | null>(null);
  const [dropPoint, setDropPoint] = useState<MapPoint | null>(null);
  const pickupAt: MapPoint | null = pickupPin ? { ...pickupPin, exact: true } : pickupPoint;
  const dropAt: MapPoint | null = dropPin ? { ...dropPin, exact: true } : dropPoint;

  // Booking form state
  const [submitting, setSubmitting] = useState(false);
  const [submittedBooking, setSubmittedBooking] = useState<{
    id: string;
    trackingId: string;
    plate?: string;
    vehicleType?: string;
    dates?: string[];
    phone?: string;
  } | null>(null);

  const DEFAULT_CARGO_NATURE = "ගෘහ භාණ්ඩ / ලී බඩු (Furniture & Household Goods)";

  const [form, setForm] = useState<{
    pickup: string;
    destination: string;
    tripDirection: TripDirection;
    date: string;
    dates: string[];
    phone: string;
    customerName: string;
    idNumber: string;
    cargoNature: string;
    daysNeeded: string;
    cargoWeight: string;
    helpersCount: string;
    notes: string;
  }>({
    pickup: "",
    destination: "",
    tripDirection: "one_way",
    date: "",
    dates: [],
    phone: profile?.phone || "",
    customerName: profile?.name && profile.name !== "Valued Customer" ? profile.name : "",
    idNumber: profile?.idNumber || "",
    cargoNature: DEFAULT_CARGO_NATURE,
    daysNeeded: "1",
    cargoWeight: "",
    helpersCount: "0",
    notes: "",
  });

  // Sync phone, name & idNumber automatically when customer profile hydrates from AuthContext
  useEffect(() => {
    if (!profile) return;
    setForm((prev) => ({
      ...prev,
      phone: prev.phone || profile.phone || "",
      customerName:
        prev.customerName ||
        (profile.name && profile.name !== "Valued Customer" ? profile.name : ""),
      idNumber: prev.idNumber || profile.idNumber || "",
    }));
  }, [profile]);

  const bus = Boolean(selectedVehicle && isBus(selectedVehicle));
  const [passengers, setPassengers] = useState("");

  // Tracking state
  const [trackQuery, setTrackQuery] = useState("");
  const [trackResults, setTrackResults] = useState<Booking[] | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState("");

  // Registered vehicles (public details only)
  useEffect(() => {
    let mounted = true;
    const unsubscribe = subscribePublicFleet(
      (vehicles) => {
        if (!mounted) return;
        setFleet(vehicles);
        setFleetError(false);
        setFleetLoading(false);
      },
      () => {
        if (!mounted) return;
        setFleetError(true);
        setFleetLoading(false);
      }
    );

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [fleetReloadTick]);

  // Preload all detail gallery photos when a vehicle is opened
  useEffect(() => {
    if (view !== "detail" || !selectedVehicle || typeof window === "undefined") return;
    getVehicleImages(selectedVehicle).forEach((src) => {
      if (!src || src === PLACEHOLDER_VEHICLE_IMAGE) return;
      const img = new window.Image();
      img.decoding = "async";
      img.src = src;
    });
  }, [view, selectedVehicle]);

  // Preselect vehicle if provided via URL searchParams
  useEffect(() => {
    if (fleet.length > 0 && (queryPlate || queryLorryId)) {
      const match = fleet.find(
        (v) =>
          (queryPlate && v.plate.toUpperCase() === queryPlate.toUpperCase()) ||
          (queryLorryId && v.id.toUpperCase() === queryLorryId.toUpperCase())
      );
      if (match) {
        setKind(isBus(match) ? "bus" : "lorry");
        setSelectedVehicle(match);
        setActivePhotoIdx(0);
        setView(queryMode === "detail" ? "detail" : "booking-form");
      }
    }
  }, [fleet, queryPlate, queryLorryId, queryMode]);

  const handleSelectVehicle = (lorry: Lorry) => {
    setSelectedVehicle(lorry);
    setActivePhotoIdx(0);
    setView("detail");
  };

  const handleStartBookingWithVehicle = (lorry: Lorry) => {
    setSelectedVehicle(lorry);
    setView("booking-form");
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) {
      alert(
        locale === "en"
          ? "Please select a vehicle to book."
          : "කරුණාකර වෙන්කරගැනීම සඳහා වාහනයක් තෝරන්න."
      );
      return;
    }

    if ((selectedVehicle as any).isAvailable === false) {
      alert(
        locale === "en"
          ? "This vehicle is currently unavailable. Please choose another lorry."
          : "මෙම වාහනය දැනට සේවයේ නොමැත. කරුණාකර වෙනත් වාහනයක් තෝරාගන්න."
      );
      return;
    }

    const rawDigits = String(form.phone || "").replace(/[^0-9]/g, "");
    const cleanPhone = normalizePhoneNumber(form.phone) || form.phone?.replace(/[\s-]/g, "");
    if (!cleanPhone || rawDigits.length < 9) {
      alert(
        locale === "en"
          ? "A valid contact mobile phone number (at least 9-10 digits) is required."
          : "වලංගු ජංගම දුරකථන අංකයක් ඇතුළත් කිරීම අනිවාර්යයි."
      );
      return;
    }

    if (!(form.customerName || "").trim()) {
      alert(locale === "en" ? "Your name is required." : "ඔබගේ නම ඇතුළත් කිරීම අනිවාර්යයි.");
      return;
    }

    const cleanIdNumber = (form.idNumber || "").trim();
    if (!cleanIdNumber) {
      alert(
        locale === "en"
          ? "National ID Number (NIC) is required for customer verification."
          : "පාරිභෝගික තහවුරු කිරීම සඳහා ජාතික හැඳුනුම්පත් අංකය (NIC) ඇතුළත් කිරීම අනිවාර්යයි."
      );
      return;
    }

    const primaryDate = form.date || form.dates[0];
    const allSelectedDates = primaryDate
      ? getDatesBetween(primaryDate, addDaysToYYYYMMDD(primaryDate, Math.max(1, Number(form.daysNeeded) || 1) - 1))
      : [];

    if (!primaryDate) {
      alert(
        locale === "en"
          ? "Please select a booking date."
          : "කරුණාකර වෙන්කරන දිනය තෝරන්න."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await createBookingAction({
        pickup: form.pickup,
        destination: form.destination,
        tripDirection: form.tripDirection,
        vehicleType: selectedVehicle.vehicleType || "14ft Lorry",
        date: primaryDate,
        dates: allSelectedDates,
        phone: cleanPhone,
        customerName: form.customerName || (profile?.name ? profile.name : undefined),
        customerIdNumber: cleanIdNumber,
        notes: form.notes,
        assignedPlate: selectedVehicle.plate,
        assignedLorryId: selectedVehicle.id,
        pickupLat: pickupAt?.lat,
        pickupLng: pickupAt?.lng,
        pickupPinned: Boolean(pickupAt?.exact),
        deliveryLat: dropAt?.lat,
        deliveryLng: dropAt?.lng,
        dropoffPinned: Boolean(dropAt?.exact),
        bookingType: "individual_vehicle",
        cargoNature: bus ? `මගීන් ${passengers} (Passengers: ${passengers})` : form.cargoNature,
        daysNeeded: String(allSelectedDates.length || form.daysNeeded || 1),
        cargoWeight: bus ? "" : form.cargoWeight,
        helpersCount: bus ? "0" : form.helpersCount,
      });

      if (res.success) {
        setSubmittedBooking({
          id: res.data.id,
          trackingId: res.data.trackingId,
          plate: selectedVehicle.plate,
          vehicleType: selectedVehicle.vehicleType,
          dates: allSelectedDates,
          phone: cleanPhone,
        });
        setView("booking-success");
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else {
        alert(
          res.error ||
            (locale === "en"
              ? "Failed to save booking. Please try again or call dispatch."
              : "වෙන්කිරීම සුරැකීමට නොහැකි විය. කරුණාකර දුරකථනයෙන් අමතන්න.")
        );
      }
    } catch {
      alert(
        locale === "en"
          ? "Failed to save booking. Please try again or call dispatch."
          : "වෙන්කිරීම සුරැකීමට නොහැකි විය. කරුණාකර දුරකථනයෙන් අමතන්න."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackQuery.trim()) return;
    setTrackLoading(true);
    setTrackError("");
    setTrackResults(null);
    try {
      const res = await trackBookingAction(trackQuery);
      if (!res.success) {
        setTrackError(
          locale === "en"
            ? res.error || "Error searching for bookings."
            : "සොයාගැනීමේ දෝෂයක්. කරුණාකර නැවත උත්සාහ කරන්න."
        );
      } else if (res.data.length === 0) {
        setTrackError(
          locale === "en"
            ? "No bookings found matching that Tracking ID or Phone Number."
            : "මෙම අංකයට අදාළ වෙන්කිරීම් කිසිවක් හමු නොවීය."
        );
      } else {
        const mapped: Booking[] = res.data.map((b) => ({
          id: b.id,
          trackingId: b.id,
          pickup: b.pickupCity,
          destination: b.deliveryCity,
          tripDirection: b.tripDirection,
          vehicleType: b.vehicleType,
          date: b.date,
          phone: b.customerPhone,
          notes: b.packageDetails,
          status: b.status as Booking["status"],
          assignedLorryPlate: b.assignedPlate,
          createdAt: b.createdAt,
        }));
        setTrackResults(mapped);
      }
    } catch {
      setTrackError(
        locale === "en"
          ? "Error searching for bookings. Please try again."
          : "සොයාගැනීමේ දෝෂයක්. කරුණාකර නැවත උත්සාහ කරන්න."
      );
    } finally {
      setTrackLoading(false);
    }
  };

  const title =
    view === "track"
      ? locale === "en" ? ["Track your", "booking."] : ["ඔබේ වෙන්කිරීම", "සොයන්න."]
      : view === "booking-form"
      ? locale === "en" ? ["Book this", bus ? "bus." : "lorry."] : [bus ? "මේ බස් එක" : "මේ ලොරිය", "වෙන්කරන්න."]
      : view === "booking-success"
      ? locale === "en" ? ["Your request", "is in."] : ["ඔබේ ඉල්ලීම", "ලැබුණා."]
      : view === "detail"
      ? locale === "en" ? [bus ? "Bus" : "Lorry", "details."] : [bus ? "බස් එකේ" : "ලොරියේ", "විස්තර."]
      : locale === "en" ? ["Choose your", kind === "bus" ? "bus." : "lorry."] : [kind === "bus" ? "ඔබේ බස් එක" : "ඔබේ ලොරිය", "තෝරන්න."];
  const shownFleet = fleet.filter((vehicle) => isBus(vehicle) === (kind === "bus"));
  const tabs = [
    { id: "lorry", label: locale === "en" ? "Lorries" : "ලොරි" },
    { id: "bus", label: locale === "en" ? "Bus" : "බස්" },
    { id: "track", label: locale === "en" ? "Track" : "ලුහුබඳින්න" },
  ] as const;

  return (
    <main className="w-full">
      <PageHeader
        first={title[0]}
        last={title[1]}
        truck={view === "booking-form" || view === "detail" ? undefined : view === "fleet" && kind === "bus" ? "coaster-bus-v2" : "maximo-box"}
        onBack={view === "detail" || view === "booking-form" ? () => setView("fleet") : undefined}
      />
      <PageBody>
      {(view === "fleet" || view === "track") && (
        <div className="grid w-full max-w-[330px] grid-cols-3 rounded-full bg-white p-1 shadow-[0_10px_28px_-18px_rgba(38,35,27,0.45)]">
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === (view === "track" ? "track" : kind)}
              onClick={() => {
                if (id !== "track") setKind(id);
                setView(id === "track" ? "track" : "fleet");
              }}
              className={`h-9 cursor-pointer rounded-full border-0 text-[13.5px] font-bold text-[#1D1B16] ${
                id === (view === "track" ? "track" : kind) ? "bg-[#FFC20E]" : "bg-transparent"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* VIEW 1: FLEET LIST VIEW */}
      {view === "fleet" && (
        <div className="flex flex-col gap-5">
          {fleetLoading ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 lg:gap-5">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="ui-card h-56 animate-pulse" />
              ))}
            </div>
          ) : fleetError && fleet.length === 0 ? (
            <div className="p-10 text-center bg-[var(--card)] rounded-2xl border border-amber-300 flex flex-col items-center gap-3">
              <p className="text-sm font-bold text-[var(--ink)]">
                {locale === "en"
                  ? "Vehicles could not be loaded right now."
                  : "වාහන ලැයිස්තුව දැනට ලබාගත නොහැක."}
              </p>
              <p className="text-xs text-[var(--mut)] max-w-md">
                {locale === "en"
                  ? "Please wait a moment and tap Retry, or call 0112 984 984 for immediate booking."
                  : "කරුණාකර මොහොතකින් නැවත උත්සාහ කරන්න, නැතහොත් 0112 984 984 අමතන්න."}
              </p>
              <button
                type="button"
                onClick={() => {
                  setFleetLoading(true);
                  setFleetError(false);
                  setFleetReloadTick((t) => t + 1);
                }}
                className="ui-btn"
              >
                {locale === "en" ? "Retry" : "නැවත උත්සාහ කරන්න"}
              </button>
            </div>
          ) : shownFleet.length === 0 ? (
            <div className="p-12 text-center bg-[var(--card)] rounded-2xl border border-[var(--line)]">
              <p className="text-sm font-bold text-[var(--ink)]">
                {locale === "en" ? "No fleet vehicles match your criteria." : "ගැලපෙන ලියාපදිංචි වාහන හමු නොවීය."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 lg:gap-x-5 lg:gap-y-7 xl:grid-cols-4">
              {shownFleet.map((lorry, idx) => (
                <ModernVehicleCard
                  key={lorry.id}
                  lorry={lorry}
                  locale={locale}
                  priority={idx < 4}
                  onSelect={handleSelectVehicle}
                  onBook={handleStartBookingWithVehicle}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: VEHICLE DETAIL VIEW */}
      {view === "detail" && selectedVehicle && (() => {
        const images = getVehicleImages(selectedVehicle);
        const activeImage = images[activePhotoIdx] || images[0] || getCutoutImageForLorry(selectedVehicle);

        return (
          <div className="flex flex-col gap-5">
            {/* 3 Photos Gallery Section */}
            <div className="flex flex-col gap-3">
              <div className="relative w-full aspect-[16/10] sm:aspect-[21/9] rounded-2xl overflow-hidden bg-[var(--bg)] border border-[var(--line)] shadow-xs">
                <img
                  src={activeImage}
                  alt={`${selectedVehicle.vehicleType} – Photo ${activePhotoIdx + 1}`}
                  loading="eager"
                  decoding="async"
                  className={`w-full h-full transition-opacity duration-200 ${images.length > 0 ? "object-cover" : "object-contain"}`}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = PLACEHOLDER_VEHICLE_IMAGE;
                  }}
                />
                {/* Left & Right Navigation Arrows */}
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={locale === "en" ? "Previous photo" : "කලින් ඡායාරූපය"}
                      onClick={() => setActivePhotoIdx((prev) => (prev > 0 ? prev - 1 : images.length - 1))}
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/65 hover:bg-black/90 active:scale-95 text-white flex items-center justify-center transition-all backdrop-blur-xs shadow-md z-10 cursor-pointer border border-white/20"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="15 18 9 12 15 6" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      aria-label={locale === "en" ? "Next photo" : "ඊළඟ ඡායාරූපය"}
                      onClick={() => setActivePhotoIdx((prev) => (prev < images.length - 1 ? prev + 1 : 0))}
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/65 hover:bg-black/90 active:scale-95 text-white flex items-center justify-center transition-all backdrop-blur-xs shadow-md z-10 cursor-pointer border border-white/20"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  </>
                )}
              </div>

              {/* 3 Interactive Photo Thumbnails (Photo 1, Photo 2, Photo 3) */}
              {images.length > 1 && (
                <div className="grid grid-cols-3 gap-2.5">
                  {images.slice(0, 3).map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActivePhotoIdx(idx)}
                      className={`relative aspect-[16/10] rounded-xl overflow-hidden border-2 transition-all cursor-pointer p-0 bg-[var(--bg)] ${
                        activePhotoIdx === idx
                          ? "border-[#FFC20E] ring-2 ring-[#FFC20E]/40 shadow-xs scale-[1.02]"
                          : "border-[var(--line)] opacity-70 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`Photo ${idx + 1}`}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = PLACEHOLDER_VEHICLE_IMAGE;
                        }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ui-card p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-black px-2.5 py-1 rounded-md bg-[var(--y3)] text-[#5B4300] border border-[var(--y2)]">
                      {selectedVehicle.plate}
                    </span>
                  </div>
                  <h2 className="ui-title mt-2">
                    {vehicleName(selectedVehicle.vehicleType || "", selectedVehicle.plate)}
                  </h2>
                  {selectedVehicle.driverName ? (
                    <p className="text-xs text-[var(--mut)] mt-1">
                      {locale === "en" ? "Driver / Owner: " : "රියදුරු / හිමිකරු: "}
                      <span className="font-semibold text-[var(--ink)]">{selectedVehicle.driverName}</span>
                      {selectedVehicle.driverPhone ? ` · ${selectedVehicle.driverPhone}` : ""}
                    </p>
                  ) : null}
                </div>

                {(selectedVehicle as any).isAvailable !== false ? (
                  <button
                    type="button"
                    onClick={() => setView("booking-form")}
                    className="ui-btn"
                  >
                    {locale === "en" ? (bus ? "Book this bus" : "Book this lorry") : "වෙන්කරන්න"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-5 py-2.5 rounded-xl bg-neutral-200 text-neutral-500 text-xs font-bold border-0 cursor-not-allowed opacity-75"
                  >
                    {locale === "en" ? "Currently Unavailable" : "දැනට සේවයේ නැත"}
                  </button>
                )}
              </div>

              {/* Grid of All Real Vehicle Specs From App */}
              {bus ? (
                <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
                  {busFeatures(selectedVehicle, locale).map((feature) => (
                    <li key={feature} className="flex items-center justify-center rounded-[18px] bg-[#FFF5D2] px-2 py-4 text-center text-[14px] font-bold leading-tight text-[var(--ink)]">
                      {feature}
                    </li>
                  ))}
                </ul>
              ) : (
              <div className="grid grid-cols-2 gap-3">
                {/* 1. Cargo Dimensions / Size (දිග/පළල/උස) */}
                <div className="flex flex-col gap-1 rounded-[18px] bg-[#FFF5D2] p-4">
                  <span className="text-[13px] text-[#6F6A5A]">
                    {locale === "en" ? "Cargo size" : "ප්‍රමාණය"}
                  </span>
                  <span className="text-[16px] font-bold text-[var(--ink)]">
                    {tidySize(selectedVehicle.capacity) || "-"}
                  </span>
                </div>

                {/* 2. Max Load Weight (ගත හැකි උපරිම බර) */}
                <div className="flex flex-col gap-1 rounded-[18px] bg-[#FFF5D2] p-4">
                  <span className="text-[13px] text-[#6F6A5A]">
                    {locale === "en" ? "Payload" : "ධාරිතාව"}
                  </span>
                  <span className="text-[16px] font-bold text-[var(--ink)]">
                    {tidyWeight(selectedVehicle.maxWeight) || "-"}
                  </span>
                </div>

              </div>
              )}

              {/* Vehicle Details & Features (විශේෂාංග සහ විස්තර) */}
              {selectedVehicle.description && !bus ? (
                <div className="flex flex-col gap-1 rounded-[18px] bg-[#FFF5D2] p-4 text-xs">
                  <span className="text-[13px] text-[#6F6A5A]">
                    {locale === "en" ? "Details" : "විස්තර"}
                  </span>
                  <p className="text-xs text-[var(--ink)] leading-relaxed whitespace-pre-wrap font-medium">
                    {selectedVehicle.description}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        );
      })()}

      {/* VIEW 3: STREAMLINED BOOKING FORM WITH CALENDAR & GPS */}
      {view === "booking-form" && selectedVehicle && (() => {
        return (
          <form onSubmit={handleSubmitBooking} className="flex flex-col gap-6">
            {/* The lorry being booked */}
            <div className="ui-card flex items-center gap-4 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getCutoutImageForLorry(selectedVehicle)}
                alt=""
                className="h-auto w-[38%] max-w-[190px] flex-none object-contain"
              />
              <div className="min-w-0 flex-1">
                <h2 className="ui-title truncate">{vehicleName(selectedVehicle.vehicleType || "", selectedVehicle.plate)}</h2>
                <p className="m-0 text-[14px] text-[#6F6A5A]">
                  {[selectedVehicle.plate, bus ? busFeatures(selectedVehicle, locale)[0] : tidyWeight(selectedVehicle.maxWeight)].filter(Boolean).join(" · ")}
                </p>
                <button
                  type="button"
                  onClick={() => setView("fleet")}
                  className="mt-1 cursor-pointer border-0 bg-transparent p-0 py-1 text-[14px] font-bold text-[#1D1B16] underline underline-offset-4"
                >
                  {locale === "en" ? "Change" : "වෙනස් කරන්න"}
                </button>
              </div>
            </div>

            {selectedVehicle.isAvailable === false && (
              <p role="alert" className="m-0 rounded-[18px] bg-[#FBE0E0] p-4 text-[14px] font-semibold text-[#A32626]">
                {locale === "en" ? "This vehicle is unavailable. Please choose another." : "මේ වාහනය දැනට නැත. වෙනත් එකක් තෝරන්න."}
              </p>
            )}

          {/* Location Details Section: Badu Ganna Thana & Badu Baana Thana */}
          <div className="ui-card p-5 flex flex-col gap-4">
            <h2 className="ui-title">
              {locale === "en" ? "Trip" : "ගමන"}
            </h2>

            {/* Badu Ganna Thana (Pickup) with Live GPS button */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="book-pickup-place" className="ui-label">
                  {locale === "en" ? "Pickup" : bus ? "නගින තැන" : "බඩු පටවන තැන"}
                </label>
              </div>

              <PlaceInput
                id="book-pickup-place"
                name="pickup"
                required
                aria-label="Pickup location"
                                value={form.pickup}
                onChange={(pickup) => setForm((prev) => ({ ...prev, pickup }))}
                point={pickupAt}
                onPoint={setPickupPoint}
                onChoose={() => setPickupPin(null)}
                locale={locale}
                className="ui-field"
              />
              <LocationPicker
                label={locale === "en" ? "Pickup location" : bus ? "නගින ස්ථානය" : "බඩු ගන්නා ස්ථානය"}
                address={form.pickup}
                pin={pickupPin}
                near={pickupPoint}
                onChange={setPickupPin}
                locale={locale}
              />

            </div>

            {/* Badu Baana Thana (Destination) */}
            <div>
              <label htmlFor="book-destination-place" className="ui-label">
                {locale === "en" ? "Drop-off" : bus ? "බහින තැන" : "බඩු බාන තැන"}
              </label>
              <PlaceInput
                id="book-destination-place"
                name="destination"
                required
                aria-label="Delivery destination"
                                value={form.destination}
                onChange={(destination) => setForm((prev) => ({ ...prev, destination }))}
                point={dropAt}
                onPoint={setDropPoint}
                onChoose={() => setDropPin(null)}
                locale={locale}
                className="ui-field"
              />
              <LocationPicker
                label={locale === "en" ? "Drop-off location" : bus ? "බහින ස්ථානය" : "බඩු බාන ස්ථානය"}
                address={form.destination}
                pin={dropPin}
                near={dropPoint}
                onChange={setDropPin}
                locale={locale}
              />
            </div>

            <TripDirectionSelect
              name="vehicle-trip-direction"
              value={form.tripDirection}
              onChange={(tripDirection) => setForm((prev) => ({ ...prev, tripDirection }))}
              locale={locale}
            />
          </div>

          {/* Simple Booking Date Input (No calendar or date locking — Admin allocates exact time & rider on review) */}
          <div className="ui-card p-5 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label
                  htmlFor="individual-booking-date"
                  className="ui-label"
                >
                  {locale === "en" ? "Date" : "දිනය"}
                </label>
                <input
                  id="individual-booking-date"
                  type="date"
                  required
                  min={todayYmd()}
                  value={form.date}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      date: nextDate,
                      dates: nextDate ? [nextDate] : [],
                    }));
                  }}
                  className="ui-field"
                />
              </div>

            </div>
          </div>

          {/* Customer Contact & Cargo Notes */}
          <div className="ui-card p-5 flex flex-col gap-4">
            <div>
              <h2 className="ui-title">
                {locale === "en" ? "Your details" : "ඔබේ විස්තර"}
              </h2>
            </div>

            {/* Mobile Phone, Customer Name & National ID Number (NIC) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="book-phone" className="ui-label">
                  {locale === "en" ? "Phone" : "දුරකථන අංකය"}
                </label>
                <input
                  id="book-phone"
                  name="phone"
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div>
                <label htmlFor="book-nic" className="ui-label">
                  {locale === "en" ? "NIC" : "හැඳුනුම්පත් අංකය"}
                </label>
                <input
                  id="book-nic"
                  name="idNumber"
                  type="text"
                  required
                  value={form.idNumber}
                  onChange={(e) => setForm({ ...form, idNumber: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div>
                <label htmlFor="book-customer-name" className="ui-label">
                  {locale === "en" ? "Name" : "නම"}
                </label>
                <input
                  id="book-customer-name"
                  name="customerName"
                  type="text"
                  required
                  autoComplete="name"
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                  className="ui-field"
                />
              </div>
            </div>

            {/* Nature of Cargo & Days Needed */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {bus ? (
              <div>
                <label htmlFor="book-passengers" className="ui-label">
                  {locale === "en" ? "Passengers" : "මගීන් ගණන"}
                </label>
                <input
                  id="book-passengers"
                  name="passengers"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={busSeats(selectedVehicle) || undefined}
                  value={passengers}
                  onChange={(e) => setPassengers(e.target.value)}
                  className="ui-field"
                />
              </div>
              ) : (
              <div>
                <label htmlFor="book-cargo-nature" className="ui-label">
                  {locale === "en" ? "Goods" : "භාණ්ඩ වර්ගය"}
                </label>
                <select
                  id="book-cargo-nature"
                  name="cargoNature"
                  value={form.cargoNature}
                  onChange={(e) => setForm({ ...form, cargoNature: e.target.value })}
                  className="ui-field"
                >
                  <option value="ගෘහ භාණ්ඩ / ලී බඩු (Furniture & Household Goods)">
                    {locale === "en" ? "Furniture & Household Goods" : "ගෘහ භාණ්ඩ / ලී බඩු"}
                  </option>
                  <option value="එළවළු / පලතුරු / ආහාර ද්‍රව්‍ය (Produce & Perishables)">
                    {locale === "en" ? "Produce & Perishable Food" : "එළවළු / පලතුරු / ආහාර ද්‍රව්‍ය"}
                  </option>
                  <option value="ඉදිකිරීම් ද්‍රව්‍ය / හාඩ්වෙයාර් (Construction & Hardware)">
                    {locale === "en" ? "Construction & Hardware Items" : "ඉදිකිරීම් ද්‍රව්‍ය / හාඩ්වෙයාර්"}
                  </option>
                  <option value="යන්ත්‍රෝපකරණ / කාර්මික භාණ්ඩ (Machinery & Industrial Equipment)">
                    {locale === "en" ? "Machinery & Industrial Equipment" : "යන්ත්‍රෝපකරණ / කාර්මික භාණ්ඩ"}
                  </option>
                  <option value="වීදුරු / බිඳෙනසුලු භාණ්ඩ (Fragile Goods & Glassware)">
                    {locale === "en" ? "Fragile Goods & Glassware" : "වීදුරු / බිඳෙනසුලු භාණ්ඩ"}
                  </option>
                  <option value="ඇඟලුම් / රෙදිපිළි (Garments & Textiles)">
                    {locale === "en" ? "Garments & Textiles" : "ඇඟලුම් / රෙදිපිළි"}
                  </option>
                  <option value="සාමාන්‍ය භාණ්ඩ (General Merchandise)">
                    {locale === "en" ? "General Merchandise / Other" : "වෙනත් සාමාන්‍ය භාණ්ඩ"}
                  </option>
                </select>
              </div>
              )}

              <div>
                <label htmlFor="book-days-needed" className="ui-label">
                  {locale === "en" ? "Days" : "දින ගණන"}
                </label>
                <select
                  id="book-days-needed"
                  name="daysNeeded"
                  value={form.daysNeeded}
                  onChange={(e) => setForm({ ...form, daysNeeded: e.target.value })}
                  className="ui-field"
                >
                  <option value="1">{locale === "en" ? "1 Day" : "දින 1යි"}</option>
                  <option value="2">{locale === "en" ? "2 Days" : "දින 2ක්"}</option>
                  <option value="3">{locale === "en" ? "3 Days" : "දින 3ක්"}</option>
                  <option value="4">{locale === "en" ? "4 Days" : "දින 4ක්"}</option>
                  <option value="5">{locale === "en" ? "5 Days" : "දින 5ක්"}</option>
                  <option value="7">{locale === "en" ? "1 Week (7 Days)" : "සතියක් (දින 7ක්)"}</option>
                </select>
              </div>
            </div>

            {/* Estimated Cargo Weight & Helpers: not for a bus */}
            {!bus && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor="book-cargo-weight" className="ui-label">
                  {locale === "en" ? "Weight (optional)" : "බර (අනිවාර්ය නැත)"}
                </label>
                <input
                  id="book-cargo-weight"
                  name="cargoWeight"
                  type="text"
                  value={form.cargoWeight}
                  onChange={(e) => setForm({ ...form, cargoWeight: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div>
                <label htmlFor="book-helpers-count" className="ui-label">
                  {locale === "en" ? "Helpers" : "සහායකයින්"}
                </label>
                <select
                  id="book-helpers-count"
                  name="helpersCount"
                  value={form.helpersCount}
                  onChange={(e) => setForm({ ...form, helpersCount: e.target.value })}
                  className="ui-field"
                >
                  <option value="0">{locale === "en" ? "None" : "අවශ්‍ය නැත"}</option>
                  <option value="1">{locale === "en" ? "1 helper" : "එක් අයෙක්"}</option>
                  <option value="2">{locale === "en" ? "2 helpers" : "දෙදෙනෙක්"}</option>
                </select>
              </div>
            </div>
            )}

            <div>
              <label htmlFor="book-notes" className="ui-label">
                {locale === "en" ? "Notes (optional)" : "සටහන් (අනිවාර්ය නැත)"}
              </label>
              <textarea
                id="book-notes"
                name="notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="ui-field"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || (form.dates.length === 0 && !form.date)}
              className="ui-btn-dark mt-2 min-h-[56px]"
            >
              {submitting
                ? (locale === "en" ? "Submitting Booking..." : "වෙන්කිරීම සටහන් කරමින්...")
                : (locale === "en" ? "Send booking" : "වෙන්කිරීම යවන්න")}
            </button>
          </div>
        </form>
      );
    })()}

      {/* VIEW 4: BOOKING SUCCESS */}
      {view === "booking-success" && submittedBooking && (
        <div className="ui-card p-7 text-center flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#E6F4EA] border border-[#CEEAD6] flex items-center justify-center text-[#137333]">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] flex flex-col items-center gap-1.5 w-full max-w-sm">
            <span className="text-[13px] text-[#6F6A5A]">
              {locale === "en" ? "Tracking ID" : "ලුහුබැඳීමේ අංකය"}
            </span>
            <span className="font-mono text-xl font-black text-[#5B4300]">
              {submittedBooking.trackingId}
            </span>
            {submittedBooking.plate && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
                <span className="font-mono font-black px-2 py-0.5 rounded bg-[var(--y3)] text-[#5B4300] border border-[var(--y2)]">
                  {submittedBooking.plate}
                </span>
                {submittedBooking.dates && submittedBooking.dates.length > 0 && (
                  <span className="font-semibold text-[var(--ink)]">
                    {submittedBooking.dates.join(", ")}
                  </span>
                )}
              </div>
            )}
            <span className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              {locale === "en" ? "Pending Head Office Approval" : "ප්‍රධාන කාර්යාලයේ අනුමැතිය අපේක්ෂාවෙන්"}
            </span>
          </div>

          <p className="m-0 max-w-md text-[14px] text-[#6F6A5A]">
            {locale === "en" ? "We will send the price to your account." : "මිල ඔබේ ගිණුමට එවනවා."}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/login"
              className="ui-btn"
            >
              {locale === "en" ? "My bookings" : "මගේ වෙන්කිරීම්"}
            </Link>
            <button
              type="button"
              onClick={() => {
                setSelectedVehicle(null);
                setForm({
                  pickup: "",
                  destination: "",
                  tripDirection: "one_way",
                  date: "",
                  dates: [],
                  phone: profile?.phone || "",
                  customerName:
                    profile?.name && profile.name !== "Valued Customer" ? profile.name : "",
                  idNumber: profile?.idNumber || "",
                  cargoNature: DEFAULT_CARGO_NATURE,
                  daysNeeded: "1",
                  cargoWeight: "",
                  helpersCount: "0",
                  notes: "",
                });
                setPickupPin(null);
                setDropPin(null);
                setPickupPoint(null);
                setDropPoint(null);
                setView("fleet");
              }}
              className="ui-btn-plain"
            >
              {locale === "en" ? "Book another" : "තවත් එකක්"}
            </button>
          </div>
        </div>
      )}

      {/* VIEW 5: TRACK BOOKING */}
      {view === "track" && (
        <div className="flex flex-col gap-5">
          <form onSubmit={handleTrack} className="flex gap-2">
            <input
              id="book-track-query"
              name="trackQuery"
              aria-label={locale === "en" ? "Enter Tracking ID or Phone" : "ලුහුබැඳීමේ අංකය හෝ දුරකථන අංකය"}
              type="text"
              placeholder={locale === "en" ? "Tracking ID or phone" : "අංකය හෝ දුරකථනය"}
              value={trackQuery}
              onChange={(e) => setTrackQuery(e.target.value)}
              className="ui-field min-w-0 flex-1 !bg-white"
            />
            <button
              type="submit"
              disabled={trackLoading}
              className="ui-btn"
            >
              {trackLoading ? "..." : (locale === "en" ? "Search" : "සොයන්න")}
            </button>
          </form>

          {trackError && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-semibold">
              {trackError}
            </div>
          )}

          {trackResults && trackResults.length > 0 && (
            <div className="flex flex-col gap-3">
              {trackResults.map((res) => {
                const statusLabel =
                  res.status === "awaiting_payment"
                    ? locale === "en"
                      ? "Quoted — Pay & Upload Slip"
                      : "මිල ගණන් එවා ඇත — ගෙවා Slip එවන්න"
                    : res.status === "payment_submitted"
                    ? locale === "en"
                      ? "Payment Slip Under Review"
                      : "ගෙවීම් Slip පරීක්ෂා කරමින්"
                    : res.status === "accepted" || res.status === "booked" || res.status === "confirmed"
                    ? locale === "en"
                      ? "Approved"
                      : "අනුමත කළා"
                    : res.status === "assigned"
                    ? locale === "en"
                      ? "Rider Assigned"
                      : "රයිඩර් වෙන්කළා"
                    : res.status === "in_transit"
                    ? locale === "en"
                      ? "In Transit"
                      : "ගමනේ යෙදෙමින්"
                    : res.status === "delivered"
                    ? locale === "en"
                      ? "Delivered"
                      : "භාර දුන්නා"
                    : res.status === "cancelled"
                    ? locale === "en"
                      ? "Cancelled"
                      : "අවලංගු කළා"
                    : locale === "en"
                    ? "Pending Quote / Review"
                    : "මිල ගණන් අපේක්ෂාවෙන්";

                return (
                  <div key={res.id} className="ui-card p-5 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black">{res.id}</span>
                        {res.assignedLorryPlate && (
                          <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded bg-[var(--y3)] text-[#5B4300] border border-[var(--y2)]">
                            {res.assignedLorryPlate}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-[#5B4300]">{statusLabel}</span>
                    </div>
                    <div className="text-xs text-[var(--mut)]">
                      <span>{res.pickup} → {res.destination}</span>
                      <TripDirectionBadge value={res.tripDirection} className="ml-2" />
                      <span className="ml-3 font-semibold">Date: {res.date}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </PageBody>
    </main>
  );
}

export default function BookVehiclePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs font-bold text-[var(--mut)]">Loading booking system...</div>}>
      <BookVehicleContent />
    </Suspense>
  );
}
