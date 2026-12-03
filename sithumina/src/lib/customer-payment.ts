/**
 * What a customer sees about paying for a booking, from the stored booking alone.
 *
 *  - "paid":    approved and nothing left to pay: green, and the rider's phone unlocks.
 *  - "pending": a fare is set and money is still owed, or the payment is not yet
 *               approved: orange, with the exact amount to pay now.
 *  - "none":    no fare yet, a cancelled booking, or an outside owner who collects
 *               the fare themselves. Nothing is asked for.
 *
 * Pure code with no imports.
 */
export interface CustomerPaymentInput {
  status?: string;
  quotedAmount?: number | string | null;
  advanceAmount?: number | string | null;
  pendingAmount?: number | string | null;
  paymentMethod?: string;
  paymentSlipId?: string;
  paymentSlipStatus?: string;
  externalOwnerId?: string;
}

export interface CustomerPayment {
  state: "paid" | "pending" | "none";
  /** Bookings the office made: paid by bank transfer, with the receipt sent on WhatsApp. */
  isManual: boolean;
  quoted: number;
  /** Paid so far, when part of the fare is paid and part is still owed. */
  advancePaid: number;
  /** What to pay now: the whole fare, or what is left after an advance. */
  payable: number;
  /** The rider's phone number may be shown. */
  phoneUnlocked: boolean;
}

const amount = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Booked by the office (not through the website): its payment is recorded by hand. */
export function isManualBooking(b: CustomerPaymentInput): boolean {
  const slip = String(b.paymentSlipStatus || "");
  return (
    slip === "cash_pending" ||
    slip === "manual_approved" ||
    b.paymentMethod === "cash_manual" ||
    (b.paymentMethod === "bank_transfer" && !b.paymentSlipId)
  );
}

export function customerPayment(b: CustomerPaymentInput): CustomerPayment {
  const quoted = amount(b.quotedAmount);
  const advance = amount(b.advanceAmount);
  const pending = amount(b.pendingAmount);
  const isManual = isManualBooking(b);
  const none = { state: "none" as const, isManual, quoted, advancePaid: 0, payable: 0, phoneUnlocked: Boolean(b.externalOwnerId) };

  if (b.externalOwnerId || b.status === "cancelled" || quoted === 0) return none;

  const slip = String(b.paymentSlipStatus || "");
  const approved = slip === "approved" || slip === "manual_approved" || slip === "online_paid";
  const partlyPaid = advance > 0 && advance < quoted;
  if (approved && pending === 0 && !partlyPaid) {
    return { state: "paid", isManual, quoted, advancePaid: 0, payable: 0, phoneUnlocked: true };
  }

  const balance = pending > 0 ? pending : partlyPaid ? quoted - advance : quoted;
  return {
    state: "pending",
    isManual,
    quoted,
    advancePaid: partlyPaid || (pending > 0 && advance > 0) ? advance : 0,
    payable: balance,
    phoneUnlocked: false,
  };
}
