/**
 * When a position is worth sending. A moving lorry reports every 15 to 20
 * seconds; a parked one only says it is still there every 3 minutes, which
 * saves mobile data and database writes. Pure logic, with no phone APIs.
 */

/** How often Android is asked for a reading. Readings are this far apart at least. */
export const SAMPLE_EVERY_MS = 16_000;
/** Android hands readings over in batches no more often than this when locked. */
export const DEFER_FOR_MS = 15_000;
/** A little early is allowed, so a reading that arrives just under time is not lost. */
export const MOVING_EVERY_MS = 14_000;
export const PARKED_EVERY_MS = 175_000;

export const MOVING_SPEED_MS = 1.5;
export const MOVING_DISTANCE_M = 50;
/** Speed is only believed from a reading at least this precise. */
const TRUSTED_SPEED_ACCURACY_M = 100;
/** A rougher reading than this does not say where the lorry is. */
const USELESS_ACCURACY_M = 2000;

export interface Fix {
  lat: number;
  lng: number;
  /** Metres; unknown is treated as precise. */
  accuracy: number | null;
  /** Metres per second. */
  speed: number | null;
}

export interface SentFix {
  lat: number;
  lng: number;
  accuracy: number;
  at: number;
}

export type Decision =
  | { send: false }
  | { send: true; moving: boolean; position: { lat: number; lng: number; accuracy: number } };

export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371e3 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function decidePosition(last: SentFix | null, fix: Fix, now: number): Decision {
  const accuracy = Math.max(0, fix.accuracy ?? 0);
  const here = { lat: fix.lat, lng: fix.lng, accuracy };
  const speed = Math.max(0, fix.speed ?? 0);

  // The first reading puts the lorry on the map
  if (!last) {
    return accuracy > USELESS_ACCURACY_M ? { send: false } : { send: true, moving: speed > MOVING_SPEED_MS, position: here };
  }

  // A rough reading can wander further than 50m without the lorry moving at all
  const moved = metresBetween(last, fix) > Math.max(MOVING_DISTANCE_M, accuracy, last.accuracy);
  const driving = speed > MOVING_SPEED_MS && accuracy <= TRUSTED_SPEED_ACCURACY_M;
  const moving = accuracy <= USELESS_ACCURACY_M && (moved || driving);
  const waited = now - last.at;

  if (moving) {
    return waited >= MOVING_EVERY_MS ? { send: true, moving: true, position: here } : { send: false };
  }
  if (waited < PARKED_EVERY_MS) return { send: false };
  // Parked: the heartbeat keeps the best known spot, so the marker does not jump about
  const sharper = accuracy < last.accuracy;
  return {
    send: true,
    moving: false,
    position: sharper ? here : { lat: last.lat, lng: last.lng, accuracy: last.accuracy },
  };
}
