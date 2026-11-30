/**
 * Whether a hire is a one way trip, or goes and comes back. Kept identical in the
 * web (src/lib) and the app (src/services).
 *
 * This is not the same as a "return load" (tripRole), which is a second booking
 * carried on the way home.
 */

export type TripDirection = "one_way" | "up_and_down";

export const TRIP_DIRECTION_LABEL: Record<TripDirection, string> = {
  one_way: "One Way",
  up_and_down: "Up & Down",
};

export const TRIP_DIRECTIONS: TripDirection[] = ["one_way", "up_and_down"];

/** Bookings saved without a trip type count as one way. */
export function tripDirectionOf(value: unknown): TripDirection {
  return value === "up_and_down" ? "up_and_down" : "one_way";
}

export function tripDirectionLabel(value: unknown): string {
  return TRIP_DIRECTION_LABEL[tripDirectionOf(value)];
}
