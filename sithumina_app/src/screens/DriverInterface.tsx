import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
  Linking,
  AppState,
} from "react-native";
import * as Location from "expo-location";
import {
  DriverRecord,
  VehicleOption,
  fetchDriverVehicleOptions,
  claimLiveVehicle,
  updateLorryGpsLocation,
  updateLorryTripStatus,
  updateLorryLiveTripDetails,
  stopLorryLiveBroadcasting,
  updateBookingDispatch,
  getCargoSpace,
  saveCargoSpace,
  LiveTripDetails,
  resolveSafeLorryDocId,
} from "../services/database";
import { db } from "../config/firebase";
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  query,
  where,
} from "firebase/firestore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  startGpsTracking,
  stopGpsTracking,
  detachGpsCallback,
  saveTrackingContext,
  loadTrackingContext,
  clearTrackingContext,
  getCurrentGpsPosition,
  GpsCoordinate,
} from "../services/location";
import {
  startRinging,
  stopRinging,
  registerForDispatchPush,
  unregisterDispatchPush,
} from "../services/alerts";
import { apiFetch } from "../config/api";
import { SriLankaMapViewer, MapLorryItem } from "../components/SriLankaMapViewer";
import CityAutocomplete from "../components/CityAutocomplete";
import PinMapModal, { type PinnedPlace } from "../components/PinMapModal";
import { tripDirectionLabel, tripDirectionOf, type TripDirection } from "../services/trip-direction";
import { helpersLabel, helpersOf } from "../services/helpers-needed";
import { UpcomingTrips, type UpcomingTrip } from "../components/UpcomingTrips";
import { CityEntry } from "../data/sri-lanka-cities";
import { bookingPoint, navigationLinks, type MapPoint, type ResolvedPlace, type TripEnd } from "../services/geo-places";
import { geocodePlace, knownPoint, locatePlace, rememberPlace, saveJobPin } from "../services/places";

/** A place being pinned on the full-screen map. */
type PinTarget =
  | { kind: "start" | "end" | "via" }
  | { kind: "jobPickup" | "jobDropoff" | "jobVia"; dispatchId: string };
import { primaryBookingOf, sharedLoadLabel } from "../services/shared-load";
import {
  STANDBY_FOR_MS,
  loadOnlinePreference,
  saveOnlinePreference,
  type OnlinePreference,
} from "../services/availability";

/** A vehicle number the office or the driver really entered, not a placeholder. */
const isRealPlate = (plate?: string) => {
  const p = String(plate || "").trim().toUpperCase();
  return Boolean(p) && !p.startsWith("WP-R") && !p.startsWith("WP LK-XXXX");
};

interface DriverInterfaceProps {
  driver: DriverRecord;
  onLogout: () => void;
}

