/**
 * Targeted booking reads for the admin dashboard.
 *
 * Live: every open booking, the newest page, and each older page once it is
 * asked for. Reports query just the range they need.
 */
import { db } from "@/lib/firebase";
import {
  collection,
  endAt,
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
  const older: Doc[][] = [];
  const stopOlder: (() => void)[] = [];
  let cursor: Doc | null = null;
  let openReady = false;
  let recentReady = false;
  let stopped = false;

  const emit = () => {
    if (stopped || !openReady || !recentReady) return;
    const merged = new Map<string, Doc>();
    for (const d of [...older.flat(), ...recent, ...open]) merged.set(d.id, d);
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
  // A first answer from the browser's own cache can be incomplete, so paging waits for the server's
  let synced = () => {};
  const recentSynced = new Promise<void>((resolve) => (synced = resolve));
  let stopRecent = onSnapshot(
    query(bookings(), orderBy("createdAt", "desc"), limit(PAGE_SIZE)),
    { includeMetadataChanges: true },
    (snap) => {
      recent = snap.docs;
      recentReady = true;
      if (older.length === 0) cursor = recent[recent.length - 1] || null;
      if (!snap.metadata.fromCache) synced();
      emit();
    },
    onError
  );

  return {
    stop: () => {
      stopped = true;
      stopOpen();
      stopRecent();
      stopOlder.forEach((stop) => stop());
    },
    loadOlder: async () => {
      await recentSynced;
      if (!cursor) return false;
      const after = cursor;
      if (older.length === 0) {
        // New bookings must not push one out between the newest page and the first older page
        stopRecent();
        stopRecent = onSnapshot(
          query(bookings(), orderBy("createdAt", "desc"), endAt(after)),
          (snap) => {
            recent = snap.docs;
            emit();
          },
          onError
        );
      }
      const page = older.push([]) - 1;
      return new Promise<boolean>((resolve, reject) => {
        stopOlder.push(
          onSnapshot(
            query(bookings(), orderBy("createdAt", "desc"), startAfter(after), limit(PAGE_SIZE)),
            { includeMetadataChanges: true },
            (snap) => {
              if (snap.metadata.fromCache) return;
              older[page] = snap.docs;
              if (page === older.length - 1) cursor = snap.docs[snap.docs.length - 1] || cursor;
              emit();
              resolve(snap.docs.length === PAGE_SIZE);
            },
            reject
          )
        );
      });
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
