/**
 * Targeted booking reads for the admin dashboard.
 *
 * Live: every open booking, plus the newest page. Older history is fetched a
 * page at a time with a cursor, and reports query just the range they need.
 */
import { db } from "@/lib/firebase";
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { normaliseBooking } from "@/lib/booking-report";
import { todayYmd } from "@/lib/ledger";
import { OPEN_STATUSES } from "@/lib/trip-state";

export const PAGE_SIZE = 200;
const MAX_DAY = Date.UTC(9999, 0, 1);

type Doc = QueryDocumentSnapshot;
const bookings = () => collection(db, "bookings");

export interface BookingFeed {
  stop: () => void;
  /** Fetch the next older page. Resolves false when there is nothing more. */
  loadOlder: () => Promise<boolean>;
}

export function subscribeBookingFeed(
  onDocs: (docs: Doc[]) => void,
  onError: (error: Error) => void
): BookingFeed {
  let open: Doc[] = [];
  let recent: Doc[] = [];
  const older = new Map<string, Doc>();
  let cursor: Doc | null = null;
  let openReady = false;
  let recentReady = false;
  let stopped = false;

  const emit = () => {
    if (stopped || !openReady || !recentReady) return;
    // Live documents override older cached copies
    const merged = new Map<string, Doc>(older);
    for (const d of [...recent, ...open]) merged.set(d.id, d);
    onDocs(Array.from(merged.values()));
  };

  const stopOpen = onSnapshot(
    query(bookings(), where("status", "in", OPEN_STATUSES)),
    (snap) => {
      open = snap.docs;
      openReady = true;
      emit();
    },
    onError
  );
  const stopRecent = onSnapshot(
    query(bookings(), orderBy("createdAt", "desc"), limit(PAGE_SIZE)),
    (snap) => {
      recent = snap.docs;
      recentReady = true;
      if (older.size === 0) cursor = recent[recent.length - 1] || null;
      emit();
    },
    onError
  );

  return {
    stop: () => {
      stopped = true;
      stopOpen();
      stopRecent();
    },
    loadOlder: async () => {
      if (!cursor) return false;
      const snap = await getDocs(query(bookings(), orderBy("createdAt", "desc"), startAfter(cursor), limit(PAGE_SIZE)));
      snap.docs.forEach((d) => older.set(d.id, d));
      cursor = snap.docs[snap.docs.length - 1] || cursor;
      emit();
      return snap.docs.length === PAGE_SIZE;
    },
  };
}

const rows = async (...constraints: QueryConstraint[]) => (await getDocs(query(bookings(), ...constraints))).docs;

/** One booking per ID. An old copy under another document ID is the same booking; the one under its own ID wins. */
function uniqueBookings(docs: Doc[]) {
  const list = docs.map((d) => ({ docId: d.id, booking: normaliseBooking(d.id, d.data()) }));
  list.sort((a, b) => Number(a.docId === a.booking.id) - Number(b.docId === b.booking.id));
  return Array.from(new Map(list.map((x) => [x.booking.id, x.booking])).values());
}

/** Every booking, read page by page. Used only when "All time" is chosen. */
async function allBookings() {
  const result: Doc[] = [];
  let cursor: Doc | null = null;
  for (;;) {
    const snap: { docs: Doc[] } = await getDocs(
      query(bookings(), orderBy("createdAt", "desc"), ...(cursor ? [startAfter(cursor)] : []), limit(500))
    );
    result.push(...snap.docs);
    if (snap.docs.length < 500) return uniqueBookings(result);
    cursor = snap.docs[snap.docs.length - 1];
  }
}

/**
 * Bookings with a trip that ended, or money received, between `from` and `to`.
 * Old records without those times count on their scheduled day or last change, so
 * those are read too. A range starting at zero means all time.
 */
export async function fetchBookingsForPeriod(from: number, to: number) {
  if (from <= 0 && to >= Number.MAX_SAFE_INTEGER) return allBookings();
  const lists = await Promise.all([
    ...["rideEndedAt", "paymentApprovedAt", "finalPaymentAt", "updatedAt"].map((field) =>
      rows(where(field, ">=", Math.max(1, from)), where(field, "<", to))
    ),
    rows(where("date", ">=", from > 0 ? todayYmd(from) : ""), where("date", "<=", todayYmd(Math.min(to - 1, MAX_DAY)))),
  ]);
  return uniqueBookings(lists.flat());
}
