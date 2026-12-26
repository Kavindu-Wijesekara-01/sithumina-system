/**
 * One search for the Ongoing, Completed and Reports lists. Type anything: a
 * booking ID, name, phone, town, driver, lorry, date, distance, price or payment
 * status. Every word must match, and the closest matches come first.
 * Pure code, no Firebase.
 */
import { outstandingAmount, paymentEntries, todayYmd } from "./ledger";
import { baseFare } from "./stop-ride";
import { tripDistance } from "./trip-metrics";
import type { HireRow } from "./booking-report";
import type { StoredBooking } from "./server-store";

export interface SearchDoc {
  text: string[];
  /** Days as YYYY-MM-DD. */
  days: string[];
  km: number[];
  money: number[];
  payment: "paid" | "part paid" | "unpaid" | "owner collected";
}

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const pad = (n: number | string) => String(n).padStart(2, "0");
const monthNumber = (word: string) => pad(MONTHS.findIndex((m) => m.startsWith(word.slice(0, 3))) + 1);
const alnum = (v: string) => v.replace(/[^\p{L}\p{M}\p{N}]/gu, "");
const lower = (v: unknown) => String(v ?? "").toLowerCase().trim();
/** 0771234567, 94771234567 and +94 77 123 4567 are one number. */
const phoneDigits = (v: string) => v.replace(/\D/g, "").replace(/^(?:0094|94)(?=\d{9}$)/, "0");

const dayOf = (ts?: number) => (ts ? todayYmd(ts) : "");

export function bookingSearchDoc(b: StoredBooking): SearchDoc {
  const paid = paymentEntries(b).reduce((sum, e) => sum + e.amount, 0);
  const due = outstandingAmount(b);
  const methods = [b.paymentMethod, b.finalPaymentMethod].map((m) =>
    m === "cash_manual" ? "cash" : m === "bank_transfer" || m === "bank_slip" ? "bank transfer" : ""
  );
  return {
    text: [
      b.id, b.customerName, b.customerPhone, b.customerIdNumber, b.pickupCity, b.deliveryCity,
      ...(b.waypoints || []).map((w) => w.name),
      b.assignedDriverName, b.assignedDriverId, b.assignedDriverPhone,
      b.assignedPlate, b.vehicleType, b.cargoNature, b.packageDetails, b.quoteNote, b.extraChargeNote,
      b.paymentBankUsed, b.finalPaymentBankUsed, ...methods, b.startTime, b.endTime,
    ].map(lower).filter(Boolean),
    days: [b.date, ...(b.dates || []), dayOf(b.rideStartedAt), dayOf(b.rideEndedAt)].filter(Boolean) as string[],
    km: [tripDistance(b).km, Number(b.distanceKm) || 0, Number(b.extraKm) || 0].filter((n) => n > 0),
    money: [Number(b.quotedAmount) || 0, baseFare(b), Number(b.extraKmCharge) || 0, Number(b.extraHourCharge) || 0, paid, due, Number(b.extraChargeAmount) || 0].filter((n) => n > 0),
    payment: b.externalOwnerId ? "owner collected" : due > 0 ? (paid > 0 ? "part paid" : "unpaid") : "paid",
  };
}

export function hireSearchDoc(r: HireRow): SearchDoc {
  return {
    text: [
      r.id, r.customerName, r.customerPhone, r.pickup, r.delivery, r.personName, r.personKey, r.plate,
      r.isReturn ? "return" : "",
    ].map(lower).filter(Boolean),
    days: [r.day].filter(Boolean),
    km: [r.distance.km, r.usage.bookedKm, r.usage.extraKm].filter((n) => n > 0),
    money: [r.fare, r.basePrice, r.extraKmCharge, r.extraHourCharge, r.paid, r.due, r.commission].filter((n) => n > 0),
    payment: r.external ? "owner collected" : r.pending ? (r.paid > 0 ? "part paid" : "unpaid") : "paid",
  };
}

interface Query {
  /** Each entry must match one of the booking's days. */
  days: RegExp[];
  km: number[];
  money: number[];
  phone: string;
  /** Payment states that match. "paid" never finds an unpaid booking. */
  payment: Array<SearchDoc["payment"]>;
  words: string[];
}

