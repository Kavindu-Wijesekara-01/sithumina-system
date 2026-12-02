/**
 * When a loaded lorry should be empty again, for customers looking for a return
 * or next hire. From the booking's scheduled finish, or failing that its distance.
 */

/** Sri Lanka is UTC+5:30 all year. */
const COLOMBO_OFFSET_MS = 5.5 * 3600e3;
/** A loaded lorry averages about this over a whole trip, stops included. */
const AVERAGE_KMH = 40;
/** Unloading and paperwork after arriving. */
const UNLOADING_MS = 30 * 60e3;

interface Trip {
  date?: string;
  dates?: string[];
  endTime?: string;
  distanceKm?: number | string;
  rideStartedAt?: number;
}

/** The booking's scheduled end as a time, or null if it has none. */
function scheduledEnd(b: Trip): number | null {
  const days = Array.isArray(b.dates) && b.dates.length > 0 ? b.dates : b.date ? [b.date] : [];
  const lastDay = String(days[days.length - 1] || "");
  const end = String(b.endTime || "");
  const day = lastDay.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const clock = end.match(/^(\d{1,2}):(\d{2})$/);
  if (!day || !clock) return null;
  return Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(clock[1]), Number(clock[2])) - COLOMBO_OFFSET_MS;
}

function fromDistance(b: Trip): number | null {
  const km = Number(b.distanceKm);
  const started = Number(b.rideStartedAt);
  return km > 0 && started > 0 ? started + (km / AVERAGE_KMH) * 3600e3 + UNLOADING_MS : null;
}

/** When the lorry should be empty after this booking, or null when nothing says. */
export function estimatedEmpty(b: Trip): number | null {
  return scheduledEnd(b) ?? fromDistance(b);
}
