"use client";

/**
 * Payment summary on a customer's booking card: an orange "Payment Pending" with
 * the exact amount while money is owed, green only once it is paid in full.
 * Bookings the office made are paid by bank transfer with the receipt sent on
 * WhatsApp; website bookings keep the slip upload on the card.
 */
import { customerPayment } from "@/lib/customer-payment";
import type { StoredBooking } from "@/lib/server-store";
import type { BankAccountSetting } from "@/lib/payment-settings";

export const COMPANY_WHATSAPP = { display: "0755 984 984", link: "https://wa.me/94755984984" };

const rs = (n: number) => `Rs. ${n.toLocaleString()}`;

export default function PaymentNotice({
  booking,
  banks,
  locale,
}: {
  booking: StoredBooking;
  banks: BankAccountSetting[];
  locale: string;
}) {
  const pay = customerPayment(booking);
  const en = locale === "en";
  if (pay.state === "none") return null;

  if (pay.state === "paid") {
    return (
      <div data-payment-state="paid" className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-bold text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          {en ? "Paid in full" : "සම්පූර්ණයෙන් ගෙවා ඇත"}
        </span>
        <span className="font-mono text-sm font-bold text-emerald-950">{rs(pay.quoted)}</span>
      </div>
    );
  }

  return (
    <div data-payment-state="pending" className="flex flex-col gap-3 rounded-xl border-2 border-orange-300 bg-orange-50 px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-300 bg-orange-100 px-3 py-1 text-xs font-bold text-orange-900">
          <span className="h-2 w-2 rounded-full bg-orange-500" />
          {en ? "Payment Pending" : "ගෙවීම අපේක්ෂාවෙන්"}
        </span>
      </div>

      {pay.advancePaid > 0 ? (
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-semibold text-orange-900">{en ? "Total fare" : "මුළු ගාස්තුව"}</dt>
            <dd className="font-mono text-sm font-bold text-gray-900">{rs(pay.quoted)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-orange-900">{en ? "Advance paid" : "ගෙවූ අත්තිකාරම"}</dt>
            <dd data-payment-advance className="font-mono text-sm font-bold text-gray-900">{rs(pay.advancePaid)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-orange-900">{en ? "Balance to pay" : "ගෙවිය යුතු ඉතිරිය"}</dt>
            <dd data-payment-payable className="font-mono text-lg font-bold text-orange-900">{rs(pay.payable)}</dd>
          </div>
        </dl>
      ) : (
        <div>
          <span className="block text-xs font-semibold text-orange-900">{en ? "Amount to pay" : "ගෙවිය යුතු මුදල"}</span>
          <span data-payment-payable className="font-mono text-xl font-bold text-orange-900">{rs(pay.payable)}</span>
        </div>
      )}

      {pay.isManual ? (
        <div data-manual-payment className="flex flex-col gap-2.5 border-t border-orange-200 pt-3 text-xs text-gray-900">
          <p className="font-semibold leading-relaxed">
            {en
              ? `Transfer ${rs(pay.payable)} to one of these company bank accounts. Write your Booking Number as the reference, then send the receipt on WhatsApp.`
              : `${rs(pay.payable)} ක් පහත සමාගම් බැංකු ගිණුමකට තැන්පත් කරන්න. යොමුව ලෙස ඔබගේ වෙන්කිරීම් අංකය සටහන් කර රිසිට්පත WhatsApp කරන්න.`}
          </p>
          {banks.length > 0 && (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {banks.map((a) => (
                <li key={a.id} data-bank-account className="rounded-lg border border-orange-200 bg-white p-3">
                  <span className="block font-semibold">{a.bankName}{a.branch ? ` · ${a.branch}` : ""}</span>
                  <span className="block font-mono text-sm font-bold">{a.accountNumber}</span>
                  <span className="block text-gray-600">{a.accountName}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="rounded-lg border border-orange-200 bg-white px-3 py-2">
            {en ? "Reference / remark:" : "යොමුව / සටහන:"}{" "}
            <b data-booking-reference className="font-mono">{booking.id}</b>
          </p>
          <p>
            {en ? "Send the receipt with your Booking Number to WhatsApp " : "රිසිට්පත ඔබගේ වෙන්කිරීම් අංකය සමඟ WhatsApp වෙත යවන්න: "}
            <a href={COMPANY_WHATSAPP.link} target="_blank" rel="noreferrer" className="font-bold text-emerald-800 underline">
              {COMPANY_WHATSAPP.display}
            </a>
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** A note from the office, shown whenever there is one. */
export function OfficeNote({ booking, locale }: { booking: StoredBooking; locale: string }) {
  const manual = customerPayment(booking).isManual;
  // For a booking the office made, its own notes are the office's; on a website booking they are the customer's own
  const notes = [booking.quoteNote, manual ? booking.packageDetails : ""]
    .map((n) => String(n || "").trim())
    .filter((n, i, all) => n && all.indexOf(n) === i);
  if (notes.length === 0) return null;
  return (
    <div data-office-note className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-950">
      <span className="block font-bold">{locale === "en" ? "Note from Head Office" : "ප්‍රධාන කාර්යාලයේ සටහන"}</span>
      {notes.map((n) => (
        <p key={n} className="mt-0.5 font-medium leading-relaxed">{n}</p>
      ))}
    </div>
  );
}
