/**
 * Helpers (ගෝලයෝ) on a booking: whether the customer needs any, and how many.
 *
 * Pure code with no imports. Kept identical in the web (src/lib) and the app
 * (src/services) - change both together.
 *
 * Older bookings carry only a count, kept as text. A count above zero means
 * helpers are needed; a missing or zero count means they are not.
 */

export const MAX_HELPERS = 20;

export interface HelpersFields {
  helpersNeeded: boolean;
  helpersCount: number;
}

const wholeNumber = (value: unknown): number => {
  const n = Math.floor(Number(typeof value === "string" ? value.trim() : value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_HELPERS) : 0;
};

/** What a booking, dispatch or form says about helpers. */
export function helpersOf(source: unknown): HelpersFields {
  const s = (source || {}) as { helpersNeeded?: unknown; helpersCount?: unknown };
  const count = wholeNumber(s.helpersCount);
  if (s.helpersNeeded === false) return { helpersNeeded: false, helpersCount: 0 };
  if (s.helpersNeeded === true) return { helpersNeeded: true, helpersCount: count || 1 };
  return { helpersNeeded: count > 0, helpersCount: count };
}

/** The two fields to save. "No" always saves a count of 0; "Yes" at least 1. */
export const helperFields = (source: unknown): HelpersFields => helpersOf(source);

/** "No helpers", "1 helper" or "3 helpers". */
export function helpersLabel(source: unknown): string {
  const { helpersNeeded, helpersCount } = helpersOf(source);
  if (!helpersNeeded) return "No helpers";
  return `${helpersCount} ${helpersCount === 1 ? "helper" : "helpers"}`;
}

/** The count as typed in a form: digits only, never above the limit. */
export function helpersCountInput(text: string): string {
  const digits = text.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return String(Math.min(Number(digits), MAX_HELPERS));
}