function parseQuery(raw: string): Query {
  const q: Query = { days: [], km: [], money: [], phone: "", payment: [], words: [] };
  let s = ` ${lower(raw)} `.replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
  const day = (y: string, m: string, d: string) => q.days.push(new RegExp(`^${y || "\\d{4}"}-${m}-${d || "\\d{2}"}$`));
  const take = (pattern: RegExp, use: (m: string[]) => boolean | void) => {
    s = s.replace(pattern, (all, ...m) => (use(m as string[]) === false ? all : " "));
  };

  take(/(?<![\d/.-])(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?![\d/.-])/g, ([y, m, d]) => void day(y, pad(m), pad(d)));
  // Day first, as written in Sri Lanka; month first only when it cannot be otherwise
  take(/(?<![\d/.-])(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})(?![\d/.-])/g, ([a, b, y]) =>
    void (Number(b) > 12 ? day(y, pad(a), pad(b)) : day(y, pad(b), pad(a)))
  );
  take(/(?<![\d/.-])(20\d{2})[-/.](\d{1,2})(?![\d/.-])/g, ([y, m]) => (Number(m) >= 1 && Number(m) <= 12 ? void day(y, pad(m), "") : false));
  take(/(?<![\d/.-])(\d{1,2})\/(\d{1,2})(?![\d/.-])/g, ([a, b]) =>
    void (Number(b) > 12 ? day("", pad(a), pad(b)) : day("", pad(b), pad(a)))
  );
  take(new RegExp(`(?<!\\S)(\\d{1,2})(?:st|nd|rd|th)?\\s*${MONTH}(?:,?\\s*(20\\d{2}))?(?!\\S)`, "g"), ([d, m, y]) =>
    void day(y, monthNumber(m), pad(d))
  );
  take(new RegExp(`(?<!\\S)${MONTH}\\s*(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(20\\d{2}))?(?!\\S)`, "g"), ([m, d, y]) =>
    void day(y, monthNumber(m), pad(d))
  );
  take(new RegExp(`(?<!\\S)${MONTH}\\s*(20\\d{2})(?!\\S)`, "g"), ([m, y]) => void day(y, monthNumber(m), ""));
  take(/(?<!\S)(\d+(?:\.\d+)?)\s*(?:km|kms|kilometers?|kilometres?)(?!\S)/g, ([n]) => void q.km.push(Number(n)));
  take(/(?<!\S)(?:rs\.?|lkr)\s*(\d+(?:\.\d+)?)(?:\/=|\/-)?(?!\S)/g, ([n]) => void q.money.push(Number(n)));

  // A phone number typed with spaces is one number, not several
  take(/(?<!\S)((?:\+?94|0094|0)[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{4})(?!\S)/g, ([number]) => {
    q.phone = phoneDigits(number);
  });
  take(/(?<!\S)(part paid|unpaid|not paid|paid|pending|owner collected)(?!\S)/g, ([state]) => {
    q.payment =
      state === "pending" ? ["part paid", "unpaid"] : [(state === "not paid" ? "unpaid" : state) as SearchDoc["payment"]];
  });
  q.words = s.split(/\s+/).filter((w) => alnum(w));
  return q;
}

/** How well one word matches: 3 the whole value, 2 the start of a word, 1 anywhere, 0 not at all. */
function wordScore(doc: SearchDoc, word: string): number {
  const bare = alnum(word);
  let best = 0;
  if (/^\d+(\.\d+)?$/.test(word)) {
    // A plain number may be a price or distance; 500 finds 500 and 5000, never 1500
    for (const n of [...doc.money, ...doc.km]) {
      if (n === Number(word)) return 3;
      if (String(n).startsWith(word)) best = 2;
    }
  }
  for (const value of doc.text) {
    if (value === word || alnum(value) === bare) return 3;
    if (best < 2 && value.split(/[\s,()/]+/).some((part) => part.startsWith(word))) best = 2;
    else if (best < 1 && (value.includes(word) || alnum(value).includes(bare))) best = 1;
  }
  if (best < 1 && doc.days.some((d) => d.includes(word))) best = 1;
  if (best < 2 && /^[a-z]{3,}$/.test(word) && doc.days.some((d) => MONTHS[Number(d.slice(5, 7)) - 1]?.startsWith(word))) best = 2;
  return best;
}

function score(doc: SearchDoc, q: Query): number {
  let total = 1;
  for (const d of q.days) if (!doc.days.some((day) => d.test(day))) return 0;
  for (const n of q.km) if (!doc.km.includes(n)) return 0;
  for (const n of q.money) if (!doc.money.includes(n)) return 0;
  if (q.phone && !doc.text.some((v) => phoneDigits(v) === q.phone)) return 0;
  if (q.payment.length && !q.payment.includes(doc.payment)) return 0;
  for (const word of q.words) {
    const s = wordScore(doc, word);
    if (!s) return 0;
    total += s;
  }
  return total;
}

/** The matching items, closest first; equal matches keep their order. */
export function searchItems<T>(items: T[], raw: string, toDoc: (item: T) => SearchDoc): T[] {
  if (!raw.trim()) return items;
  const q = parseQuery(raw);
  return items
    .map((item, i) => ({ item, i, s: score(toDoc(item), q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.item);
}

export const searchBookings = (items: StoredBooking[], raw: string) => searchItems(items, raw, bookingSearchDoc);