export const DriverInterface: React.FC<DriverInterfaceProps> = ({
  driver,
  onLogout,
}) => {
  const [busyDispatchId, setBusyDispatchId] = useState<string | null>(null);
  const autoTrackingRef = useRef(false);
  const [dispatchViaInput, setDispatchViaInput] = useState<Record<string, string>>({});
  // GPS State
  const [isTracking, setIsTracking] = useState(false);
  const [currentCoords, setCurrentCoords] = useState<GpsCoordinate | null>(null);
  const [currentCity, setCurrentCity] = useState<string>("Detecting location...");
  const [lastSyncTime, setLastSyncTime] = useState<string>("Not yet synced");
  const [syncCount, setSyncCount] = useState(0);
  const [syncingNow, setSyncingNow] = useState(false);

  // Modal & Trip States
  const [modalVisible, setModalVisible] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false); // false = Empty, true = Loaded

  // Go-online form
  const [startLoc, setStartLoc] = useState("");
  const [endLoc, setEndLoc] = useState("");
  const [emptyTime, setEmptyTime] = useState("");
  const [finalDest, setFinalDest] = useState("");
  const [availSpace, setAvailSpace] = useState("Full (100%)");
  const [availKg, setAvailKg] = useState("3,000 Kg");
  const [spaceNotes, setSpaceNotes] = useState("");
  const [formHasSpace, setFormHasSpace] = useState(true);
  // What customers see now
  const [spaceOpen, setSpaceOpen] = useState(true);
  const [savingSpace, setSavingSpace] = useState(false);

  // The driver's own Online switch; undefined until read from the phone
  const [preference, setPreference] = useState<OnlinePreference | null | undefined>(undefined);
  const preferenceRef = useRef<OnlinePreference | null>(null);
  const resumingRef = useRef(false);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [listingMode, setListingMode] = useState<"gps" | "standby">("gps");
  const [standInput, setStandInput] = useState("");
  const [switching, setSwitching] = useState(false);
  const [hasFreezer, setHasFreezer] = useState(false);
  const [hasHelper, setHasHelper] = useState(true);

  // Via Town waypoints & autocomplete input
  const [viaWaypoints, setViaWaypoints] = useState<Array<{ name: string; lat?: number; lng?: number }>>([]);
  // The field being pinned on the full-screen map, if any
  const [pinTarget, setPinTarget] = useState<PinTarget | null>(null);
  const [viaInput, setViaInput] = useState("");

  // Real Vehicle Number: Never default to dummy WP-R1001
  const initialPlate =
    driver.plate && !driver.plate.toUpperCase().startsWith("WP-R") && !driver.plate.toUpperCase().startsWith("WP LK-XXXX")
      ? driver.plate
      : "";
  const [enteredVehiclePlate, setEnteredVehiclePlate] = useState(initialPlate);
  // Outside-owner plates owned by this account; company riders choose from all company fleet vehicles.
  const [officePlate, setOfficePlate] = useState(initialPlate);
  const [ownedPlates, setOwnedPlates] = useState<string[]>([]);
  const [fleetVehicleOptions, setFleetVehicleOptions] = useState<VehicleOption[]>([]);
  const [loadingVehicleOptions, setLoadingVehicleOptions] = useState(true);

  const refreshVehicleOptions = useCallback(async () => {
    setLoadingVehicleOptions(true);
    try {
      const res = await fetchDriverVehicleOptions();
      if (res.success) {
        setFleetVehicleOptions(res.vehicles);
      }
    } finally {
      setLoadingVehicleOptions(false);
    }
  }, []);

  useEffect(() => {
    void refreshVehicleOptions();
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") void refreshVehicleOptions();
    });
    return () => sub.remove();
  }, [refreshVehicleOptions]);

  const combinedVehicleOptions: VehicleOption[] = (() => {
    const byKey = new Map<string, VehicleOption>();
    for (const v of fleetVehicleOptions) {
      const k = v.plate.replace(/[^A-Z0-9]/gi, "").toUpperCase();
      if (k) byKey.set(k, v);
    }
    for (const raw of [officePlate, ...ownedPlates].filter(isRealPlate)) {
      const plate = raw.trim().toUpperCase();
      const k = plate.replace(/[^A-Z0-9]/gi, "").toUpperCase();
      if (k && !byKey.has(k)) {
        byKey.set(k, {
          id: `lorry-${k.toLowerCase()}`,
          plate,
          vehicleType: driver.vehicleType || "Lorry Fleet",
          isOutsideLorry: ownedPlates.some((p) => p.replace(/[^A-Z0-9]/gi, "").toUpperCase() === k),
          inUseByOther: false,
          myActive: false,
        });
      }
    }
    return Array.from(byKey.values());
  })();
  const isOutsideFixed = Boolean(
    combinedVehicleOptions.length === 1 && combinedVehicleOptions[0]?.isOutsideLorry
  );
  const vehicleOptions = combinedVehicleOptions.map((v) => v.plate);
  const vehicleOptionsKey = vehicleOptions.join("|");

  const plateStorageKey = `@sithumina_driver_real_plate_${(driver.driverId || driver.id || "default").toUpperCase()}`;

  // Load persistently stored per-driver vehicle plate ONLY when driver record lacks a plate
  useEffect(() => {
    if (initialPlate) return;
    AsyncStorage.getItem(plateStorageKey).then((saved) => {
      if (saved && saved.trim()) {
        const cleaned = saved.trim().toUpperCase();
        setEnteredVehiclePlate(cleaned);
        driverRef.current.plate = cleaned;
      }
    });
  }, [initialPlate, plateStorageKey]);

  // Active confirmed trip summary
  const [activeTrip, setActiveTrip] = useState<LiveTripDetails | null>(null);
  const activeTripRef = useRef<LiveTripDetails | null>(null);
  activeTripRef.current = activeTrip;

  const [liveDriver, setLiveDriver] = useState<DriverRecord>(() => ({
    ...driver,
    lorryId: resolveSafeLorryDocId(
      driver.lorryId,
      driver.plate,
      driver.driverId || driver.id
    ),
  }));

  const driverRef = useRef(liveDriver);
  driverRef.current = liveDriver;

  // Keep driver profile synced live from Firestore drivers/{driverId} so cached sessions heal automatically
  useEffect(() => {
    const targetId = String(driver.driverId || driver.id || "").trim();
    if (!targetId || targetId.includes("/")) return;
    const unsub = onSnapshot(
      doc(db, "drivers", targetId),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        setLiveDriver((prev) => {
          const nextName = String(d.name || "").trim();
          const nextPhone = String(d.phone || "").trim();
          const nextPlate = String(d.plate || "").trim();
          if (nextPlate) setOfficePlate(nextPlate.toUpperCase());
          const nextDriverId = String(d.driverId || targetId);
          return {
            ...prev,
            driverId: nextDriverId,
            name:
              nextName && nextName !== "Driver" && nextName !== "Unassigned"
                ? nextName
                : prev.name,
            phone: nextPhone || prev.phone,
            plate: nextPlate || prev.plate,
            vehicleType: d.vehicleType || prev.vehicleType,
            route: d.route || prev.route,
            lorryId: resolveSafeLorryDocId(
              d.lorryId || prev.lorryId,
              nextPlate || prev.plate,
              nextDriverId
            ),
          };
        });
      },
      () => {}
    );
    return () => unsub();
  }, [driver.driverId, driver.id]);

  // ---- Dispatch notifications from head office ----
  interface DispatchRecord {
    id: string;
    bookingId: string;
    riderId?: string;
    driverId?: string;
    driverName?: string;
    driverPhone?: string;
    assignedPlate?: string;
    /** The lorry given to this booking, whatever the driver usually drives. */
    vehicleId?: string;
    customerName: string;
    customerPhone: string;
    pickupCity: string;
    deliveryCity: string;
    pickupLat?: number;
    pickupLng?: number;
    deliveryLat?: number;
    deliveryLng?: number;
    cargo: string;
    vehicleType: string;
    date: string;
    dates?: string[];
    status: string;
    tripRole?: "primary" | "return";
    parentBookingId?: string;
    bookingCategory?: string;
    primaryBookingNumber?: string;
    loadedAt?: number;
    /** The coordinates are exact enough to navigate to. */
    pickupFromGps?: boolean;
    dropoffPinned?: boolean;
    cashDue?: number;
    externalFare?: boolean;
    hasPaymentSlip?: boolean;
    paymentSlipStatus?: string;
    quotedAmount?: number;
    pendingAmount?: number;
    advanceAmount?: number;
    distanceKm?: number;
    tripDirection?: TripDirection;
    waypoints?: Array<{ name: string; lat?: number; lng?: number }>;
    /** The rider's own name for a spot they pinned. */
    pickupPinLabel?: string;
    dropoffPinLabel?: string;
    travelRoute?: string;
    createdAt: number;
    updatedAt?: number;
    startTime?: string;
    endTime?: string;
    cargoNature?: string;
    cargoWeight?: string;
    helpersNeeded?: boolean;
    helpersCount?: string;
  }
  const [jobs, setJobs] = useState<DispatchRecord[]>([]);
  // "scheduled" jobs wait quietly under Upcoming Trips; everything else is live
  const pendingDispatches = jobs.filter((d) => d.status !== "scheduled");
  const upcomingTrips = jobs
    .filter((d) => d.status === "scheduled")
    .sort((a, b) => `${a.date} ${a.startTime || ""}`.localeCompare(`${b.date} ${b.startTime || ""}`));

  const normalizePlateKey = (plate?: string): string =>
    String(plate || "")
      .trim()
      .replace(/[^A-Z0-9]/gi, "")
      .toUpperCase();

  const normalizePhoneTail9 = (phone?: string): string => {
    const digits = String(phone || "").replace(/\D/g, "");
    return digits.length >= 9 ? digits.slice(-9) : digits;
  };

  useEffect(() => {
    const myId = String(driver.driverId || driver.id || "").trim();
    const driverIdLower = myId.toLowerCase();
    const driverNameLower = String(driver.name || "").trim().toLowerCase();
    const driverPhone9 = normalizePhoneTail9(driver.phone);

    const matchedLorryIds = new Set<string>();
    if (driver.lorryId) matchedLorryIds.add(driver.lorryId);
    if (driverIdLower) matchedLorryIds.add(`lorry-${driverIdLower}`);

    const matchedPlates = new Set<string>();
    const initialNormPlate = normalizePlateKey(driver.plate);
    if (initialNormPlate && !initialNormPlate.startsWith("WPR") && !initialNormPlate.startsWith("WPLKXXXX")) {
      matchedPlates.add(initialNormPlate);
      matchedLorryIds.add(`lorry-${initialNormPlate.toLowerCase()}`);
    }
    const activeEnteredNorm = normalizePlateKey(enteredVehiclePlate);
    if (activeEnteredNorm) {
      matchedPlates.add(activeEnteredNorm);
      matchedLorryIds.add(`lorry-${activeEnteredNorm.toLowerCase()}`);
    }

    let fleetLorryIds = new Set<string>(matchedLorryIds);
    let fleetPlates = new Set<string>(matchedPlates);
    let individualBookingIds = new Set<string>();
    let latestSnapDocs: Array<{ id: string; data: Record<string, any> }> = [];

    const recomputeDispatches = () => {
      const byBooking = new Map<string, DispatchRecord>();
      for (const entry of latestSnapDocs) {
        const data = entry.data;
        const bookingId = String(
          data.bookingId || (entry.id.startsWith("dispatch-") ? entry.id.replace(/^dispatch-/, "") : entry.id)
        );
        const st = String(data.status || "pending_acceptance").toLowerCase();
        if (
          st !== "scheduled" &&
          st !== "pending_acceptance" &&
          st !== "accepted" &&
          st !== "goods_collected" &&
          st !== "in_transit"
        ) {
          continue;
        }

        const dRiderId = String(data.riderId || "").trim();
        const dDriverId = String(data.driverId || "").trim();
        const dPlateNorm = normalizePlateKey(data.assignedPlate || data.vehiclePlate || "");
        const dPhone9 = normalizePhoneTail9(data.driverPhone);

        const belongsToDriver =
          (dRiderId && fleetLorryIds.has(dRiderId)) ||
          (myId && dDriverId === myId) ||
          (dPlateNorm && fleetPlates.has(dPlateNorm)) ||
          (driverPhone9 && dPhone9 === driverPhone9);

        if (!belongsToDriver) continue;

        const rec: DispatchRecord = {
          id: entry.id,
          bookingId,
          riderId: dRiderId || undefined,
          driverId: data.driverId || undefined,
          driverName:
            data.driverName && data.driverName !== "Driver" && data.driverName !== "Unassigned"
              ? data.driverName
              : undefined,
          driverPhone: data.driverPhone || undefined,
          assignedPlate: data.assignedPlate || data.vehiclePlate || undefined,
          vehicleId: data.vehicleId || undefined,
          customerName: data.customerName || "Customer",
          customerPhone: data.customerPhone || "",
          pickupCity: data.pickupCity || "",
          deliveryCity: data.deliveryCity || "",
          pickupLat: bookingPoint(data, "pickup")?.lat,
          pickupLng: bookingPoint(data, "pickup")?.lng,
          deliveryLat: bookingPoint(data, "dropoff")?.lat,
          deliveryLng: bookingPoint(data, "dropoff")?.lng,
          cargo: data.cargo || "",
          vehicleType: data.vehicleType || "",
          date: data.date || "",
          dates: Array.isArray(data.dates) ? data.dates : undefined,
          status: st,
          tripRole: data.tripRole === "return" ? "return" : "primary",
          parentBookingId: data.parentBookingId || "",
          bookingCategory: data.bookingCategory || "",
          primaryBookingNumber: data.primaryBookingNumber || "",
          pickupFromGps: data.pickupFromGps === true,
          dropoffPinned: data.dropoffPinned === true,
          cashDue: Number(data.cashDue) || 0,
          externalFare: data.externalFare === true,
          loadedAt: Number(data.loadedAt) || (st === "goods_collected" ? Number(data.updatedAt) || 1 : 0),
          hasPaymentSlip: Boolean(
            data.hasPaymentSlip ||
            data.paymentSlipStatus === "approved" ||
            data.paymentSlipStatus === "pending" ||
            data.paymentSlipStatus === "manual_approved" ||
            data.paymentSlipStatus === "cash_pending" ||
            data.paymentSlipId
          ),
          paymentSlipStatus: data.paymentSlipStatus || "",
          quotedAmount: typeof data.quotedAmount === "number" ? data.quotedAmount : undefined,
          pendingAmount: typeof data.pendingAmount === "number" ? data.pendingAmount : undefined,
          advanceAmount: typeof data.advanceAmount === "number" ? data.advanceAmount : undefined,
          distanceKm: typeof data.distanceKm === "number" ? data.distanceKm : (Number(data.distanceKm) || undefined),
          tripDirection: tripDirectionOf(data.tripDirection),
          waypoints: Array.isArray(data.waypoints) ? data.waypoints : undefined,
          pickupPinLabel: data.pickupFromGps || data.pickupPinned ? String(data.pickupPinLabel || "") : "",
          dropoffPinLabel: data.dropoffPinned ? String(data.dropoffPinLabel || "") : "",
          travelRoute: data.travelRoute || "",
          startTime: data.startTime || "",
          endTime: data.endTime || "",
          cargoNature: data.cargoNature || "",
          cargoWeight: data.cargoWeight || "",
          helpersNeeded: helpersOf(data).helpersNeeded,
          helpersCount: String(helpersOf(data).helpersCount),
          createdAt: Number(data.createdAt) || Date.now(),
          updatedAt: Number(data.updatedAt) || Number(data.createdAt) || 0,
        };

        const existing = byBooking.get(bookingId);
        const preferCandidate =
          !existing ||
          (entry.id.startsWith("dispatch-") && !existing.id.startsWith("dispatch-")) ||
          ((rec.updatedAt || 0) > (existing.updatedAt || 0) && entry.id.startsWith("dispatch-") === existing.id.startsWith("dispatch-"));

        if (preferCandidate) {
          byBooking.set(bookingId, rec);
        }
      }

      const items = Array.from(byBooking.values()).sort((a, b) => {
        const weight = (s: string) => (s === "pending_acceptance" ? 0 : s === "accepted" ? 1 : 2);
        const diff = weight(a.status) - weight(b.status);
        if (diff !== 0) return diff;
        // Primary trip first, then attached return legs
        if (a.tripRole !== b.tripRole) return a.tripRole === "return" ? 1 : -1;
        return b.createdAt - a.createdAt;
      });
      setJobs(items);

    };

    const unsubFleet = onSnapshot(
      query(collection(db, "lorries_registry"), where("driverId", "==", myId)),
      (snap) => {
        const nextIds = new Set<string>(matchedLorryIds);
        const nextPlates = new Set<string>(matchedPlates);
        snap.forEach((d) => {
          const data = d.data();
          const fDriverId = String(data.driverId || "").trim();
          const fDriverName = String(data.driverName || "").trim().toLowerCase();
          const fPhone9 = normalizePhoneTail9(data.driverPhone);
          const fPlateNorm = normalizePlateKey(data.plate);

          if (
            (myId && fDriverId === myId) ||
            (driverNameLower && fDriverName === driverNameLower) ||
            (driverPhone9 && fPhone9 === driverPhone9) ||
            (fPlateNorm && matchedPlates.has(fPlateNorm))
          ) {
            nextIds.add(d.id);
            if (data.id) nextIds.add(String(data.id));
            if (fPlateNorm) {
              nextPlates.add(fPlateNorm);
              nextIds.add(`lorry-${fPlateNorm.toLowerCase()}`);
            }
          }
        });
        setOwnedPlates(snap.docs.map((d) => String(d.data().plate || "")));
        fleetLorryIds = nextIds;
        fleetPlates = nextPlates;
        recomputeDispatches();
      },
      () => {
        // Ignore if offline or rule prevents read
      }
    );

    // Individual vehicle bookings are handled completely by Admin and never streamed to driver phones
    const unsubBookingsGuard = () => {};

    // A driver can only read the jobs addressed to them
    const unsubDispatches = onSnapshot(
      query(collection(db, "dispatches"), where("driverId", "==", myId)),
      (snap) => {
        latestSnapDocs = snap.docs.map((d) => ({
          id: d.id,
          data: d.data() as Record<string, any>,
        }));
        recomputeDispatches();
        setJobsLoaded(true);
      },
      (err: any) => {
        if (err?.code !== "permission-denied" && !err?.message?.includes("insufficient permissions")) {
          console.warn("Dispatch subscription notice:", err);
        }
      }
    );

    return () => {
      unsubFleet();
      unsubBookingsGuard();
      unsubDispatches();
    };
  }, [driver.driverId, driver.id, driver.lorryId, driver.name, driver.phone, driver.plate, enteredVehiclePlate]);

  const resolvePlateForDispatch = (dispatch: DispatchRecord) =>
    dispatch.assignedPlate ||
    (enteredVehiclePlate && enteredVehiclePlate.trim().toUpperCase()) ||
    liveDriver.plate ||
    driver.plate ||
    "";

  const cleanRealDriverName = (name?: string) => {
    const t = String(name || "").trim();
    return t && t !== "Driver" && t !== "Unassigned" ? t : "";
  };

  const resolveDriverIdentity = (dispatch: DispatchRecord) => {
    const resolvedName =
      cleanRealDriverName(liveDriver.name) ||
      cleanRealDriverName(driver.name) ||
      cleanRealDriverName(dispatch.driverName) ||
      "";
    const resolvedPhone =
      String(liveDriver.phone || "").trim() ||
      String(driver.phone || "").trim() ||
      String(dispatch.driverPhone || "").trim() ||
      "";
    return {
      driverId: liveDriver.driverId || driver.driverId,
      driverName: resolvedName || undefined,
      driverPhone: resolvedPhone || undefined,
    };
  };

  const runTripAction = async (
    dispatch: DispatchRecord,
    action: "accept" | "decline" | "loaded" | "collect_cash" | "complete"
  ): Promise<boolean> => {
    if (busyDispatchId) return false;
    setBusyDispatchId(dispatch.id);
    try {
      const identity = resolveDriverIdentity(dispatch);
      const res = await apiFetch(
        "/api/trips",
        {
          method: "POST",
          body: JSON.stringify({
            dispatchId: dispatch.id,
            action,
            driverId: identity.driverId,
            plate: resolvePlateForDispatch(dispatch),
          }),
        },
        20000
      );
      if (!res.success) {
        Alert.alert("Could not update trip", res.error || "Check your connection and try again.");
        return false;
      }
      return true;
    } finally {
      setBusyDispatchId(null);
    }
  };

  const handleAcceptDispatch = async (dispatch: DispatchRecord) => {
    if (await runTripAction(dispatch, "accept")) {
      stopRinging();
      const primary = primaryBookingOf(dispatch);
      Alert.alert(
        primary ? "Shared Load Accepted" : dispatch.tripRole === "return" ? "Return Booking Accepted" : "Ride Accepted",
        `${primary ? `${sharedLoadLabel(primary)}. ` : ""}Go to the pickup point. Tap Loaded once the goods are on board.`
      );
    }
  };

  const handleLoadedDispatch = async (dispatch: DispatchRecord) => {
    if (await runTripAction(dispatch, "loaded")) {
      Alert.alert("Loaded", "The customer and Admin can now see that the goods are in transit.");
    }
  };

  /** Saves a booking's intermediate towns where the office reads them: its dispatch and the booking. */
  const writeDispatchWaypoints = async (
    dispatch: DispatchRecord,
    nextWaypoints: Array<{ name: string; lat?: number; lng?: number }>
  ) => {
    const travelRoute = nextWaypoints.length > 0 ? "via " + nextWaypoints.map((w) => w.name).join(" → ") : "";
    await setDoc(
      doc(db, "dispatches", dispatch.id),
      { waypoints: nextWaypoints, travelRoute, updatedAt: Date.now() },
      { merge: true }
    );
    if (dispatch.bookingId) {
      await updateBookingDispatch({
        id: dispatch.bookingId,
        status: "in_transit",
        waypoints: nextWaypoints,
        travelRoute,
      });
    }
  };

  const handleAddDispatchViaTown = async (dispatch: DispatchRecord, chosen: { name: string; lat?: number; lng?: number }) => {
    // Route text is split on commas, so a via town goes by its name alone
    const city = { ...chosen, name: chosen.name.split(",")[0].trim() };
    const curWaypoints = dispatch.waypoints || [];
    if (curWaypoints.length >= 3) {
      Alert.alert("Limit Reached", "You can select up to 3 intermediate towns only.");
      return;
    }
    if (curWaypoints.some((w) => w.name.toLowerCase() === city.name.toLowerCase())) {
      return;
    }
    // A town typed by name only is kept by name; the office sees it all the same
    const placed = Number.isFinite(city.lat) && Number.isFinite(city.lng);
    const nextWaypoints = [...curWaypoints, placed ? { name: city.name, lat: city.lat, lng: city.lng } : { name: city.name }];
    if (!city.name) return;
    try {
      await writeDispatchWaypoints(dispatch, nextWaypoints);
    } catch (e) {
      console.warn("Failed to save waypoint:", e);
    }
  };

  const handleRemoveDispatchViaTown = async (dispatch: DispatchRecord, index: number) => {
    const curWaypoints = dispatch.waypoints || [];
    const nextWaypoints = curWaypoints.filter((_, idx) => idx !== index);
    try {
      await writeDispatchWaypoints(dispatch, nextWaypoints);
    } catch (e) {
      console.warn("Failed to remove waypoint:", e);
    }
  };

  const handleCashCollected = (dispatch: DispatchRecord) => {
    const amount = `Rs. ${(dispatch.cashDue || 0).toLocaleString()}`;
    Alert.alert("Confirm Cash", `Did you receive ${amount} in cash for ${dispatch.bookingId}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Cash Collected",
        onPress: async () => {
          if (await runTripAction(dispatch, "collect_cash")) {
            Alert.alert("Recorded", `${amount} recorded as collected in cash.`);
          }
        },
      },
    ]);
  };

  const handleCompleteDispatch = async (dispatch: DispatchRecord) => {
    if (await runTripAction(dispatch, "complete")) {
      const running = pendingDispatches.filter((d) => d.id !== dispatch.id && d.status !== "pending_acceptance");
      Alert.alert(
        running.length ? "Stop Completed" : "Trip Completed",
        `Booking ${dispatch.bookingId} has been marked as dropped and completed.${
          running.length ? ` Still running: ${running.map((d) => d.bookingId).join(", ")}.` : ""
        }`
      );
    }
  };

  const handleDeclineDispatch = async (dispatch: DispatchRecord) => {
    await runTripAction(dispatch, "decline");
  };

  const handleAcceptUpcoming = async (trip: UpcomingTrip) => {
    const dispatch = jobs.find((d) => d.id === trip.id);
    if (!dispatch) return; // Already taken back by the office
    // Same as accepting a ringing job: it becomes the active trip, and any ring stops
    if (await runTripAction(dispatch, "accept")) {
      stopRinging();
      const primary = primaryBookingOf(dispatch);
      Alert.alert(
        primary ? "Shared Load Started" : dispatch.tripRole === "return" ? "Return Booking Started" : "Trip Started",
        `${primary ? `${sharedLoadLabel(primary)}. ` : ""}Go to the pickup point. Tap Loaded once the goods are on board.`
      );
    }
  };

  const handleDeclineUpcoming = async (trip: UpcomingTrip) => {
    const dispatch = jobs.find((d) => d.id === trip.id);
    if (!dispatch) return; // Already taken back by the office
    if (await runTripAction(dispatch, "decline")) {
      Alert.alert("Office Notified", `${trip.bookingId} will be given to another rider.`);
    }
  };

  // Ring for as long as any new job is waiting for an answer
  const hasWaitingJob = pendingDispatches.some((d) => d.status === "pending_acceptance");
  useEffect(() => {
    if (hasWaitingJob) startRinging();
    else stopRinging();
  }, [hasWaitingJob]);
  useEffect(() => () => stopRinging(), []);

  useEffect(() => {
    registerForDispatchPush(String(driver.driverId || driver.id || ""));
  }, [driver.driverId, driver.id]);

  // Places saved without coordinates are looked up, scoped to Sri Lanka
  const [lookedUp, setLookedUp] = useState<Record<string, ResolvedPlace>>({});
  const unplaced = Array.from(
    new Set(
      jobs.flatMap((d) => [
        bookingPoint(d, "pickup") ? "" : d.pickupCity,
        bookingPoint(d, "dropoff") ? "" : d.deliveryCity,
      ])
    )
  ).filter(Boolean);
  const unplacedKey = unplaced.join("|");
  useEffect(() => {
    let current = true;
    for (const text of unplaced) {
      if (lookedUp[text]) continue;
      geocodePlace(text).then((place) => {
        if (current && place) setLookedUp((found) => ({ ...found, [text]: place }));
      });
    }
    return () => {
      current = false;
    };
  }, [unplacedKey]);

  /** Where one end of a job is: saved on it, looked up, or the listed town. */
  const jobPoint = (d: DispatchRecord, end: TripEnd): MapPoint | null => {
    const text = end === "pickup" ? d.pickupCity : d.deliveryCity;
    const saved = bookingPoint(d, end) || lookedUp[text];
    if (saved) return saved;
    const town = knownPoint(text);
    return town ? { lat: town[0], lng: town[1], exact: false } : null;
  };

  const openGoogleMaps = (d: DispatchRecord, end: TripEnd) => {
    const links = navigationLinks(jobPoint(d, end), end === "pickup" ? d.pickupCity : d.deliveryCity);
    // Turn-by-turn starts straight away in the Google Maps app; the web link is the fallback
    const start =
      Platform.OS === "android"
        ? Linking.openURL(links.app).catch(() => Linking.openURL(links.web))
        : Linking.openURL(links.web);
    start.catch(() => {
      Alert.alert("Error", "Could not open Google Maps.");
    });
  };

  const navigateUpcoming = (trip: UpcomingTrip, end: TripEnd) => {
    const dispatch = jobs.find((d) => d.id === trip.id);
    if (dispatch) openGoogleMaps(dispatch, end);
  };

  const customerMapPins = jobs
    .filter((d) => ["scheduled", "pending_acceptance", "accepted", "in_transit", "goods_collected"].includes(d.status))
    .flatMap((d) => {
      const pins: any[] = [];
      const upcoming = d.status === "scheduled";
      const legTag = `${upcoming ? "UPCOMING " : ""}${d.tripRole === "return" ? "RETURN " : ""}`;
      const note = (p: MapPoint) => (p.exact ? "" : " · approximate position");

      const pickup = jobPoint(d, "pickup");
      if (pickup) {
        pins.push({
          lat: pickup.lat,
          lng: pickup.lng,
          kind: "pickup",
          isNext: !upcoming && !d.loadedAt,
          title: `${legTag}Pickup: ${d.customerName || "Customer"}`,
          subtitle: `${d.pickupCity} (${d.bookingId})${note(pickup)}`,
          bookingId: d.bookingId,
          phone: d.customerPhone,
          packageDetails: d.cargo || d.vehicleType,
        });
      }

      const dropoff = jobPoint(d, "dropoff");
      if (dropoff) {
        pins.push({
          lat: dropoff.lat,
          lng: dropoff.lng,
          kind: "dropoff",
          isNext: !upcoming && Boolean(d.loadedAt),
          title: `${legTag}Drop-off: ${d.deliveryCity}`,
          subtitle: `Deliver to ${d.customerName || "Customer"}${note(dropoff)}`,
          bookingId: d.bookingId,
          phone: d.customerPhone,
          packageDetails: d.cargo || d.vehicleType,
        });
      }

      if (Array.isArray(d.waypoints)) {
        d.waypoints.forEach((wp, idx) => {
          if (typeof wp.lat === "number" && typeof wp.lng === "number") {
            pins.push({
              lat: wp.lat,
              lng: wp.lng,
              kind: "via",
              title: `Via ${idx + 1}: ${wp.name}`,
              subtitle: `Intermediate waypoint ${idx + 1}`,
              bookingId: d.bookingId,
            });
          }
        });
      }

      return pins;
    });

  const chosenPlate =
    activeTrip?.plate ||
    (enteredVehiclePlate && enteredVehiclePlate.trim().toUpperCase()) ||
    liveDriver.plate ||
    driver.plate;

  // Initial GPS location fetch with high satellite accuracy on mount
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const pos = await getCurrentGpsPosition();
        if (pos && isMounted) {
          setCurrentCoords(pos);
          try {
            const geocode = await Location.reverseGeocodeAsync({
              latitude: pos.latitude,
              longitude: pos.longitude,
            });
            if (geocode && geocode.length > 0 && isMounted) {
              const p = geocode[0];
              const cityName = p.city || p.subregion || p.district || "Sri Lanka";
              setCurrentCity(cityName);
              setStartLoc((typed) => typed || cityName);
            }
          } catch {
            if (isMounted) {
              setCurrentCity(`${pos.latitude.toFixed(4)}°N, ${pos.longitude.toFixed(4)}°E`);
            }
          }
        }
      } catch {
        // Fallback
      }
    })();

    return () => {
      isMounted = false;
      // The broadcast carries on without this screen
      detachGpsCallback();
    };
  }, []);

  // Handle live continuous GPS streaming
  const handleLocationUpdate = async (coord: GpsCoordinate) => {
    setCurrentCoords(coord);
    try {
      const curTrip = activeTripRef.current;
      const curDrv = driverRef.current;
      const realPlate =
        curTrip?.plate ||
        enteredVehiclePlate.trim().toUpperCase() ||
        curDrv.plate ||
        driver.plate ||
        "";
      if (!realPlate) return;
      const effectivePlate = realPlate;
      const safeLorryId = resolveSafeLorryDocId(
        curTrip?.lorryId || curDrv.lorryId || driver.lorryId,
        realPlate,
        curDrv.driverId || driver.driverId
      );
      if (!safeLorryId) return;

      const from = curTrip ? curTrip.startLocation : startLoc.trim();
      const to = curTrip ? curTrip.endLocation : "";
      const meta = {
        plate: effectivePlate,
        driverName: cleanRealDriverName(curDrv.name) || curDrv.driverId,
        driverId: curDrv.driverId,
        driverPhone: curDrv.phone || "",
        route: from && to ? `${from} → ${to}` : from || driver.route || "Island-wide Fleet",
        status: (curTrip?.status || (isLoaded ? "on_trip" : "empty")) as "empty" | "on_trip",
        // The lorry being driven now, which a booking may set apart from the profile's
        vehicleType: curTrip?.vehicleType || driver.vehicleType || "Lorry Fleet",
        capacity: curTrip?.availableCapacityKg || availKg || "Standard Payload",
        startLocation: from,
        endLocation: to,
        routeFrom: from,
        routeTo: to,
        startLat: curTrip?.startLat,
        startLng: curTrip?.startLng,
        endLat: curTrip?.endLat,
        endLng: curTrip?.endLng,
        travelRoute: curTrip?.travelRoute,
        viaWaypoints: curTrip?.viaWaypoints,
        emptyTime: curTrip?.emptyTime,
        returnRoute: curTrip?.returnRoute,
        finalDestination: curTrip?.finalDestination,
        availableSpace: curTrip?.availableSpace,
        availableCapacityKg: curTrip?.availableCapacityKg,
        hasFreezer: curTrip?.hasFreezer,
        hasHelper: curTrip?.hasHelper,
        spaceNotes: curTrip?.spaceNotes,
        liveMode: curTrip?.liveMode,
      };

      await saveTrackingContext({ lorryId: safeLorryId, meta, auto: autoTrackingRef.current });
      await updateLorryGpsLocation(
        safeLorryId,
        coord.latitude,
        coord.longitude,
        coord.heading,
        coord.speed,
        meta
      );
      setSyncCount((prev) => prev + 1);
      setLastSyncTime(new Date().toLocaleTimeString());
    } catch (err) {
      console.warn("Failed to stream GPS:", err);
    }
  };

  const currentCoordsRef = useRef<GpsCoordinate | null>(currentCoords);
  currentCoordsRef.current = currentCoords;

  const isTrackingRef = useRef(isTracking);
  isTrackingRef.current = isTracking;

  const rememberOnline = (next: OnlinePreference | null) => {
    preferenceRef.current = next;
    setPreference(next);
    return saveOnlinePreference(String(driver.driverId || driver.id || ""), next);
  };

  /** The broadcast of a lorry that is free for hire, with no route. */
  const availableTrip = (
    plate: string,
    position: GpsCoordinate | null,
    over: Partial<LiveTripDetails> = {}
  ): LiveTripDetails => ({
    lorryId: resolveSafeLorryDocId(driverRef.current.lorryId || driver.lorryId, plate, driver.driverId),
    driverId: driver.driverId,
    driverName: driver.name,
    driverPhone: driver.phone || "",
    vehicleType: driver.vehicleType || "Lorry Fleet",
    plate,
    status: "empty",
    startLocation: currentCity !== "Detecting location..." ? currentCity : "Current location",
    endLocation: "",
    startLat: position?.latitude,
    startLng: position?.longitude,
    hasAvailableSpace: true,
    availableSpace: availSpace,
    availableCapacityKg: availKg.trim(),
    hasFreezer,
    hasHelper,
    liveMode: "manual",
    parkedTown: "",
    isLive: true,
    isOnline: true,
    lat: position?.latitude,
    lng: position?.longitude,
    speedKmH: 0,
    heading: position?.heading ?? 0,
    updatedAt: Date.now(),
    ...over,
  });

  const standTrip = (plate: string, place: string, lat: number, lng: number) =>
    availableTrip(plate, null, {
      liveMode: "standby",
      parkedTown: place,
      availabilityMode: "standby",
      startLocation: place,
      startLat: lat,
      startLng: lng,
      lat,
      lng,
    });

  const warnNoLocation = () =>
    Alert.alert("Location Required", "Turn on GPS and allow location access, then switch Online off and on again.");

  /**
   * Broadcast live GPS, as Empty (free for hire) or as Loaded. A loaded lorry keeps its
   * answer on cargo space. False when the position is unavailable.
   */
  const publishAvailable = async (
    plate: string,
    loaded = Boolean(preferenceRef.current?.mode === "gps" && preferenceRef.current.loaded)
  ): Promise<boolean> => {
    const position = (await getCurrentGpsPosition()) || currentCoordsRef.current;
    if (!position) return false;
    const trip = availableTrip(plate, position, loaded ? { status: "on_trip", hasAvailableSpace: spaceOpen } : {});
    setCurrentCoords(position);
    if (!loaded) {
      saveCargoSpace(plate, true, "").catch(() => {});
      setSpaceOpen(true);
    }
    activeTripRef.current = trip;
    setActiveTrip(trip);
    await updateLorryLiveTripDetails(trip);
    const started = await startGpsTracking(handleLocationUpdate);
    setIsTracking(started);
    return started;
  };

  // The app was closed or restarted while the driver was online: carry on
  useEffect(() => {
    let current = true;
    (async () => {
      const myId = String(driver.driverId || driver.id || "");
      let saved = await loadOnlinePreference(myId);
      const context = await loadTrackingContext();
      const mine = context && context.meta.driverId === myId ? context : null;
      // Broadcasting by hand before the switch existed counts as switched on
      if (!saved && mine && !mine.auto) saved = { mode: "gps", plate: mine.meta.plate || driver.plate || "" };
      if (!current) return;
      // A booking trip restarts from its job instead
      const resumes = Boolean(
        saved?.mode === "gps" && mine && !mine.auto && !isTrackingRef.current && !autoTrackingRef.current
      );
      resumingRef.current = resumes;
      preferenceRef.current = saved;
      setPreference(saved);
      if (saved?.plate) setEnteredVehiclePlate(saved.plate);
      if (saved?.mode === "gps") setIsLoaded(Boolean(saved.loaded));

      if (saved?.mode === "standby") {
        // A booking trip already being tracked replaces the stand listing
        if (autoTrackingRef.current) return;
        const { place, lat, lng } = saved.stand;
        setListingMode("standby");
        setStandInput(place);
        const trip = standTrip(saved.plate, place, lat, lng);
        activeTripRef.current = trip;
        setActiveTrip(trip);
        return;
      }
      if (!resumes || !mine) return;
      const m = mine.meta;
      const trip: LiveTripDetails = {
        lorryId: mine.lorryId,
        driverId: myId,
        driverName: m.driverName || driver.name,
        driverPhone: m.driverPhone,
        vehicleType: m.vehicleType,
        plate: m.plate || driver.plate,
        status: m.status || "empty",
        startLocation: m.startLocation || "",
        endLocation: m.endLocation || "",
        startLat: m.startLat,
        startLng: m.startLng,
        endLat: m.endLat,
        endLng: m.endLng,
        travelRoute: m.travelRoute,
        viaWaypoints: m.viaWaypoints,
        emptyTime: m.emptyTime,
        finalDestination: m.finalDestination,
        availableSpace: m.availableSpace,
        availableCapacityKg: m.availableCapacityKg,
        hasFreezer: m.hasFreezer,
        hasHelper: m.hasHelper,
        spaceNotes: m.spaceNotes,
        liveMode: m.liveMode,
        isLive: true,
        isOnline: true,
        updatedAt: Date.now(),
      };
      activeTripRef.current = trip;
      setActiveTrip(trip);
      setEnteredVehiclePlate(trip.plate);
      if (await startGpsTracking(handleLocationUpdate)) setIsTracking(true);
      else warnNoLocation();
      resumingRef.current = false;
    })();
    return () => {
      current = false;
    };
  }, []);

  // Open the Trip Details Modal to start or edit live broadcasting
  const handleOpenLiveModal = () => {
    void refreshVehicleOptions();
    // Going online afresh starts with space available; an edit keeps the current answer
    setFormHasSpace(activeTrip ? spaceOpen : true);
    if (activeTrip) {
      setIsLoaded(activeTrip.status === "on_trip");
      if (activeTrip.plate) setEnteredVehiclePlate(activeTrip.plate);
      setStartLoc(activeTrip.startLocation || "");
      setEndLoc(activeTrip.endLocation || "");
      setViaWaypoints(activeTrip.viaWaypoints || []);
      setEmptyTime(activeTrip.emptyTime || "");
      setFinalDest(activeTrip.finalDestination || "");
      setSpaceNotes(activeTrip.spaceNotes || "");
      if (activeTrip.availableSpace) setAvailSpace(activeTrip.availableSpace);
      if (activeTrip.availableCapacityKg) setAvailKg(activeTrip.availableCapacityKg);
    } else if (!startLoc && currentCity !== "Detecting location...") {
      setStartLoc(currentCity);
    }
    setModalVisible(true);
  };

  /** A via town, typed by name only or with its position. */
  const addVia = (name: string, point: { lat: number; lng: number } | null) => {
    const clean = name.split(",")[0].trim();
    setViaInput("");
    if (!clean || viaWaypoints.length >= 3) return;
    if (viaWaypoints.some((w) => w.name.toLowerCase() === clean.toLowerCase())) return;
    setViaWaypoints([...viaWaypoints, point ? { name: clean, lat: point.lat, lng: point.lng } : { name: clean }]);
  };

  const handleAddViaTown = (chosen: CityEntry) => addVia(chosen.name, chosen);

  /** The full-screen map was saved for the field being pinned. */
  const handlePinned = async (place: PinnedPlace) => {
    const target = pinTarget;
    setPinTarget(null);
    if (!target) return;
    const point = { lat: place.lat, lng: place.lng };
    if (target.kind === "end" || target.kind === "start") {
      // The label now stands for this exact spot when the route is saved
      rememberPlace(place.label, { ...point, exact: true });
      if (target.kind === "end") setEndLoc(place.label);
      else setStartLoc(place.label);
      return;
    }
    if (target.kind === "via") {
      addVia(place.label, point);
      return;
    }
    const dispatchId = "dispatchId" in target ? target.dispatchId : "";
    const dispatch = jobs.find((d) => d.id === dispatchId);
    if (!dispatch) return;
    if (target.kind === "jobVia") {
      handleAddDispatchViaTown(dispatch, { name: place.label, ...point });
      return;
    }
    const end = target.kind === "jobPickup" ? "pickup" : "dropoff";
    const res = await saveJobPin(dispatch.id, end, place);
    if (res.success) {
      Alert.alert("Pin Saved", `${end === "pickup" ? "Pickup" : "Drop-off"} pinned at ${place.label}. Navigation now goes to this spot.`);
    } else {
      Alert.alert("Pin Not Saved", res.error || "Check your connection and try again.");
    }
  };

  const pinJob = pinTarget && "dispatchId" in pinTarget ? jobs.find((d) => d.id === pinTarget.dispatchId) : undefined;
  const pinSetup = (() => {
    if (!pinTarget) return { title: "", label: "", point: null as { lat: number; lng: number } | null };
    switch (pinTarget.kind) {
      case "end":
        return { title: "Pin your destination", label: endLoc, point: null };
      case "start":
        return { title: "Pin your starting point", label: startLoc, point: null };
      case "via":
        return { title: "Pin a via town", label: viaInput, point: null };
      case "jobVia":
        return { title: "Pin a via town for this booking", label: pinJob ? dispatchViaInput[pinJob.id] || "" : "", point: null };
      case "jobPickup":
        return { title: "Pin the exact pickup", label: pinJob?.pickupPinLabel || pinJob?.pickupCity || "", point: pinJob ? jobPoint(pinJob, "pickup") : null };
      case "jobDropoff":
        return { title: "Pin the exact drop-off", label: pinJob?.dropoffPinLabel || pinJob?.deliveryCity || "", point: pinJob ? jobPoint(pinJob, "dropoff") : null };
    }
  })();

  const handleRemoveViaTown = (indexToRemove: number) =>
    setViaWaypoints(viaWaypoints.filter((_, i) => i !== indexToRemove));

  // Confirm Trip and Start Live GPS Streaming
  const handleConfirmStartLive = async () => {
    const chosenPlate = enteredVehiclePlate.trim().toUpperCase();
    if (!chosenPlate) {
      Alert.alert(
        "Select a Lorry (ලොරිය තෝරන්න)",
        "Please select a fleet lorry before going live."
      );
      return;
    }

    const pickedOption = combinedVehicleOptions.find(
      (v) => normalizePlateKey(v.plate) === normalizePlateKey(chosenPlate)
    );
    if (pickedOption?.inUseByOther) {
      Alert.alert(
        "Lorry Unavailable",
        `Lorry ${chosenPlate} is currently live with ${pickedOption.activeDriverName || "another rider"}. Choose a different lorry.`
      );
      void refreshVehicleOptions();
      return;
    }

    setSyncingNow(true);

    const claim = await claimLiveVehicle(chosenPlate, "gps");
    if (!claim.success) {
      setSyncingNow(false);
      Alert.alert(
        "Lorry Unavailable",
        claim.error || `Lorry ${chosenPlate} cannot go live right now. Choose another lorry.`
      );
      void refreshVehicleOptions();
      return;
    }

    const resolvedLorryId = resolveSafeLorryDocId(
      claim.lorryId || driverRef.current.lorryId || driver.lorryId,
      chosenPlate,
      driver.driverId
    );

    // Remember the selected lorry for this live session only (never permanently assign it in drivers collection)
    try {
      await AsyncStorage.setItem(plateStorageKey, chosenPlate);
      const healedDriver: DriverRecord = {
        ...driverRef.current,
        plate: chosenPlate,
        lorryId: resolvedLorryId,
      };
      driverRef.current = healedDriver;
      setLiveDriver(healedDriver);
      AsyncStorage.setItem(
        "sithumina_driver_app_session",
        JSON.stringify({ role: "driver", driver: healedDriver })
      ).catch(() => {});
    } catch {}

    // Ensure we have exact real hardware GPS coordinate before publishing
    let coordsToUse = currentCoords;
    if (!coordsToUse || (coordsToUse.latitude === 6.9271 && coordsToUse.longitude === 79.8612)) {
      try {
        const freshGps = await getCurrentGpsPosition();
        if (freshGps) {
          coordsToUse = freshGps;
          setCurrentCoords(freshGps);
        }
      } catch {}
    }

    // The route is optional; the starting point is where the lorry is unless typed otherwise
    const typedStart = startLoc.trim();
    const here = currentCity !== "Detecting location..." ? currentCity : "Current location";
    const chosenStart = typedStart || here;
    const chosenEnd = endLoc.trim();
    const [startCoords, endCoords] = await Promise.all([
      typedStart && typedStart !== currentCity ? locatePlace(typedStart) : null,
      chosenEnd ? locatePlace(chosenEnd) : null,
    ]);
    const vias = chosenEnd ? viaWaypoints : [];

    const tripData: LiveTripDetails = {
      lorryId: resolvedLorryId,
      driverId: driver.driverId,
      driverName: driver.name,
      driverPhone: driver.phone || "",
      vehicleType: driver.vehicleType || "Lorry Fleet",
      plate: chosenPlate,
      status: isLoaded ? "on_trip" : "empty",
      startLocation: chosenStart,
      endLocation: chosenEnd,
      startLat: startCoords ? startCoords[0] : coordsToUse?.latitude,
      startLng: startCoords ? startCoords[1] : coordsToUse?.longitude,
      endLat: endCoords ? endCoords[0] : undefined,
      endLng: endCoords ? endCoords[1] : undefined,
      travelRoute: vias.length > 0 ? "via " + vias.map((w) => w.name).join(" → ") : "",
      viaWaypoints: vias,
      emptyTime: isLoaded ? emptyTime.trim() : "",
      finalDestination: isLoaded ? finalDest.trim() : "",
      hasAvailableSpace: formHasSpace,
      spaceNotes: spaceNotes.trim(),
      availableSpace: availSpace,
      availableCapacityKg: availKg.trim(),
      hasFreezer,
      hasHelper,
      liveMode: "manual",
      isLive: true,
      isOnline: true,
      lat: coordsToUse?.latitude ?? currentCoords?.latitude ?? 6.9271,
      lng: coordsToUse?.longitude ?? currentCoords?.longitude ?? 79.8612,
      speedKmH: coordsToUse?.speed ?? currentCoords?.speed ?? 0,
      heading: coordsToUse?.heading ?? currentCoords?.heading ?? 0,
      updatedAt: Date.now(),
    };

    // A broadcast the driver starts by hand does not end when a job does
    if (!activeJob) autoTrackingRef.current = false;
    // Saved first, so the screen reads back the new answer
    const space = await saveCargoSpace(chosenPlate, formHasSpace, spaceNotes.trim());
    setSpaceOpen(formHasSpace);
    activeTripRef.current = tripData;
    setActiveTrip(tripData);
    if (!space.success) {
      Alert.alert("Cargo Space Not Saved", space.error || "Check your connection, then set it again below.");
    } else if (chosenEnd && !endCoords) {
      Alert.alert("Destination Not Found", "Choose a suggestion for the destination so customers see your route on the map.");
    }

    // Towns entered on a booking trip are shown on that booking in the office too
    if (activeJob && vias.length > 0) {
      const merged = [...(activeJob.waypoints || [])];
      for (const via of vias) {
        if (merged.length < 3 && !merged.some((w) => w.name.toLowerCase() === via.name.toLowerCase())) merged.push(via);
      }
      if (merged.length !== (activeJob.waypoints || []).length) {
        writeDispatchWaypoints(activeJob, merged).catch((e) => console.warn("Via towns not saved on the booking:", e));
      }
    }

    try {
      // 1. Update full trip specifications in Firestore & API
      await updateLorryLiveTripDetails(tripData);

      // 2. Start continuous GPS broadcasting
      const started = await startGpsTracking(handleLocationUpdate);
      if (started) {
        setIsTracking(true);
        setListingMode("gps");
        await rememberOnline({ mode: "gps", plate: chosenPlate, loaded: isLoaded });
      } else {
        Alert.alert(
          "Permission Required",
          "Please grant Location / GPS permissions in device settings to stream real-time location."
        );
      }
    } catch (e: any) {
      console.warn("Broadcasting start notice:", e);
    }

    setSyncingNow(false);
    setModalVisible(false);
  };

  // Stop Live Broadcasting & immediately remove from website live map & fleet
  const handleStopLive = async () => {
    const activePlate =
      activeTripRef.current?.plate ||
      enteredVehiclePlate.trim().toUpperCase() ||
      driverRef.current.plate ||
      driver.plate;
    const activeLorryId = resolveSafeLorryDocId(
      activeTripRef.current?.lorryId || driverRef.current.lorryId || driver.lorryId,
      activePlate,
      driverRef.current.driverId || driver.driverId
    );
    // Waits for a position already on its way, so it cannot bring the lorry back
    await stopGpsTracking();
    await clearTrackingContext();
    setIsTracking(false);
    activeTripRef.current = null;
    setActiveTrip(null);
    try {
      await stopLorryLiveBroadcasting(activeLorryId, activePlate, driver.driverId);
    } catch (err) {
      console.warn("Failed to stop broadcasting:", err);
    } finally {
      void refreshVehicleOptions();
    }
  };

  const activeJob = pendingDispatches.find((d) => d.status !== "pending_acceptance");
  const activeJobLoaded = Boolean(activeJob && (activeJob.loadedAt || activeJob.status === "goods_collected"));
  const loadedByJobRef = useRef(false);

  // A rider who is online and loads a booking is Loaded until it is dropped
  useEffect(() => {
    if (!activeJobLoaded) return;
    const online = preferenceRef.current;
    if (online?.mode !== "gps" || !isTrackingRef.current || autoTrackingRef.current) return;
    if (activeTripRef.current?.status === "on_trip") return;
    loadedByJobRef.current = true;
    setIsLoaded(true);
    applyLiveStatus(true);
  }, [activeJob?.id, activeJobLoaded]);

  useEffect(() => {
    if (!activeJob) {
      if (loadedByJobRef.current) {
        loadedByJobRef.current = false;
        const online = preferenceRef.current;
        if (online?.mode === "gps" && isTrackingRef.current && !autoTrackingRef.current) {
          setIsLoaded(false);
          applyLiveStatus(false);
        }
      }
      if (autoTrackingRef.current) {
        autoTrackingRef.current = false;
        const online = preferenceRef.current;
        // A driver who switched themselves online stays visible after the job
        if (online?.mode === "gps") {
          const plate = activeTripRef.current?.plate || online.plate;
          // The load is dropped: back to Empty unless the rider says otherwise
          rememberOnline({ mode: "gps", plate, loaded: false });
          setIsLoaded(false);
          publishAvailable(plate, false);
        } else handleStopLive();
      } else if (jobsLoaded && preference?.mode === "gps" && !isTrackingRef.current && !resumingRef.current) {
        // Switched on, but nothing is running: the app closed during a job that has since ended
        publishAvailable(preference.plate).then((started) => started || warnNoLocation());
      }
      return;
    }
    if (preferenceRef.current?.mode === "standby") {
      rememberOnline(null);
      setListingMode("gps");
      Alert.alert("Stand Listing Ended", "A booking trip has started. Switch Online on to stay visible after the drop-off.");
    }
    // A rider who is online has set their own status and route; a booking never changes them
    if (isTrackingRef.current && !autoTrackingRef.current) return;
    // A trip that is still starting up is not started twice
    if (autoTrackingRef.current && !isTrackingRef.current) return;
    // Already following jobs: the next one is followed when the first ends
    const following = isTrackingRef.current;
    autoTrackingRef.current = true;
    (async () => {
      const plate = resolvePlateForDispatch(activeJob);
      if (plate) {
        await claimLiveVehicle(plate, "trip").catch(() => {});
      }
      // The lorry for this booking replaces the usual one while the trip lasts: a
      // broadcast under another lorry is taken off the map
      const previous = activeTripRef.current;
      if (previous && normalizePlateKey(previous.plate) !== normalizePlateKey(plate)) {
        await stopLorryLiveBroadcasting(previous.lorryId, previous.plate, driver.driverId).catch(() => {});
      }
      const position = await getCurrentGpsPosition();
      const trip: LiveTripDetails = {
        // Named after this lorry, never after the rider's profile
        lorryId: resolveSafeLorryDocId(undefined, plate, driver.driverId),
        driverId: driver.driverId,
        driverName: driver.name,
        driverPhone: driver.phone || "",
        vehicleType: activeJob.vehicleType || driver.vehicleType || "Lorry Fleet",
        plate,
        status: "on_trip",
        // A driver who switched themselves online stays listed after the trip; otherwise the trip is the reason
        liveMode: preferenceRef.current?.mode === "gps" ? "manual" : "trip",
        // The booking's pickup and drop-off belong to the customer and the office. The map
        // shows the lorry alone until the rider sets a route of their own.
        startLocation: "",
        endLocation: "",
        hasAvailableSpace: (await getCargoSpace(plate)) ?? true,
        spaceNotes: activeTripRef.current?.spaceNotes || "",
        isLive: true,
        isOnline: true,
        lat: position?.latitude ?? activeJob.pickupLat ?? 6.9271,
        lng: position?.longitude ?? activeJob.pickupLng ?? 79.8612,
        speedKmH: position?.speed ?? 0,
        heading: position?.heading ?? 0,
        updatedAt: Date.now(),
      };
      activeTripRef.current = trip;
      setActiveTrip(trip);
      try {
        await updateLorryLiveTripDetails(trip);
        if (following) return;
        if (await startGpsTracking(handleLocationUpdate)) {
          setIsTracking(true);
        } else {
          autoTrackingRef.current = false;
          Alert.alert("Location Required", "Allow location access so this trip shows on the live map.");
        }
      } catch (e) {
        autoTrackingRef.current = false;
        console.warn("Automatic trip tracking could not start:", e);
      }
    })();
  }, [activeJob?.id, jobsLoaded, preference?.mode]);

  const spacePlate = activeTrip?.plate || (activeJob ? resolvePlateForDispatch(activeJob) : "");
  useEffect(() => {
    if (!spacePlate) return;
    let current = true;
    const read = () => {
      if (AppState.currentState !== "active") return;
      getCargoSpace(spacePlate).then((open) => {
        if (current && open !== undefined) setSpaceOpen(open ?? true);
      });
    };
    read();
    // The office can change this too
    const timer = setInterval(read, 60000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [spacePlate, activeJob?.id]);

  const handleSetSpace = async (open: boolean) => {
    if (savingSpace || open === spaceOpen) return;
    setSavingSpace(true);
    setSpaceOpen(open);
    const res = await saveCargoSpace(spacePlate, open);
    if (!res.success) {
      setSpaceOpen(!open);
      Alert.alert("Not Saved", res.error || "Check your connection and try again.");
    }
    setSavingSpace(false);
  };

  /** Online as Loaded or Empty (the choice on screen unless given). */
  const goOnlineLive = async (asLoaded?: boolean) => {
    const loaded = typeof asLoaded === "boolean" ? asLoaded : isLoaded;
    const plate = enteredVehiclePlate.trim().toUpperCase();
    if (!plate) {
      Alert.alert("Select a Lorry", "Choose a fleet lorry below before going online.");
      handleOpenLiveModal();
      return;
    }
    setSwitching(true);
    const claim = await claimLiveVehicle(plate, "gps");
    if (!claim.success) {
      setSwitching(false);
      Alert.alert(
        "Lorry Unavailable",
        claim.error || `Lorry ${plate} is currently live with another rider.`
      );
      void refreshVehicleOptions();
      return;
    }
    setListingMode("gps");
    // Stops the job watcher from starting a second broadcast meanwhile
    resumingRef.current = true;
    await rememberOnline({ mode: "gps", plate, loaded });
    // A running booking trip is already shown; the setting takes over after it
    if (!(activeJob && isTrackingRef.current) && !(await publishAvailable(plate, loaded))) {
      await rememberOnline(null);
      await stopLorryLiveBroadcasting(claim.lorryId || "", plate, driver.driverId).catch(() => {});
      Alert.alert("Location Required", "Turn on GPS and allow location access, then switch Online on again.");
    }
    resumingRef.current = false;
    setSwitching(false);
    void refreshVehicleOptions();
  };

  /** Changes a lorry that is already online between Loaded and Empty, with nothing else touched. */
  const applyLiveStatus = async (loaded: boolean) => {
    const online = preferenceRef.current;
    if (online?.mode !== "gps") return;
    await rememberOnline({ ...online, loaded });
    const current = activeTripRef.current;
    if (!current) return;
    if (!loaded) {
      saveCargoSpace(current.plate, true, "").catch(() => {});
      setSpaceOpen(true);
    }
    const next: LiveTripDetails = {
      ...current,
      status: loaded ? "on_trip" : "empty",
      liveMode: "manual",
      hasAvailableSpace: loaded ? spaceOpen : true,
      ...(loaded ? {} : { emptyTime: "", finalDestination: "" }),
      updatedAt: Date.now(),
    };
    activeTripRef.current = next;
    setActiveTrip(next);
    await updateLorryLiveTripDetails(next).catch((e) => console.warn("Status could not be sent:", e));
  };

  /** Loaded, Empty or Parking: the rider says what the lorry is doing. */
  const chooseStatus = (choice: "loaded" | "empty" | "parking") => {
    if (switching) return;
    if (choice === "parking") {
      // Needs a town: the listing starts when it is chosen and confirmed
      setListingMode("standby");
      return;
    }
    const loaded = choice === "loaded";
    setIsLoaded(loaded);
    setListingMode("gps");
    const online = preferenceRef.current;
    if (online?.mode === "gps") applyLiveStatus(loaded);
    // Leaving a stand takes effect at once
    else if (online?.mode === "standby") goOnlineLive(loaded);
  };

  const goOnlineAtStand = async () => {
    const plate = enteredVehiclePlate.trim().toUpperCase();
    const place = standInput.trim();
    if (!plate) {
      Alert.alert("Vehicle Number Required", "Choose your vehicle first: tap Set Route and Cargo Details.");
      return;
    }
    if (activeJob) {
      Alert.alert("Booking Trip Running", "Finish your booking trip before listing yourself at a stand.");
      return;
    }
    if (!place) {
      Alert.alert("Stand Location Required", "Type the town or stand where you are waiting.");
      return;
    }
    setSwitching(true);
    const claim = await claimLiveVehicle(plate, "standby");
    if (!claim.success) {
      setSwitching(false);
      Alert.alert(
        "Lorry Unavailable",
        claim.error || `Lorry ${plate} is currently live with another rider.`
      );
      void refreshVehicleOptions();
      return;
    }
    const point = await locatePlace(place);
    if (!point) {
      await stopLorryLiveBroadcasting(claim.lorryId || "", plate, driver.driverId).catch(() => {});
      setSwitching(false);
      Alert.alert("Place Not Found", "Choose one of the suggested places.");
      return;
    }
    autoTrackingRef.current = false;
    await stopGpsTracking();
    await clearTrackingContext();
    setIsTracking(false);
    const trip = standTrip(plate, place, point[0], point[1]);
    saveCargoSpace(plate, true, "").catch(() => {});
    setSpaceOpen(true);
    activeTripRef.current = trip;
    setActiveTrip(trip);
    await rememberOnline({
      mode: "standby",
      plate,
      stand: { place, lat: point[0], lng: point[1], until: Date.now() + STANDBY_FOR_MS },
    });
    await updateLorryLiveTripDetails(trip);
    setSwitching(false);
    void refreshVehicleOptions();
  };

  const goOffline = async () => {
    setSwitching(true);
    await rememberOnline(null);
    if (activeJob && isTrackingRef.current) {
      autoTrackingRef.current = true;
      Alert.alert("Booking Trip Still Shown", "Your lorry stays on the map until you drop this load.");
    } else {
      await handleStopLive();
    }
    setSwitching(false);
  };

  const switchedOn = Boolean(preference);
  const onlineStatus =
    preference?.mode === "standby"
      ? `Parked at ${preference.stand.place}. Listed until ${new Date(preference.stand.until).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}. GPS is off.`
      : switchedOn
        ? isTracking
          ? "Online. Customers can see you, also with the phone locked."
          : "Starting your location..."
        : isTracking
          ? "Shown for your booking trip. Switch on to stay online after it."
          : "Offline. Customers cannot see you.";

  // Outside-owner lorries stay fixed to their owner; company riders keep whichever free lorry they chose or had active.
  useEffect(() => {
    if (isTracking || combinedVehicleOptions.length === 0) return;
    if (isOutsideFixed) {
      const own = combinedVehicleOptions[0].plate;
      if (normalizePlateKey(enteredVehiclePlate) !== normalizePlateKey(own)) {
        setEnteredVehiclePlate(own);
      }
      return;
    }
    const activeOwn = combinedVehicleOptions.find((v) => v.myActive);
    if (activeOwn && normalizePlateKey(enteredVehiclePlate) !== normalizePlateKey(activeOwn.plate)) {
      setEnteredVehiclePlate(activeOwn.plate);
      return;
    }
    const key = normalizePlateKey(enteredVehiclePlate);
    const currentOpt = combinedVehicleOptions.find((v) => normalizePlateKey(v.plate) === key);
    if (currentOpt?.inUseByOther) {
      setEnteredVehiclePlate("");
    }
  }, [vehicleOptionsKey, isTracking, isOutsideFixed]);

  // Safe Logout: Stop broadcasting and remove from live map before logging out
  const handleLogout = async () => {
    await rememberOnline(null);
    const activePlate =
      activeTripRef.current?.plate ||
      enteredVehiclePlate.trim().toUpperCase() ||
      driverRef.current.plate ||
      driver.plate;
    const activeLorryId = resolveSafeLorryDocId(
      activeTripRef.current?.lorryId || driverRef.current.lorryId || driver.lorryId,
      activePlate,
      driverRef.current.driverId || driver.driverId
    );
    await stopGpsTracking();
    await clearTrackingContext();
    setIsTracking(false);
    setActiveTrip(null);
    try {
      // Signing out clears every flag that put this driver's lorries on the map
      await stopLorryLiveBroadcasting(activeLorryId, activePlate, driver.driverId, { everything: true });
    } catch {}
    stopRinging();
    await unregisterDispatchPush(String(driver.driverId || driver.id || ""));
    onLogout();
  };

  // Manual one-off GPS ping
  const handleManualPing = async () => {
    setSyncingNow(true);
    const pos = await getCurrentGpsPosition();
    if (pos) {
      await handleLocationUpdate(pos);
      Alert.alert(
        "GPS Synced",
        `Location updated!\nLat: ${pos.latitude.toFixed(4)}, Lng: ${pos.longitude.toFixed(4)}`
      );
    } else {
      Alert.alert("GPS Error", "Could not fetch current coordinates. Check device GPS.");
    }
    setSyncingNow(false);
  };

  // The route shown is the one being broadcast
  const effStartLocation = (activeTrip?.startLocation || "").trim();
  const effEndLocation = (activeTrip?.endLocation || "").trim();

  // Resolve exact GPS coordinates for origin and destination
  const resolvedStartCoords = (activeTrip?.startLat && activeTrip?.startLng)
    ? [activeTrip.startLat, activeTrip.startLng]
    : knownPoint(effStartLocation);

  const resolvedEndCoords = (activeTrip?.endLat && activeTrip?.endLng)
    ? [activeTrip.endLat, activeTrip.endLng]
    : knownPoint(effEndLocation);

  // Prepare map vehicle item for the live OpenStreetMap view
  const mapLorries: MapLorryItem[] = [
    {
      id: resolveSafeLorryDocId(
        activeTrip?.lorryId || liveDriver.lorryId || driver.lorryId,
        chosenPlate,
        liveDriver.driverId || driver.driverId
      ),
      plate: chosenPlate || "My Lorry",
      route:
        effStartLocation && effEndLocation
          ? `${effStartLocation} → ${effEndLocation}`
          : driver.route || "Current Location",
      driverName: driver.name,
      driverPhone: driver.phone,
      status: activeTrip?.status === "on_trip" || isLoaded ? "On trip" : "Empty",
      lat: currentCoords?.latitude || 6.34099,
      lng: currentCoords?.longitude || 80.56950,
      speedKmH: Math.round(currentCoords?.speed || 0),
      heading: Math.round(currentCoords?.heading || 0),
      isOnline: isTracking,
      startLocation: effStartLocation || (currentCoords ? "Current Location" : "Deniyaya"),
      endLocation: effEndLocation,
      startLat: resolvedStartCoords ? resolvedStartCoords[0] : (currentCoords?.latitude ?? 6.34099),
      startLng: resolvedStartCoords ? resolvedStartCoords[1] : (currentCoords?.longitude ?? 80.56950),
      endLat: resolvedEndCoords ? resolvedEndCoords[0] : undefined,
      endLng: resolvedEndCoords ? resolvedEndCoords[1] : undefined,
      travelRoute: activeTrip?.travelRoute,
      viaWaypoints: activeTrip?.viaWaypoints,
      emptyTime: activeTrip?.emptyTime,
      returnRoute: activeTrip?.returnRoute,
      finalDestination: activeTrip?.finalDestination,
      availableSpace: activeTrip?.availableSpace || availSpace,
      availableCapacityKg: activeTrip?.availableCapacityKg || availKg,
      hasFreezer: activeTrip?.hasFreezer ?? hasFreezer,
      hasHelper: activeTrip?.hasHelper ?? hasHelper,
      // Job pins and their dotted line replace the broadcast route
      hideRoute: customerMapPins.length > 0,
    },
  ];

  const renderVehicleSelector = (canSwitch: boolean, busy: boolean, allowManualFallback: boolean) => (
    <View style={{ marginTop: 4, marginBottom: allowManualFallback ? 14 : 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={allowManualFallback ? styles.inputLabel : styles.statusHeading}>
          {allowManualFallback ? "Select Lorry (ලොරිය තෝරන්න) *" : "Select Lorry (ලොරිය තෝරන්න)"}
        </Text>
        <TouchableOpacity onPress={refreshVehicleOptions} disabled={loadingVehicleOptions || busy}>
          <Text style={{ fontSize: 11.5, fontWeight: "800", color: "#1A56A8" }}>
            {loadingVehicleOptions ? "Refreshing..." : "Refresh"}
          </Text>
        </TouchableOpacity>
      </View>
      {isOutsideFixed ? (
        <View style={styles.lockedVehicle}>
          <Text style={styles.lockedVehiclePlate}>{combinedVehicleOptions[0].plate}</Text>
          <Text style={styles.spaceHint}>Your registered lorry</Text>
        </View>
      ) : combinedVehicleOptions.length > 0 ? (
        <View style={styles.pillSelectionRow}>
          {combinedVehicleOptions.map((opt) => {
            const chosen = normalizePlateKey(opt.plate) === normalizePlateKey(enteredVehiclePlate);
            const blockedByOther = opt.inUseByOther && !chosen;
            const lockedWhileLive = !canSwitch && !chosen;
            return (
              <TouchableOpacity
                key={opt.plate}
                style={[
                  styles.spacePill,
                  chosen && styles.spacePillActive,
                  blockedByOther && { backgroundColor: "#FDECEC", borderColor: "#E57373" },
                  lockedWhileLive && !blockedByOther && { opacity: 0.55 },
                ]}
                disabled={busy}
                onPress={() => {
                  if (opt.inUseByOther) {
                    Alert.alert(
                      "Lorry Unavailable",
                      `Lorry ${opt.plate} is currently live with ${opt.activeDriverName || "another rider"}. Choose another lorry.`
                    );
                    return;
                  }
                  if (!canSwitch && !chosen) {
                    Alert.alert("Go Offline First", "Turn off Go Online before switching to a different lorry.");
                    return;
                  }
                  setEnteredVehiclePlate(opt.plate);
                }}
              >
                <Text
                  style={[
                    styles.spacePillText,
                    chosen && styles.spacePillTextActive,
                    blockedByOther && { color: "#B71C1C" },
                  ]}
                >
                  {opt.plate}
                </Text>
                <Text style={[styles.statusHint, blockedByOther && { color: "#B71C1C", fontWeight: "700" }]}>
                  {opt.inUseByOther ? `Live: ${opt.activeDriverName || "Another rider"}` : opt.vehicleType}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : allowManualFallback ? (
        <TextInput
          style={[styles.formInput, { borderColor: "#FFC20E", borderWidth: 1.5, fontWeight: "800" }]}
          value={enteredVehiclePlate}
          onChangeText={setEnteredVehiclePlate}
          editable={canSwitch}
          autoCapitalize="characters"
          placeholder="e.g. WP LB-4521"
        />
      ) : (
        <Text style={styles.spaceHint}>
          {loadingVehicleOptions ? "Loading fleet lorries..." : "No fleet lorries found. Ask Head Office to add vehicles."}
        </Text>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {/* 1. Header Bar - Vehicle number NOT shown as requested */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.badgeRow}>
            <View style={styles.driverBadge}>
              <Text style={styles.driverBadgeText}>DRIVER ON DUTY</Text>
            </View>
            <View
              style={[
                styles.liveDot,
                isTracking || preference?.mode === "standby" ? styles.dotLive : styles.dotOffline,
              ]}
            />
          </View>
          <Text style={styles.driverName}>{cleanRealDriverName(liveDriver.name) || liveDriver.driverId}</Text>
          <Text style={styles.driverSub}>
            Rider ID: <Text style={styles.monoId}>{liveDriver.driverId}</Text>
          </Text>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
          <Text style={styles.logoutBtnText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
      >
        {/* ONLINE / AVAILABLE SWITCH */}
        <View style={[styles.onlineCard, switchedOn && styles.onlineCardOn]}>
          <TouchableOpacity
            style={styles.onlineRow}
            onPress={switchedOn ? goOffline : listingMode === "standby" ? goOnlineAtStand : () => goOnlineLive()}
            disabled={switching || preference === undefined}
            activeOpacity={0.85}
            accessibilityRole="switch"
            accessibilityLabel="Go Online (Available for Hires)"
            accessibilityState={{ checked: switchedOn }}
            aria-checked={switchedOn}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.onlineTitle}>Go Online (Available for Hires)</Text>
              <Text style={styles.spaceHint}>{onlineStatus}</Text>
            </View>
            {switching ? (
              <ActivityIndicator color="#26231B" />
            ) : (
              <View style={[styles.switchTrack, switchedOn && styles.switchTrackOn]}>
                <View style={styles.switchKnob} />
              </View>
            )}
          </TouchableOpacity>

          {renderVehicleSelector(!switchedOn, switching, false)}

          <Text style={styles.statusHeading}>What is your lorry doing?</Text>
          <View style={styles.pillSelectionRow} accessibilityRole="radiogroup">
            {(
              [
                { key: "loaded", title: "Loaded", hint: "Carrying cargo" },
                { key: "empty", title: "Empty", hint: "Free for hires" },
                { key: "parking", title: "Parking", hint: "Parked at a town" },
              ] as const
            ).map((option) => {
              const selected = (listingMode === "standby" ? "parking" : isLoaded ? "loaded" : "empty") === option.key;
              return (
                <TouchableOpacity
                  key={option.key}
                  style={[styles.spacePill, selected && styles.spacePillActive]}
                  disabled={switching}
                  onPress={() => chooseStatus(option.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  accessibilityLabel={`${option.title}. ${option.hint}`}
                >
                  <Text style={[styles.spacePillText, selected && styles.spacePillTextActive]}>{option.title}</Text>
                  <Text style={styles.statusHint}>{option.hint}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {listingMode === "standby" ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.spaceHint}>
                Be listed at a town or stand without using GPS. The listing lasts 12 hours.
              </Text>
              <CityAutocomplete
                // A fresh field after saving, so the suggestions close
                key={preference?.mode === "standby" ? preference.stand.until : "new"}
                value={standInput}
                onChangeText={setStandInput}
                onSelectCity={(city: CityEntry) => setStandInput(city.name)}
                placeholder="Town or stand where you wait"
                inlineMode={true}
              />
              <TouchableOpacity style={styles.onlineButton} onPress={goOnlineAtStand} disabled={switching}>
                <Text style={styles.onlineButtonText}>
                  {preference?.mode === "standby" ? "Update Stand" : "Go Online at This Stand"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.onlineButton} onPress={handleOpenLiveModal} disabled={switching}>
              <Text style={styles.onlineButtonText}>
                {isTracking ? "Edit Route and Space" : "Set Route and Cargo Details"}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity onPress={() => Linking.openSettings()}>
            <Text style={styles.spaceHint}>
              Stops updating when locked? Set this app's battery use to Unrestricted. Open phone settings
            </Text>
          </TouchableOpacity>
        </View>

        {/* DISPATCH NOTIFICATIONS FROM HEAD OFFICE */}
        {pendingDispatches.length > 0 && pendingDispatches.map((dispatch) => {
          const isPending = dispatch.status === "pending_acceptance";
          const isAccepted = dispatch.status === "accepted";
          const isCollected = dispatch.status === "goods_collected";
          const isInTransit = dispatch.status === "in_transit";
          const isReturn = dispatch.tripRole === "return";
          const isActiveJob = isAccepted || isCollected || isInTransit;
          const isLoadedJob = Boolean(dispatch.loadedAt) || isCollected;
          const isBusy = busyDispatchId === dispatch.id;
          const badgeLabel = isCollected
            ? "LOADED"
            : isInTransit
            ? "TRIP IN TRANSIT"
            : isAccepted
            ? "ACCEPTED / PROCEED TO PICKUP"
            : "NEW BOOKING ASSIGNED";

          return (
            <View
              key={dispatch.id}
              style={[
                styles.dispatchCard,
                (isAccepted || isCollected) ? styles.dispatchCardAccepted : isInTransit ? styles.dispatchCardTransit : null,
              ]}
            >
              <View
                style={[
                  styles.dispatchHeader,
                  (isAccepted || isCollected) ? styles.dispatchHeaderAccepted : isInTransit ? styles.dispatchHeaderTransit : null,
                ]}
              >
                <View style={styles.dispatchBadge}>
                  <Text style={styles.dispatchBadgeText}>{badgeLabel}</Text>
                </View>
                <Text style={styles.dispatchBookingId}>
                  {dispatch.assignedPlate ? `${dispatch.assignedPlate} | ` : ""}
                  {dispatch.bookingId}
                </Text>
              </View>

              <View
                style={[
                  styles.legBanner,
                  isReturn || primaryBookingOf(dispatch) ? styles.legBannerReturn : styles.legBannerPrimary,
                ]}
              >
                <Text style={styles.legBannerText}>
                  {primaryBookingOf(dispatch)
                    ? `SHARED LOAD · ${sharedLoadLabel(primaryBookingOf(dispatch))}`
                    : isReturn
                    ? `↩ RETURN BOOKING · attached to trip ${dispatch.parentBookingId}`
                    : "PRIMARY TRIP"}
                </Text>
                {isActiveJob ? (
                  <Text style={styles.legBannerText}>
                    {isLoadedJob ? "Next stop: DROP-OFF" : "Next stop: PICKUP"}
                  </Text>
                ) : null}
              </View>

              <View style={styles.dispatchBody}>
                <View style={styles.dispatchRow}>
                  <Text style={styles.dispatchLabel}>CUSTOMER</Text>
                  <Text style={styles.dispatchValue}>{dispatch.customerName}</Text>
                </View>
                {dispatch.assignedPlate ? (
                  <View style={styles.dispatchRow}>
                    <Text style={styles.dispatchLabel}>LORRY</Text>
                    <Text style={[styles.dispatchValue, styles.dispatchTripType]}>
                      {[dispatch.assignedPlate, dispatch.vehicleType].filter(Boolean).join(" · ")}
                      {isRealPlate(officePlate) && normalizePlateKey(officePlate) !== normalizePlateKey(dispatch.assignedPlate)
                        ? "\nYour lorry for this trip"
                        : ""}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.dispatchRow}>
                  <Text style={styles.dispatchLabel}>PICKUP</Text>
                  <View style={styles.dispatchPlace}>
                    <Text style={[styles.dispatchValue, styles.dispatchCity]}>{dispatch.pickupCity}</Text>
                    {dispatch.pickupPinLabel ? <Text style={styles.pinnedNote}>Pinned: {dispatch.pickupPinLabel}</Text> : null}
                    {isActiveJob ? (
                      <TouchableOpacity
                        style={styles.pinBtn}
                        onPress={() => setPinTarget({ kind: "jobPickup", dispatchId: dispatch.id })}
                        accessibilityRole="button"
                        accessibilityLabel="Pin pickup on map"
                      >
                        <Text style={styles.pinBtnText}>Pin on Map</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
                <View style={styles.dispatchRow}>
                  <Text style={styles.dispatchLabel}>DESTINATION</Text>
                  <View style={styles.dispatchPlace}>
                    <Text style={styles.dispatchValue}>{dispatch.deliveryCity}</Text>
                    {dispatch.dropoffPinLabel ? <Text style={styles.pinnedNote}>Pinned: {dispatch.dropoffPinLabel}</Text> : null}
                    {isActiveJob ? (
                      <TouchableOpacity
                        style={styles.pinBtn}
                        onPress={() => setPinTarget({ kind: "jobDropoff", dispatchId: dispatch.id })}
                        accessibilityRole="button"
                        accessibilityLabel="Pin drop-off on map"
                      >
                        <Text style={styles.pinBtnText}>Pin on Map</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
                <View style={styles.dispatchRow}>
                  <Text style={styles.dispatchLabel}>TRIP TYPE</Text>
                  <Text style={[styles.dispatchValue, styles.dispatchTripType]}>
                    {tripDirectionLabel(dispatch.tripDirection)}
                  </Text>
                </View>
                {dispatch.distanceKm ? (
                  <View style={styles.dispatchRow}>
                    <Text style={styles.dispatchLabel}>DISTANCE</Text>
                    <Text style={[styles.dispatchValue, { color: '#0284c7', fontWeight: 'bold' }]}>{dispatch.distanceKm} km</Text>
                  </View>
                ) : null}
                {dispatch.date ? (
                  <View style={styles.dispatchRow}>
                    <Text style={styles.dispatchLabel}>DATE</Text>
                    <Text style={styles.dispatchValue}>{dispatch.date}</Text>
                  </View>
                ) : null}
                {dispatch.cargo ? (
                  <View style={styles.dispatchRow}>
                    <Text style={styles.dispatchLabel}>CARGO</Text>
                    <Text style={styles.dispatchValue}>{dispatch.cargo}</Text>
                  </View>
                ) : null}
                <View style={styles.dispatchRow}>
                  <Text style={styles.dispatchLabel}>HELPERS</Text>
                  <Text style={[styles.dispatchValue, helpersOf(dispatch).helpersNeeded && styles.dispatchTripType]}>
                    {helpersLabel(dispatch)}
                  </Text>
                </View>
              </View>

              {/* INTERMEDIATE TOWNS / ROUTE SELECTOR (UP TO 3 TOWNS) */}
              {(isAccepted || isInTransit || isCollected) && (
                <View style={styles.dispatchWaypointsBox}>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <Text style={styles.dispatchWaypointsTitle}>
                      Intermediate Towns (Up to 3 Towns):
                    </Text>
                    <Text style={styles.dispatchWaypointsCount}>
                      {(dispatch.waypoints?.length || 0)}/3 Selected
                    </Text>
                  </View>

                  {/* Waypoint Slots */}
                  {Array.isArray(dispatch.waypoints) && dispatch.waypoints.length > 0 && (
                    <View style={{ gap: 6, marginBottom: 8 }}>
                      {dispatch.waypoints.map((wp, idx) => (
                        <View key={`${wp.name}-${idx}`} style={styles.dispatchWaypointItem}>
                          <Text style={styles.dispatchWaypointText}>
                            {idx === 0 ? "1." : idx === 1 ? "2." : "3."} {wp.name}
                          </Text>
                          <TouchableOpacity
                            onPress={() => handleRemoveDispatchViaTown(dispatch, idx)}
                            style={styles.dispatchWaypointRemoveBtn}
                          >
                            <Text style={styles.dispatchWaypointRemoveText}>✕ Remove</Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Add next sequential waypoint */}
                  {(!dispatch.waypoints || dispatch.waypoints.length < 3) && (
                    <View style={{ marginTop: 2 }}>
                      <Text style={styles.dispatchWaypointInputLabel}>
                        + Add {(dispatch.waypoints?.length || 0) === 0 ? "1st" : (dispatch.waypoints?.length || 0) === 1 ? "2nd" : "3rd"} Intermediate Town:
                      </Text>
                      <CityAutocomplete
                        value={dispatchViaInput[dispatch.id] || ""}
                        onChangeText={(text) => setDispatchViaInput((p) => ({ ...p, [dispatch.id]: text }))}
                        inlineMode={true}
                        onSelectCity={(city: CityEntry) => {
                          handleAddDispatchViaTown(dispatch, city);
                          setDispatchViaInput((p) => ({ ...p, [dispatch.id]: "" }));
                        }}
                        onUseTyped={(text, found) => {
                          handleAddDispatchViaTown(dispatch, found ? { name: text, lat: found[0], lng: found[1] } : { name: text });
                          setDispatchViaInput((p) => ({ ...p, [dispatch.id]: "" }));
                        }}
                      />
                      <TouchableOpacity
                        style={[styles.pinBtn, { alignSelf: "flex-start", marginTop: 6 }]}
                        onPress={() => setPinTarget({ kind: "jobVia", dispatchId: dispatch.id })}
                        accessibilityRole="button"
                        accessibilityLabel="Pin a booking via town on map"
                      >
                        <Text style={styles.pinBtnText}>Pin a Via Town on Map</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Route Breadcrumb Preview */}
                  <View style={styles.dispatchBreadcrumbRow}>
                    <Text style={styles.dispatchBreadcrumbNode}>{dispatch.pickupCity}</Text>
                    {dispatch.waypoints?.map((wp, idx) => (
                      <React.Fragment key={`bc-${wp.name}-${idx}`}>
                        <Text style={styles.dispatchBreadcrumbArrow}>➔</Text>
                        <Text style={styles.dispatchBreadcrumbVia}>
                          {idx === 0 ? "1." : idx === 1 ? "2." : "3."} {wp.name}
                        </Text>
                      </React.Fragment>
                    ))}
                    <Text style={styles.dispatchBreadcrumbArrow}>➔</Text>
                    <Text style={styles.dispatchBreadcrumbNode}>{dispatch.deliveryCity}</Text>
                  </View>
                </View>
              )}

              <View style={styles.dispatchActions}>
                {dispatch.customerPhone && (dispatch.hasPaymentSlip || isAccepted || isCollected || isInTransit) ? (
                  <TouchableOpacity
                    style={styles.dispatchCallBtn}
                    onPress={() => Linking.openURL(`tel:${dispatch.customerPhone}`)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dispatchCallBtnText}>Call Customer</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.dispatchLockedPill}>
                    <Text style={styles.dispatchLockedPillText}>Phone unlocks on slip upload</Text>
                  </View>
                )}
                <TouchableOpacity
                  style={styles.dispatchNavBtn}
                  onPress={() => openGoogleMaps(dispatch, isLoadedJob ? "dropoff" : "pickup")}
                  activeOpacity={0.8}
                >
                  <Text style={styles.dispatchNavBtnText}>
                    Navigate to {isLoadedJob ? "Drop-off" : "Pickup"}
                  </Text>
                </TouchableOpacity>
                {isActiveJob && !isLoadedJob ? (
                  <TouchableOpacity
                    style={[styles.dispatchCompleteBtn, isBusy && { opacity: 0.6 }]}
                    disabled={Boolean(busyDispatchId)}
                    onPress={() => handleLoadedDispatch(dispatch)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dispatchAcceptBtnText}>Loaded</Text>
                  </TouchableOpacity>
                ) : null}
                {isPending ? (
                  <>
                    <TouchableOpacity
                      style={[styles.dispatchAcceptBtn, isBusy && { opacity: 0.6 }]}
                      disabled={Boolean(busyDispatchId)}
                      onPress={() => handleAcceptDispatch(dispatch)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.dispatchAcceptBtnText}>✓ Accept Job</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.dispatchDeclineBtn}
                      onPress={() => {
                        Alert.alert(
                          "Decline Booking",
                          "Are you sure you want to decline this booking?",
                          [
                            { text: "Cancel", style: "cancel" },
                            { text: "Decline", style: "destructive", onPress: () => handleDeclineDispatch(dispatch) },
                          ]
                        );
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.dispatchDeclineBtnText}>✕ Decline</Text>
                    </TouchableOpacity>
                  </>
                ) : null}
                {isActiveJob && isLoadedJob && !dispatch.externalFare && (dispatch.cashDue || 0) > 0 ? (
                  <TouchableOpacity
                    style={[styles.dispatchCompleteBtn, isBusy && { opacity: 0.6 }]}
                    disabled={Boolean(busyDispatchId)}
                    onPress={() => handleCashCollected(dispatch)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dispatchAcceptBtnText}>
                      Cash Collected (Rs. {(dispatch.cashDue || 0).toLocaleString()})
                    </Text>
                  </TouchableOpacity>
                ) : null}
                {isActiveJob && isLoadedJob ? (
                  <TouchableOpacity
                    style={[styles.dispatchCompleteBtn, { backgroundColor: "#DC2626" }, isBusy && { opacity: 0.6 }]}
                    disabled={Boolean(busyDispatchId)}
                    onPress={() => {
                      Alert.alert(
                        "Confirm Drop-off",
                        `Has the load for ${dispatch.bookingId} been dropped at ${dispatch.deliveryCity}?`,
                        [
                          { text: "Cancel", style: "cancel" },
                          { text: "Dropped", style: "destructive", onPress: () => handleCompleteDispatch(dispatch) },
                        ]
                      );
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dispatchAcceptBtnText}>
                      {primaryBookingOf(dispatch) ? "Dropped (Shared Load)" : isReturn ? "Dropped (Return Load)" : "Dropped"}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          );
        })}

        <UpcomingTrips
          trips={upcomingTrips}
          busy={Boolean(busyDispatchId)}
          onDecline={handleDeclineUpcoming}
          onAccept={handleAcceptUpcoming}
          onNavigate={navigateUpcoming}
          usualPlate={isRealPlate(officePlate) ? officePlate : undefined}
        />

        {spacePlate ? (
          <View style={styles.spaceCard}>
            <Text style={styles.spaceTitle}>Cargo Space · {spacePlate}</Text>
            <View style={styles.pillSelectionRow}>
              {[true, false].map((open) => (
                <TouchableOpacity
                  key={String(open)}
                  style={[styles.spacePill, spaceOpen === open && styles.spacePillActive]}
                  disabled={savingSpace}
                  onPress={() => handleSetSpace(open)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: spaceOpen === open }}
                >
                  <Text style={[styles.spacePillText, spaceOpen === open && styles.spacePillTextActive]}>
                    {open ? "Space Available" : "Full"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.spaceHint}>
              {spaceOpen
                ? "Customers can book another load on this lorry."
                : "New customer bookings are closed for this lorry."}
            </Text>
          </View>
        ) : null}

        {/* 2. REAL SRI LANKA MAP VIEW (Showing rider's real GPS location) */}
        <View style={styles.mapCard}>
          <View style={styles.mapCardHeader}>
            <View>
              <Text style={styles.mapCardTitle}>Sri Lanka Live Map</Text>
              <Text style={styles.mapCardSub}>
                Your Location: <Text style={styles.boldText}>{currentCity}</Text>
              </Text>
            </View>
            <View style={[styles.liveStatusPill, isTracking ? styles.pillLive : styles.pillStandby]}>
              <View style={[styles.pillDot, isTracking ? styles.dotLive : styles.dotOffline]} />
              <Text style={styles.pillText}>
                {isTracking ? "BROADCASTING" : preference?.mode === "standby" ? "PARKED" : "OFFLINE"}
              </Text>
            </View>
          </View>

          {/* Leaflet OpenStreetMap Container */}
          <View style={styles.mapViewerWrapper}>
            <SriLankaMapViewer
              lorries={mapLorries}
              selectedPlate={chosenPlate || liveDriver.plate || driver.plate}
              filter="all"
              height={320}
              isMiniMap={false}
              customerPins={customerMapPins}
            />
          </View>
        </View>

        {/* 3. ACTIVE LIVE TRIP BANNER (Visible if broadcasting) */}
        {isTracking && activeTrip && (
          <View style={styles.activeTripCard}>
            <View style={styles.activeTripHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.activeTripTitle}>
                  {activeTrip.status === "on_trip" ? "LOADED TRIP IN PROGRESS" : "EMPTY / AVAILABLE FOR CARGO"}
                </Text>
                <Text style={styles.activeTripRoute}>
                  {activeTrip.startLocation || "Current location"}
                  {activeTrip.endLocation ? ` → ${activeTrip.endLocation}` : " · no destination set"}
                </Text>
              </View>
              <TouchableOpacity style={styles.editTripBtn} onPress={handleOpenLiveModal}>
                <Text style={styles.editTripBtnText}>Edit</Text>
              </TouchableOpacity>
            </View>

            {activeTrip.spaceNotes ? <Text style={styles.spaceHint}>{activeTrip.spaceNotes}</Text> : null}

            {/* Loaded Specific Summary */}
            {activeTrip.status === "on_trip" ? (
              <View style={styles.tripMetaGrid}>
                {activeTrip.emptyTime && (
                  <View style={styles.metaCol}>
                    <Text style={styles.metaLabel}>Emptying Time</Text>
                    <Text style={styles.metaVal}>{activeTrip.emptyTime}</Text>
                  </View>
                )}
                {activeTrip.returnRoute && (
                  <View style={styles.metaCol}>
                    <Text style={styles.metaLabel}>Return Route</Text>
                    <Text style={styles.metaVal}>{activeTrip.returnRoute}</Text>
                  </View>
                )}
                {activeTrip.finalDestination && (
                  <View style={styles.metaCol}>
                    <Text style={styles.metaLabel}>Final Destination</Text>
                    <Text style={styles.metaVal}>{activeTrip.finalDestination}</Text>
                  </View>
                )}
              </View>
            ) : (
              /* Empty Specific Summary */
              <View style={styles.emptyBadgesRow}>
                <View style={styles.badgePill}>
                  <Text style={styles.badgePillText}>{activeTrip.availableSpace || "Full Space"}</Text>
                </View>
                <View style={styles.badgePill}>
                  <Text style={styles.badgePillText}>{activeTrip.availableCapacityKg || "3,000 Kg"}</Text>
                </View>
                {activeTrip.hasFreezer && (
                  <View style={[styles.badgePill, styles.badgePillHighlight]}>
                    <Text style={styles.badgePillHighlightText}>Freezer Available</Text>
                  </View>
                )}
                {activeTrip.hasHelper && (
                  <View style={[styles.badgePill, styles.badgePillHighlight]}>
                    <Text style={styles.badgePillHighlightText}>Helper Onboard</Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {isTracking ? (
          <View style={styles.actionCard}>
            <TouchableOpacity
              style={styles.manualPingBtn}
              onPress={handleManualPing}
              disabled={syncingNow}
              activeOpacity={0.8}
            >
              <Text style={styles.manualPingBtnText}>Sync GPS Coordinate Now</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* 5. GPS TELEMETRY READOUT CARD */}
        <View style={styles.telemetryCard}>
          <View style={styles.telemetryHeader}>
            <Text style={styles.telemetryTitle}>Live GPS Telemetry</Text>
            <Text style={styles.pingsCount}>{syncCount} Pings Sent</Text>
          </View>

          <View style={styles.coordsGrid}>
            <View style={styles.coordBox}>
              <Text style={styles.coordLabel}>LATITUDE</Text>
              <Text style={styles.coordValue}>
                {currentCoords ? currentCoords.latitude.toFixed(5) : "Searching..."}
              </Text>
            </View>
            <View style={styles.coordBox}>
              <Text style={styles.coordLabel}>LONGITUDE</Text>
              <Text style={styles.coordValue}>
                {currentCoords ? currentCoords.longitude.toFixed(5) : "Searching..."}
              </Text>
            </View>
          </View>

          <View style={styles.coordsGrid}>
            <View style={styles.coordBoxSmall}>
              <Text style={styles.coordLabel}>SPEED</Text>
              <Text style={styles.coordValueSmall}>
                {currentCoords ? `${Math.round(currentCoords.speed)} km/h` : "0 km/h"}
              </Text>
            </View>
            <View style={styles.coordBoxSmall}>
              <Text style={styles.coordLabel}>HEADING</Text>
              <Text style={styles.coordValueSmall}>
                {currentCoords ? `${Math.round(currentCoords.heading)}°` : "0°"}
              </Text>
            </View>
            <View style={styles.coordBoxSmall}>
              <Text style={styles.coordLabel}>ACCURACY</Text>
              <Text style={styles.coordValueSmall}>
                {currentCoords?.accuracy ? `±${Math.round(currentCoords.accuracy)}m` : "Good"}
              </Text>
            </View>
          </View>

          <Text style={styles.lastSyncText}>Last Database Sync: {lastSyncTime}</Text>
        </View>
      </ScrollView>

      {/* 6. BOTTOM MODAL: TRIP DETAILS SETUP BEFORE GOING LIVE */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalSheetHeader}>
              <View>
                <Text style={styles.modalTitle}>Trip Information</Text>
                <Text style={styles.modalSub}>Setup your journey before broadcasting live</Text>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalCloseBtn}>
                <Text style={styles.modalCloseBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScroll}
              keyboardShouldPersistTaps="always"
            >
              {/* VEHICLE: outside owners stay on their own lorry; company riders choose any free fleet lorry */}
              {renderVehicleSelector(!switchedOn, syncingNow, true)}

              {/* Trip Type Selector: Loaded vs Empty */}
              <Text style={styles.inputSectionLabel}>Select Trip Status:</Text>
              <View style={styles.tripTypeToggleRow}>
                <TouchableOpacity
                  style={[styles.tripTypeCard, !isLoaded && styles.tripTypeCardActive]}
                  onPress={() => setIsLoaded(false)}
                >
                  <Text style={[styles.tripTypeTitle, !isLoaded && styles.tripTypeTitleActive]}>
                    Empty (හිස්ව)
                  </Text>
                  <Text style={styles.tripTypeDesc}>Available for cargo hire</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.tripTypeCard, isLoaded && styles.tripTypeCardActive]}
                  onPress={() => setIsLoaded(true)}
                >
                  <Text style={[styles.tripTypeTitle, isLoaded && styles.tripTypeTitleActive]}>
                    Loaded (පටවා ඇත)
                  </Text>
                  <Text style={styles.tripTypeDesc}>On trip with goods</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.formSection}>
                <Text style={styles.inputSectionLabel}>Cargo Space (ඉඩ ප්‍රමාණය)</Text>
                <View style={styles.pillSelectionRow}>
                  {[true, false].map((open) => (
                    <TouchableOpacity
                      key={String(open)}
                      style={[styles.spacePill, formHasSpace === open && styles.spacePillActive]}
                      onPress={() => setFormHasSpace(open)}
                    >
                      <Text style={[styles.spacePillText, formHasSpace === open && styles.spacePillTextActive]}>
                        {open ? "Can Take Loads" : "No Free Space"}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {formHasSpace ? (
                  <>
                    <Text style={styles.inputLabel}>How much is free</Text>
                    <View style={styles.pillSelectionRow}>
                      {["Full (100%)", "Half (50%)", "Quarter (25%)"].map((sp) => (
                        <TouchableOpacity
                          key={sp}
                          style={[styles.spacePill, availSpace === sp && styles.spacePillActive]}
                          onPress={() => setAvailSpace(sp)}
                        >
                          <Text style={[styles.spacePillText, availSpace === sp && styles.spacePillTextActive]}>
                            {sp}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.inputLabel}>Weight you can take (පැටවිය හැකි බර)</Text>
                    <TextInput style={styles.formInput} value={availKg} onChangeText={setAvailKg} />
                  </>
                ) : null}

                <Text style={styles.inputLabel}>Vehicle / space notes</Text>
                <TextInput
                  style={styles.formInput}
                  value={spaceNotes}
                  onChangeText={setSpaceNotes}
                  maxLength={200}
                  placeholder="e.g. Covered body, room for 20 bags"
                />

                {[
                  { on: hasFreezer, set: setHasFreezer, title: "Freezer Facility Available" },
                  { on: hasHelper, set: setHasHelper, title: "Helper / Assistant Available" },
                ].map((option) => (
                  <TouchableOpacity
                    key={option.title}
                    style={[styles.checkboxRow, option.on && styles.checkboxRowActive]}
                    onPress={() => option.set(!option.on)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkboxBox, option.on && styles.checkboxBoxActive]}>
                      {option.on && <Text style={styles.checkboxCheck}>✓</Text>}
                    </View>
                    <Text style={[styles.checkboxTitle, { flex: 1 }]}>{option.title}</Text>
                  </TouchableOpacity>
                ))}

                <Text style={[styles.inputSectionLabel, { marginTop: 12 }]}>Route (optional)</Text>
                <View style={styles.pinLabelRow}>
                  <Text style={styles.inputLabel}>Destination (ගමනාන්තය)</Text>
                  <TouchableOpacity
                    style={styles.pinBtn}
                    onPress={() => setPinTarget({ kind: "end" })}
                    accessibilityRole="button"
                    accessibilityLabel="Pin destination on map"
                  >
                    <Text style={styles.pinBtnText}>Pin on Map</Text>
                  </TouchableOpacity>
                </View>
                <CityAutocomplete
                  value={endLoc}
                  onChangeText={setEndLoc}
                  onSelectCity={(city: CityEntry) => setEndLoc(city.name)}
                  inlineMode={true}
                />

                <View style={styles.pinLabelRow}>
                  <Text style={styles.inputLabel}>Starting from</Text>
                  <TouchableOpacity
                    style={styles.pinBtn}
                    onPress={() => setPinTarget({ kind: "start" })}
                    accessibilityRole="button"
                    accessibilityLabel="Pin start on map"
                  >
                    <Text style={styles.pinBtnText}>Pin on Map</Text>
                  </TouchableOpacity>
                </View>
                <CityAutocomplete
                  value={startLoc}
                  onChangeText={setStartLoc}
                  onSelectCity={(city: CityEntry) => setStartLoc(city.name)}
                  placeholder="Your current location"
                  inlineMode={true}
                />

                {endLoc.trim() ? (
                  <View style={styles.viaSectionCard}>
                    <Text style={styles.inputLabel}>Via towns (අතරමග නගර)</Text>
                    <Text style={styles.spaceHint}>Up to 3 towns you will pass, in order. Type any name and press Done, or pin it.</Text>
                    {viaWaypoints.map((wp, idx) => (
                      <View key={`${wp.name}-${idx}`} style={styles.viaSlotCard}>
                        <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                          <Text style={styles.viaSlotNumber}>{idx + 1}.</Text>
                          <Text style={styles.viaSlotName}>{wp.name}</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.viaRemoveBtn}
                          onPress={() => handleRemoveViaTown(idx)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Text style={styles.viaRemoveBtnText}>✕ ඉවත් කරන්න</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                    {viaWaypoints.length < 3 ? (
                      <CityAutocomplete
                        value={viaInput}
                        onChangeText={setViaInput}
                        inlineMode={true}
                        placeholder="Add a town on the way"
                        onSelectCity={handleAddViaTown}
                        onUseTyped={(text, found) => addVia(text, found ? { lat: found[0], lng: found[1] } : null)}
                      />
                    ) : null}
                    {viaWaypoints.length < 3 ? (
                      <TouchableOpacity
                        style={[styles.pinBtn, { alignSelf: "flex-start", marginTop: 6 }]}
                        onPress={() => setPinTarget({ kind: "via" })}
                        accessibilityRole="button"
                        accessibilityLabel="Pin a via town on map"
                      >
                        <Text style={styles.pinBtnText}>Pin a Via Town on Map</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}

                {isLoaded ? (
                  <>
                    <Text style={styles.inputLabel}>Emptying time (බඩු බා හිස්වන වෙලාව)</Text>
                    <TextInput style={styles.formInput} value={emptyTime} onChangeText={setEmptyTime} />
                    <Text style={styles.inputLabel}>Ending point after drop-off (ගමන අවසන් කරන තැන)</Text>
                    <CityAutocomplete value={finalDest} onChangeText={setFinalDest} inlineMode={true} />
                  </>
                ) : null}
              </View>

              {/* ACTION BUTTONS */}
              <TouchableOpacity
                style={styles.confirmGoLiveBtn}
                onPress={handleConfirmStartLive}
                activeOpacity={0.85}
              >
                <Text style={styles.confirmGoLiveBtnText}>Confirm & Go Live</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <PinMapModal
        visible={Boolean(pinTarget)}
        title={pinSetup.title}
        label={pinSetup.label}
        point={pinSetup.point}
        near={currentCoords ? { lat: currentCoords.latitude, lng: currentCoords.longitude } : null}
        onSave={handlePinned}
        onClose={() => setPinTarget(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  spaceCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E7E2D0",
    borderRadius: 18,
    padding: 14,
    gap: 8,
  },
  onlineCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E7E2D0",
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  onlineCardOn: {
    borderColor: "#1E9E5A",
    backgroundColor: "#F4FBF6",
  },
  onlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  onlineTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#26231B",
  },
  switchTrack: {
    width: 56,
    height: 32,
    borderRadius: 16,
    padding: 3,
    backgroundColor: "#CFC9B6",
    alignItems: "flex-start",
  },
  switchTrackOn: {
    backgroundColor: "#1E9E5A",
    alignItems: "flex-end",
  },
  switchKnob: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
  },
  onlineButton: {
    borderWidth: 1,
    borderColor: "#26231B",
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
  },
  onlineButtonText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#26231B",
  },
  spaceTitle: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#26231B",
  },
  spaceHint: {
    fontSize: 12,
    color: "#6F6A5A",
    lineHeight: 17,
  },
  lockedVehicle: {
    borderWidth: 1.5,
    borderColor: "#E7E2D0",
    backgroundColor: "#F7F5EE",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  lockedVehiclePlate: {
    fontSize: 15,
    fontWeight: "800",
    color: "#26231B",
  },

  // ---- Dispatch card styles ----
  dispatchCard: {
    backgroundColor: "#FFF8E7",
    borderWidth: 2,
    borderColor: "#D49B00",
    borderRadius: 16,
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 4,
    overflow: "hidden",
  },
  dispatchCardAccepted: {
    backgroundColor: "#F2FAF5",
    borderColor: "#1E9E5A",
  },
  dispatchCardTransit: {
    backgroundColor: "#EEF4FF",
    borderColor: "#1A56A8",
  },
  dispatchHeader: {
    backgroundColor: "#D49B00",
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dispatchHeaderAccepted: {
    backgroundColor: "#DDF3E4",
  },
  dispatchHeaderTransit: {
    backgroundColor: "#DCE9FF",
  },
  dispatchBadge: {
    backgroundColor: "#26231B",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dispatchBadgeText: {
    color: "#FFC20E",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  dispatchBookingId: {
    color: "#26231B",
    fontSize: 11,
    fontWeight: "700",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  dispatchBody: {
    padding: 14,
    gap: 8,
  },
  dispatchRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 4,
  },
  dispatchLabel: {
    color: "#8A7340",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    width: 90,
    marginTop: 2,
  },
  dispatchValue: {
    color: "#26231B",
    fontSize: 14,
    fontWeight: "700",
    flex: 1,
  },
  dispatchCity: {
    color: "#1A56A8",
    fontSize: 15,
  },
  dispatchActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 14,
    alignItems: "stretch",
  },
  dispatchCallBtn: {
    flexGrow: 1,
    minWidth: "45%",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#1A56A8",
    backgroundColor: "#EEF4FF",
    alignItems: "center",
    justifyContent: "center",
  },
  dispatchCallBtnText: {
    color: "#1A56A8",
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },
  dispatchLockedPill: {
    flexGrow: 1,
    minWidth: "45%",
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2D9BC",
    backgroundColor: "#FDFBEF",
    alignItems: "center",
    justifyContent: "center",
  },
  dispatchLockedPillText: {
    color: "#856A15",
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  dispatchNavBtn: {
    flexGrow: 1,
    minWidth: "45%",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#26231B",
    alignItems: "center",
    justifyContent: "center",
  },
  dispatchNavBtnText: {
    color: "#FFC20E",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
  },
  dispatchAcceptBtn: {
    flexGrow: 1,
    minWidth: "45%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#137333",
    alignItems: "center",
    justifyContent: "center",
  },
  dispatchAcceptBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
  },
  dispatchStartBtn: {
    width: "100%",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#1A56A8",
    alignItems: "center",
    justifyContent: "center",
  },
  legBanner: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 4,
  },
  legBannerPrimary: {
    backgroundColor: "#26231B",
  },
  legBannerReturn: {
    backgroundColor: "#0369A1",
  },
  legBannerText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },
  dispatchCompleteBtn: {
    width: "100%",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#137333",
    alignItems: "center",
    justifyContent: "center",
  },
  dispatchDeclineBtn: {
    flexGrow: 1,
    minWidth: "45%",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#D32F2F",
    backgroundColor: "#FFF0F0",
    alignItems: "center",
    justifyContent: "center",
  },
  dispatchDeclineBtnText: {
    color: "#D32F2F",
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },
  dispatchWaypointsBox: {
    backgroundColor: "#F9F8F3",
    borderWidth: 1,
    borderColor: "#E7E2D0",
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 14,
    marginBottom: 10,
  },
  dispatchWaypointsTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: "#26231B",
  },
  dispatchWaypointsCount: {
    fontSize: 11,
    fontWeight: "700",
    color: "#8A7340",
  },
  dispatchWaypointItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E7E2D0",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dispatchWaypointText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#26231B",
  },
  dispatchWaypointRemoveBtn: {
    backgroundColor: "#FFF0F0",
    borderWidth: 1,
    borderColor: "#FCA5A5",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dispatchWaypointRemoveText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#DC2626",
  },
  dispatchWaypointInputLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#6F6A5A",
    marginBottom: 4,
  },
  dispatchBreadcrumbRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#E7E2D0",
  },
  dispatchBreadcrumbNode: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#26231B",
  },
  dispatchBreadcrumbVia: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#0369A1",
    backgroundColor: "#E0F2FE",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dispatchBreadcrumbArrow: {
    fontSize: 11,
    color: "#9CA3AF",
    fontWeight: "900",
  },
  container: {
    flex: 1,
    backgroundColor: "#F4F2EA",
  },
  header: {
    backgroundColor: "#26231B",
    paddingTop: Platform.OS === "ios" ? 44 : 20,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: {
    flex: 1,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  driverBadge: {
    backgroundColor: "#3A3528",
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  driverBadgeText: {
    color: "#FFC20E",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotLive: {
    backgroundColor: "#1E9E5A",
  },
  dotOffline: {
    backgroundColor: "#8C877A",
  },
  driverName: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
  },
  driverSub: {
    color: "#D9D3BD",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  monoId: {
    color: "#FFC20E",
    fontWeight: "900",
  },
  logoutBtn: {
    backgroundColor: "#363227",
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  logoutBtnText: {
    color: "#FFC20E",
    fontSize: 12,
    fontWeight: "800",
  },

  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },

  /* 2. Map Card */
  mapCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E7E2D0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    gap: 12,
  },
  mapCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  mapCardTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: "#26231B",
  },
  mapCardSub: {
    fontSize: 11.5,
    color: "#6F6A5A",
    marginTop: 2,
  },
  boldText: {
    fontWeight: "800",
    color: "#1E9E5A",
  },
  liveStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  pillLive: {
    backgroundColor: "#DDF3E7",
  },
  pillStandby: {
    backgroundColor: "#EAE7DC",
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#26231B",
  },
  mapViewerWrapper: {
    borderRadius: 14,
    overflow: "hidden",
    height: 320,
    backgroundColor: "#EFECE1",
  },

  /* 3. Active Trip Summary Card */
  activeTripCard: {
    backgroundColor: "#26231B",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: "#FFC20E",
    gap: 10,
  },
  activeTripHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  activeTripTitle: {
    color: "#FFC20E",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  activeTripRoute: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  editTripBtn: {
    backgroundColor: "#363227",
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#FFC20E",
  },
  editTripBtnText: {
    color: "#FFC20E",
    fontSize: 11,
    fontWeight: "800",
  },
  tripMetaGrid: {
    borderTopWidth: 1,
    borderTopColor: "#3B3727",
    paddingTop: 10,
    gap: 6,
  },
  metaCol: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  metaLabel: {
    color: "#B2AB92",
    fontSize: 11,
    fontWeight: "700",
  },
  metaVal: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  emptyBadgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingTop: 6,
  },
  badgePill: {
    backgroundColor: "#363227",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  badgePillText: {
    color: "#D9D3BD",
    fontSize: 11,
    fontWeight: "700",
  },
  badgePillHighlight: {
    backgroundColor: "#173B28",
    borderWidth: 1,
    borderColor: "#1E9E5A",
  },
  badgePillHighlightText: {
    color: "#2FE084",
    fontSize: 11,
    fontWeight: "800",
  },

  /* 4. Action Card */
  actionCard: {
    gap: 10,
  },
  manualPingBtn: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E7E2D0",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  manualPingBtnText: {
    color: "#26231B",
    fontSize: 13,
    fontWeight: "800",
  },

  /* 5. Telemetry Card */
  telemetryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E7E2D0",
    gap: 10,
  },
  telemetryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  telemetryTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#26231B",
  },
  pingsCount: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1E9E5A",
  },
  coordsGrid: {
    flexDirection: "row",
    gap: 8,
  },
  coordBox: {
    flex: 1,
    backgroundColor: "#F8F7F2",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E7E2D0",
  },
  coordBoxSmall: {
    flex: 1,
    backgroundColor: "#F8F7F2",
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: "#E7E2D0",
    alignItems: "center",
  },
  coordLabel: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#6F6A5A",
    marginBottom: 2,
  },
  coordValue: {
    fontSize: 14,
    fontWeight: "900",
    color: "#26231B",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  coordValueSmall: {
    fontSize: 12,
    fontWeight: "900",
    color: "#26231B",
  },
  lastSyncText: {
    fontSize: 11,
    color: "#6F6A5A",
    fontStyle: "italic",
    textAlign: "center",
    marginTop: 2,
  },

  /* 6. Modal Bottom Sheet */
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "88%",
  },
  modalSheetHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E7E2D0",
    paddingBottom: 12,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#26231B",
  },
  modalSub: {
    fontSize: 11.5,
    color: "#6F6A5A",
    fontWeight: "600",
    marginTop: 2,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalCloseBtnText: {
    fontSize: 18,
    color: "#6F6A5A",
    fontWeight: "800",
  },
  modalScroll: {
    gap: 12,
    paddingBottom: 20,
  },

  /* Toggle Cards */
  inputSectionLabel: {
    fontSize: 13,
    fontWeight: "900",
    color: "#26231B",
  },
  dispatchTripType: {
    fontWeight: "800",
  },
  tripTypeToggleRow: {
    flexDirection: "row",
    gap: 10,
  },
  tripTypeCard: {
    flex: 1,
    backgroundColor: "#F8F7F2",
    borderRadius: 14,
    padding: 12,
    borderWidth: 2,
    borderColor: "#E7E2D0",
    alignItems: "center",
  },
  tripTypeCardActive: {
    backgroundColor: "#FFF6D6",
    borderColor: "#FFC20E",
  },
  tripTypeIcon: {
    fontSize: 22,
    marginBottom: 4,
  },
  tripTypeTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#6F6A5A",
  },
  tripTypeTitleActive: {
    color: "#26231B",
    fontWeight: "900",
  },
  tripTypeDesc: {
    fontSize: 10,
    color: "#8C877A",
    textAlign: "center",
    marginTop: 2,
  },

  /* Form Section */
  formSection: {
    gap: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#26231B",
    marginTop: 4,
  },
  formInput: {
    backgroundColor: "#F8F7F2",
    borderWidth: 1.5,
    borderColor: "#E7E2D0",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 13.5,
    fontWeight: "600",
    color: "#26231B",
  },
  inputWithAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  autoDetectBtn: {
    backgroundColor: "#26231B",
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  autoDetectBtnText: {
    color: "#FFC20E",
    fontSize: 12,
    fontWeight: "800",
  },

  /* Pill selection */
  pillSelectionRow: {
    flexDirection: "row",
    gap: 8,
  },
  spacePill: {
    flex: 1,
    backgroundColor: "#F8F7F2",
    borderRadius: 10,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: "#E7E2D0",
    alignItems: "center",
  },
  spacePillActive: {
    backgroundColor: "#FFF6D6",
    borderColor: "#FFC20E",
  },
  spacePillText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#6F6A5A",
  },
  spacePillTextActive: {
    color: "#26231B",
    fontWeight: "900",
  },
  pinLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  pinBtn: {
    borderWidth: 1.5,
    borderColor: "#26231B",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "#FFFFFF",
  },
  pinBtnText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#26231B",
  },
  pinnedNote: {
    fontSize: 11.5,
    color: "#1E6B3A",
    fontWeight: "700",
  },
  dispatchPlace: {
    flex: 1,
    alignItems: "flex-end",
    gap: 4,
  },
  statusHeading: {
    fontSize: 12,
    fontWeight: "800",
    color: "#26231B",
  },
  statusHint: {
    fontSize: 10.5,
    color: "#6F6A5A",
    marginTop: 2,
  },

  /* Checkboxes */
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F8F7F2",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: "#E7E2D0",
  },
  checkboxRowActive: {
    backgroundColor: "#EBF7F0",
    borderColor: "#1E9E5A",
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#8C877A",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxBoxActive: {
    backgroundColor: "#1E9E5A",
    borderColor: "#1E9E5A",
  },
  checkboxCheck: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
  },
  checkboxTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#26231B",
  },
  checkboxDesc: {
    fontSize: 11,
    color: "#6F6A5A",
  },

  /* Modal action buttons */
  confirmGoLiveBtn: {
    backgroundColor: "#26231B",
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: "#FFC20E",
  },
  confirmGoLiveBtnText: {
    color: "#FFC20E",
    fontSize: 15,
    fontWeight: "900",
  },
  modalCancelBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancelBtnText: {
    color: "#6F6A5A",
    fontSize: 13.5,
    fontWeight: "700",
  },

  /* Sequential Via Towns Builder */
  viaSectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: "#E7E2D0",
    marginTop: 6,
    marginBottom: 6,
  },
  viaSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  viaPillWarning: {
    backgroundColor: "#FFF4E5",
    borderColor: "#FF9800",
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  viaPillWarningText: {
    color: "#D47500",
    fontSize: 10.5,
    fontWeight: "800",
  },
  viaPillSuccess: {
    backgroundColor: "#EBF7F0",
    borderColor: "#1E9E5A",
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  viaPillSuccessText: {
    color: "#1E9E5A",
    fontSize: 10.5,
    fontWeight: "800",
  },
  viaSlotCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8F7F2",
    borderWidth: 1.5,
    borderColor: "#26231B",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  viaSlotEmpty: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FAFAF7",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#C8C4B7",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  viaSlotNumber: {
    fontSize: 12,
    fontWeight: "900",
    color: "#26231B",
    marginRight: 6,
  },
  viaSlotName: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#26231B",
  },
  viaSlotEmptyText: {
    fontSize: 11.5,
    color: "#8C877A",
    fontWeight: "600",
  },
  viaRemoveBtn: {
    backgroundColor: "#B3121F",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  viaRemoveBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  routeBreadcrumbCard: {
    backgroundColor: "#F4F2EA",
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: "#E7E2D0",
  },
  routeBreadcrumbTitle: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#26231B",
    marginBottom: 6,
  },
  routeBreadcrumbRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4,
  },
  routeBreadcrumbText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#26231B",
  },
  routeBreadcrumbArrow: {
    fontSize: 12,
    fontWeight: "900",
    color: "#FFC20E",
    marginHorizontal: 2,
  },
  routeBreadcrumbWarning: {
    fontSize: 11,
    fontWeight: "700",
    color: "#D47500",
    marginTop: 6,
  },
});