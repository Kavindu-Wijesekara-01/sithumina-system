export type LorryStatus = "empty" | "on_trip";

export interface Lorry {
  id: string;
  plate: string;
  route: string;
  driverName?: string;
  driverPhone?: string;
  driverId?: string;
  vehicleType?: string;
  capacity?: string;
  startLocation?: string;
  endLocation?: string;
  routeFrom?: string;
  routeTo?: string;
  /** Set by the driver or the office. */
  hasAvailableSpace?: boolean;
  spaceNotes?: string;
  parkedTown?: string;
  /** For a loaded lorry: when it should be empty, and where. */
  emptyAt?: number;
  emptyTown?: string;
  /** "standby": waiting at a stand without live GPS. */
  availabilityMode?: "gps" | "standby";
  /** A booking trip is running, so a new booking travels as a shared load. */
  onBookingTrip?: boolean;
  startLat?: number;
  startLng?: number;
  endLat?: number;
  endLng?: number;
  travelRoute?: string;
  viaWaypoints?: Array<{name: string; lat: number; lng: number}>;
  emptyTime?: string;
  returnRoute?: string;
  finalDestination?: string;
  availableSpace?: string;
  availableCapacityKg?: string;
  hasFreezer?: boolean;
  hasHelper?: boolean;
  imageUrl?: string;
  images?: string[];
  maxWeight?: string;
  description?: string;
  lat: number;
  lng: number;
  heading?: number;
  speedKmH?: number;
  status: LorryStatus;
  lastUpdated: string;
  updatedAt?: number;
  isOnline?: boolean;
  isLive?: boolean;
  isOutsideLorry?: boolean;
  isAvailable?: boolean;
  ownershipType?: "company" | "outside";
}

// Real dynamic fleet only - all dummy/mock data removed
export const INITIAL_LORRIES: Lorry[] = [];
