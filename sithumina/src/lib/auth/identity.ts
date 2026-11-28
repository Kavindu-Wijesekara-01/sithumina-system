/**
 * Sign-in is Phone number or ID plus a password (no SMS). Firebase Auth needs an
 * email address, so each identifier maps to a fixed synthetic one.
 *
 * Pure code with no imports. The Driver App keeps an identical copy at
 * sithumina_app/src/services/identity.ts - change both together.
 */

export type Role = "customer" | "driver" | "admin";

export const MIN_PASSWORD_LENGTH = 8;
const DOMAIN = "users.sithumina.app";

/** "+94 77 123 4567", "0771234567" and "771234567" are the same customer. */
export function phoneDigits(value: string): string {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : "";
}

export const looksLikePhone = (value: string) => /^\+?[\d\s()-]{9,}$/.test(String(value || "").trim());

/** IDs issued before the current format, which keep the address they were created with. */
const LEGACY_ID = /^(R|D|ST-OUT)-\d+$/;
/** Lowercase letters and digits, optionally joined by single hyphens: r001, d001, admin. */
const PLAIN_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * IDs are case sensitive: "r001" signs in, "R001" does not.
 *
 * Firebase Auth ignores capitals in email addresses, so only an ID written
 * exactly as issued may produce a readable address. Any other spelling is
 * encoded character by character, which can never match another ID's address.
 */
export function loginEmail(identifier: string): string {
  const raw = String(identifier || "").trim();
  if (!raw) return "";
  if (looksLikePhone(raw)) return `p${phoneDigits(raw)}@${DOMAIN}`;
  if (LEGACY_ID.test(raw)) return `id-${raw.toLowerCase()}@${DOMAIN}`;
  // A lowercase spelling of a legacy ID ("r-10") is not that ID
  if (PLAIN_ID.test(raw) && !LEGACY_ID.test(raw.toUpperCase())) return `id-${raw}@${DOMAIN}`;
  const encoded = Array.from(raw, (ch) => (ch.codePointAt(0) as number).toString(16).padStart(2, "0")).join("");
  // The part before @ may be at most 64 characters
  return `idc-${encoded.slice(0, 60)}@${DOMAIN}`;
}

export function passwordProblem(password: string): string {
  if (String(password || "").length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (/^(\d)\1+$|^12345678/.test(password)) return "Choose a password that is harder to guess.";
  return "";
}
