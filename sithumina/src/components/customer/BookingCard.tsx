"use client";

/** One of the customer's own bookings: where it is up to, the trip, the lorry and driver, and the money. */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { getCutoutImageForLorry } from "@/components/ModernVehicleCard";
import { cleanRiderName, formatTimeDurationLabel } from "@/lib/booking-schedule";
import { customerPayment } from "@/lib/customer-payment";
import { helpersOf } from "@/lib/helpers-needed";
import { drivenKm } from "@/lib/ledger";
import type { Lorry } from "@/lib/mock-lorries";
import { prepareSlipFilePayload, uploadPaymentSlipToDb, type BankAccountSetting } from "@/lib/payment-settings";
import type { StoredBooking } from "@/lib/server-store";
import { tripDirectionOf } from "@/lib/trip-direction";
import { isActiveTrip } from "@/lib/trip-state";
import { vehicleName } from "@/lib/vehicle-text";

const WHATSAPP = { display: "0755 984 984", link: "https://wa.me/94755984984" };

export type BookingGroup = "active" | "completed" | "cancelled";
export const bookingGroup = (b: StoredBooking): BookingGroup =>
  b.status === "cancelled" ? "cancelled" : ["delivered", "completed"].includes(b.status) ? "completed" : "active";

const rs = (n: number) => `Rs. ${Number(n).toLocaleString()}`;
const moment = (ts?: number) =>
  ts ? new Date(ts).toLocaleString("en-GB", { timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short" }) : "";

/** Goods are saved as "සිංහල (English)"; each reader sees their own part. */
const goodsIn = (text: string, en: boolean) => {
  const parts = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(text);
  return parts && /[\u0D80-\u0DFF]/.test(parts[1]) ? (en ? parts[2] : parts[1]) : text;
};

const STEPS = [
  { en: "Sent", si: "යැව්වා" },
  { en: "Price", si: "මිල" },
  { en: "Confirmed", si: "තහවුරුයි" },
  { en: "On the way", si: "ගමනේ" },
  { en: "Delivered", si: "භාර දුන්නා" },
];

function stepOf(b: StoredBooking): number {
  if (bookingGroup(b) === "completed") return 4;
  if (isActiveTrip(b) || ["goods_collected", "in_transit"].includes(b.status)) return 3;
  if (["accepted", "booked", "confirmed", "assigned"].includes(b.status)) return 2;
  return b.quotedAmount ? 1 : 0;
}

function Rows({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {rows.filter(([, value]) => value).map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[13px] text-[#6F6A5A]">{label}</dt>
          <dd className="m-0 text-[15px] font-semibold break-words text-[#1D1B16]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-[#EFEBDD] pt-4">
      <h4 className="font-head m-0 text-[20px] font-bold text-[#1D1B16]">{title}</h4>
      {children}
    </section>
  );
}

export default function BookingCard({ booking: b, vehicle, banks, locale, customerName, startOpen, onChange }: {
  booking: StoredBooking;
  vehicle?: Lorry;
  banks: BankAccountSetting[];
  locale: string;
  customerName: string;
  startOpen: boolean;
  onChange: (changes: Partial<StoredBooking>) => void;
}) {
  const [openChoice, setOpenChoice] = useState<boolean | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [bankId, setBankId] = useState("");
  const [copied, setCopied] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const en = locale === "en";
  const open = openChoice ?? startOpen;
  const pay = customerPayment(b);
  const group = bookingGroup(b);
  const step = stepOf(b);
  const cancelled = group === "cancelled";
  const type = vehicle?.vehicleType || b.vehicleType || "Lorry";
  const plate = b.assignedPlate || vehicle?.plate || "";
  const dates = b.dates && b.dates.length > 0 ? b.dates : [b.date];
  const helpers = helpersOf(b).helpersCount;
  const km = drivenKm(b) || b.distanceKm;

  const status = cancelled
    ? en ? "Cancelled" : "අවලංගුයි"
    : b.status === "payment_submitted"
      ? en ? "Checking your slip" : "Slip එක පරීක්ෂා කරනවා"
      : step >= 3
        ? STEPS[step][en ? "en" : "si"]
        : pay.state === "pending"
          ? en ? "Payment due" : "ගෙවීමට ඇත"
          : step === 0
            ? en ? "Waiting for the price" : "මිල එනතුරු"
            : STEPS[2][en ? "en" : "si"];

  // The driver is shown once the office has confirmed the booking, and the number once it is paid
  const confirmed = b.status !== "pending" && (step >= 2 || b.paymentMethod === "cash_manual" || Boolean(b.paymentSlipId));
  const driver = confirmed ? cleanRiderName(b.assignedDriverName) : "";
  const driverPhone = driver && pay.phoneUnlocked ? String(b.assignedDriverPhone || "").trim() : "";
  // A website booking's own notes are the customer's; on an office booking they are the office's
  const officeNotes = [b.quoteNote, pay.isManual && b.source !== "website" ? b.packageDetails : ""]
    .map((n) => String(n || "").trim())
    // These two are written by the system and repeat the Payment part
    .filter((n, i, all) => n && all.indexOf(n) === i && !/^(Advance Rs\. .* pending\.|Paid in full \(.*\))$/.test(n));
  const ownNotes = officeNotes.includes(String(b.packageDetails || "").trim()) ? "" : b.packageDetails;

  const copy = async (account: BankAccountSetting) => {
    try {
      await navigator.clipboard.writeText(account.accountNumber.replace(/\s+/g, ""));
      setCopied(account.id);
    } catch {
      setCopied("");
    }
  };

  const sendSlip = async () => {
    if (!file) {
      setError(en ? "Choose the slip first." : "පළමුව slip එක තෝරන්න.");
      return;
    }
    const bank = banks.find((a) => a.id === bankId) || banks[0];
    const bankUsed = bank ? `${bank.bankName} (${bank.accountNumber})` : "";
    setSending(true);
    setError("");
    try {
      const prepared = await prepareSlipFilePayload(file);
      const { slipId, uploadedAt } = await uploadPaymentSlipToDb({
        bookingId: b.id,
        customerPhone: b.customerPhone,
        customerName: b.customerName || customerName,
        amount: Number(b.quotedAmount) || 0,
        bankAccountUsed: bankUsed,
        fileName: prepared.fileName,
        mimeType: prepared.mimeType,
        fileSize: prepared.fileSize,
        dataUrl: prepared.dataUrl,
      });
      onChange({
        status: "payment_submitted",
        paymentSlipId: slipId,
        paymentSlipName: prepared.fileName,
        paymentSlipType: prepared.mimeType,
        paymentSlipSize: prepared.fileSize,
        paymentSlipUploadedAt: uploadedAt,
        paymentSlipStatus: "pending_review",
        paymentBankUsed: bankUsed,
        paymentRejectReason: "",
        updatedAt: uploadedAt,
      });
      setFile(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : en ? "The slip was not sent. Please try again." : "Slip එක යැවුණේ නැත. නැවත උත්සාහ කරන්න.");
    } finally {
      setSending(false);
    }
  };

  return (
    <article data-booking={b.id} className="ui-card flex flex-col gap-4 p-5 lg:p-6">
      <header className="flex items-center justify-between gap-3">
        <span className="text-[14px] tabular-nums text-[#6F6A5A]">{b.id}</span>
        <span
          data-booking-status
          className={`rounded-full px-3 py-1 text-[13px] font-bold ${
            cancelled ? "bg-[#FBE0E0] text-[#A32626]" : pay.state === "pending" ? "bg-[#FFC20E] text-[#1D1B16]" : "bg-[#F1EEE3] text-[#1D1B16]"
          }`}
        >
          {status}
        </span>
      </header>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={getCutoutImageForLorry(vehicle || { vehicleType: type, plate, capacity: "", maxWeight: "" })}
          alt=""
          className="mx-auto h-auto w-[72%] max-w-[260px] flex-none object-contain sm:mx-0 sm:w-[34%]"
        />
        <div className="min-w-0 flex-1">
          <h3 className="ui-title break-words !text-[24px]">
            {b.pickupCity} → {b.deliveryCity}
          </h3>
          <p className="m-0 mt-1 text-[15px] text-[#26231B]">
            {dates.length > 1 ? `${dates[0]} – ${dates[dates.length - 1]}` : dates[0]}
            {b.startTime ? ` · ${formatTimeDurationLabel(b.startTime, b.endTime)}` : ""}
          </p>
          <p className="m-0 text-[15px] text-[#6F6A5A]">{[vehicleName(type, plate), plate].filter(Boolean).join(" · ")}</p>
          {b.quotedAmount ? <p className="m-0 mt-2 text-[22px] font-bold tabular-nums text-[#1D1B16]">{rs(b.quotedAmount)}</p> : null}
        </div>
      </div>

      {cancelled ? (
        b.cancelReason && (
          <p className="m-0 text-[15px] text-[#26231B]">
            {en ? "Reason: " : "හේතුව: "}
            {b.cancelReason}
          </p>
        )
      ) : (
        <ol className="m-0 grid list-none grid-cols-5 gap-1.5 p-0">
          {STEPS.map((s, i) => (
            <li key={s.en} aria-current={i === step ? "step" : undefined} className="min-w-0">
              <span className={`block h-1.5 rounded-full ${i <= step ? "bg-[#FFC20E]" : "bg-[#EFEBDD]"}`} />
              <span className={`mt-1.5 block text-[11px] leading-tight break-words sm:text-[13px] ${i === step ? "font-bold text-[#1D1B16]" : "text-[#6F6A5A]"}`}>
                {s[en ? "en" : "si"]}
              </span>
            </li>
          ))}
        </ol>
      )}

      {open && (
        <>
          <Part title={en ? "Trip" : "ගමන"}>
            <Rows
              rows={[
                [en ? "Pickup" : "පටවන තැන", b.pickupCity],
                [en ? "Drop-off" : "බාන තැන", b.deliveryCity],
                [en ? "Trip type" : "ගමන් වර්ගය", tripDirectionOf(b.tripDirection) === "up_and_down" ? (en ? "Up & Down" : "යාම සහ ඒම") : en ? "One way" : "එක් පැත්තකට"],
                [en ? "Distance" : "දුර", km ? `${km} km` : ""],
                [en ? "Hours" : "පැය ගණන", b.estimatedHours],
                [en ? "Goods" : "භාණ්ඩ", goodsIn(b.cargoNature || "", en)],
                [en ? "Weight" : "බර", b.cargoWeight],
                [en ? "Helpers" : "සහායකයින්", helpers],
                [en ? "Started" : "පටන් ගත්තේ", moment(b.rideStartedAt)],
                [en ? "Ended" : "අවසන් වුණේ", moment(b.rideEndedAt)],
                [en ? "Your notes" : "ඔබේ සටහන්", ownNotes],
              ]}
            />
          </Part>

          {driver && (
            <Part title={en ? "Driver" : "රියදුරු"}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="m-0 text-[15px] font-semibold text-[#1D1B16]">{driver}</p>
                  <p className="m-0 text-[14px] text-[#6F6A5A]">
                    {driverPhone || (pay.state === "pending" ? (en ? "The number shows after full payment." : "සම්පූර්ණයෙන් ගෙවූ පසු අංකය පෙන්වයි.") : "")}
                  </p>
                </div>
                {driverPhone && !cancelled && group !== "completed" && (
                  <a href={`tel:${driverPhone.replace(/\s+/g, "")}`} className="ui-btn-dark">{en ? "Call" : "අමතන්න"}</a>
                )}
              </div>
            </Part>
          )}

          {Boolean(b.quotedAmount) && (
            <Part title={en ? "Payment" : "ගෙවීම"}>
              <Rows
                rows={[
                  [en ? "Total" : "මුළු මුදල", rs(b.quotedAmount || 0)],
                  [en ? "Paid" : "ගෙවූ මුදල", pay.state === "paid" ? rs(pay.quoted) : pay.advancePaid ? rs(pay.advancePaid) : ""],
                  [en ? "Balance" : "ඉතිරිය", pay.state === "pending" ? rs(pay.payable) : ""],
                  [en ? "Extra km" : "අමතර km", b.extraKmRate ? `${rs(b.extraKmRate)} / km` : ""],
                  [en ? "Extra hours" : "අමතර පැය", b.extraHourRate ? `${rs(b.extraHourRate)} / ${en ? "hour" : "පැයට"}` : ""],
                  [
                    en ? "Extra charges" : "අමතර ගාස්තු",
                    b.extraChargeAmount
                      ? [rs(b.extraChargeAmount), b.extraKm ? `${b.extraKm} km` : "", b.extraHours ? `${b.extraHours} ${en ? "hours" : "පැය"}` : ""].filter(Boolean).join(" · ")
                      : "",
                  ],
                  [en ? "Extra charge note" : "අමතර ගාස්තු සටහන", b.extraChargeNote],
                ]}
              />
              {b.externalOwnerId && (
                <p className="m-0 text-[14px] text-[#6F6A5A]">{en ? "Paid to the vehicle owner." : "වාහන හිමිකරුට ගෙවන්න."}</p>
              )}
            </Part>
          )}

          {pay.state === "pending" && b.status !== "payment_submitted" && (
            <Part title={en ? `Pay ${rs(pay.payable)}` : `${rs(pay.payable)} ගෙවන්න`}>
              {b.paymentSlipStatus === "rejected" && b.paymentRejectReason && (
                <p role="alert" className="m-0 text-[14px] font-semibold text-[#A32626]">
                  {en ? "Your slip was not accepted: " : "ඔබේ slip එක පිළිගත්තේ නැත: "}
                  {b.paymentRejectReason}
                </p>
              )}
              <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
                {banks.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 rounded-[14px] border border-[#E3DDCA] p-3.5">
                    <div className="min-w-0 text-[14px]">
                      <span className="block font-semibold text-[#1D1B16]">{[a.bankName, a.branch].filter(Boolean).join(" · ")}</span>
                      <span className="block text-[17px] font-bold tabular-nums text-[#1D1B16]">{a.accountNumber}</span>
                      <span className="block text-[#6F6A5A]">{a.accountName}</span>
                    </div>
                    <button type="button" onClick={() => copy(a)} className="cursor-pointer border-0 bg-transparent p-2 text-[14px] font-bold text-[#1D1B16] underline underline-offset-4">
                      {copied === a.id ? (en ? "Copied" : "Copy වුණා") : "Copy"}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="m-0 text-[14px] text-[#26231B]">
                {en ? "Reference: " : "යොමු අංකය: "}
                <b>{b.id}</b>
                {" · "}
                {en ? "Send the slip on WhatsApp " : "Slip එක WhatsApp කරන්න "}
                <a href={WHATSAPP.link} target="_blank" rel="noreferrer" className="font-bold text-[#1D1B16] underline underline-offset-4">
                  {WHATSAPP.display}
                </a>
                {b.status === "awaiting_payment" ? (en ? " or here:" : " නැත්නම් මෙතනින් යවන්න:") : ""}
              </p>
              {b.status === "awaiting_payment" && (
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  {banks.length > 1 && (
                    <label className="ui-label !mb-0">
                      {en ? "Paid to" : "ගෙවූ බැංකුව"}
                      <select value={bankId || banks[0].id} onChange={(e) => setBankId(e.target.value)} className="ui-field mt-1.5 font-normal">
                        {banks.map((a) => <option key={a.id} value={a.id}>{a.bankName} {a.accountNumber}</option>)}
                      </select>
                    </label>
                  )}
                  <label className="ui-label !mb-0 min-w-0">
                    {en ? "Payment slip" : "ගෙවීම් slip එක"}
                    <input
                      type="file"
                      accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        setFile(e.target.files?.[0] || null);
                        setError("");
                      }}
                      className="ui-field mt-1.5 !text-[14px] font-normal"
                    />
                  </label>
                  <button type="button" disabled={sending} onClick={sendSlip} className="ui-btn">
                    {sending ? "..." : en ? "Send slip" : "Slip එක යවන්න"}
                  </button>
                </div>
              )}
              {error && <p role="alert" className="m-0 text-[14px] font-semibold text-[#A32626]">{error}</p>}
            </Part>
          )}

          {officeNotes.length > 0 && (
            <Part title={en ? "Note from our office" : "කාර්යාලයේ සටහන"}>
              {officeNotes.map((n) => <p key={n} className="m-0 text-[15px] text-[#26231B]">{n}</p>)}
            </Part>
          )}
        </>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEBDD] pt-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpenChoice(!open)}
          className="cursor-pointer border-0 bg-transparent p-0 py-1 text-[15px] font-bold text-[#1D1B16] underline underline-offset-4"
        >
          {open ? (en ? "Hide details" : "විස්තර වසන්න") : en ? "View details" : "විස්තර බලන්න"}
        </button>
        {group === "completed" && (
          <Link href="/reviews" className="text-[15px] font-bold text-[#1D1B16] underline underline-offset-4">
            {en ? "Write a review" : "අදහසක් ලියන්න"}
          </Link>
        )}
      </footer>
    </article>
  );
}
